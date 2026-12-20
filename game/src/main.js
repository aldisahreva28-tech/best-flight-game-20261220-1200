// main.js — Dawnpost: Terrace Coast Mail Flight. Game state, flight model,
// keyboard + mouse controls, mission flow (title -> briefing -> flying ->
// debrief / crash), staged ?shot= scenes for screenshots, and the render loop
// that composes sky, ground, rings, runway, aircraft and HUD.

import { VIEW_W, VIEW_H, clamp, lerp, project, groundHeightAt } from './world.js';
import { MISSIONS, missionByIndex, scoreSortie, nextObjective } from './missions.js';
import { drawSky, drawGround, drawRunway, drawRing, drawLandmarks, drawShadow } from './render.js';
import { drawAircraftChase, drawCockpit, drawInstrumentPanel } from './aircraft.js';
import { drawHud, drawBanner } from './hud.js';
import { DawnpostAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new DawnpostAudio();
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const state = {
  phase: 'title',           // title | briefing | flying | landed | crashed | paused
  missionIndex: 0,
  time: 0,                  // scene clock (frozen in shot mode)
  elapsed: 0,
  distance: 0, lateral: 0,
  altitude: 1450, speed: 118, heading: 84,
  throttle: 0.62, bank: 0, pitch: 0, verticalSpeed: 0,
  fuel: 82, damage: 0, score: 0,
  objectiveIndex: 0, objectivesDone: 0,
  gearDown: false, flaps: false, boost: false, onGround: false,
  mailAboard: 1, camera: 'chase',   // chase | cockpit
  timeOfDay: 0.18,
  banner: null, bannerUntil: 0,
  landingQuality: 0, debrief: null, crashReason: '',
  droppedSacks: [],         // {dist, lateral, alt, vy}
  keys: {}, mouse: { x: 0.5, y: 0.5, active: false },
  warnBeepAt: 0,
};

function mission() { return missionByIndex(state.missionIndex); }

function resetSortie(index) {
  const m = missionByIndex(index);
  state.missionIndex = index;
  state.elapsed = 0; state.distance = 0; state.lateral = 0;
  state.altitude = m.startAlt; state.speed = m.startSpeed; state.heading = m.startHeading;
  state.throttle = 0.62; state.bank = 0; state.pitch = 0; state.verticalSpeed = 0;
  state.fuel = m.fuel; state.damage = 0; state.score = 0;
  state.objectiveIndex = 0; state.objectivesDone = 0;
  state.gearDown = false; state.flaps = false; state.boost = false; state.onGround = false;
  state.mailAboard = 1; state.timeOfDay = m.timeOfDay;
  state.banner = null; state.landingQuality = 0; state.debrief = null;
  state.crashReason = ''; state.droppedSacks = [];
}

function showBanner(text, sub, seconds = 2.4, color) {
  state.banner = { text, sub, color };
  state.bannerUntil = state.time + seconds;
}

// ---------- flight model ----------
function stepFlight(dt) {
  const m = mission();
  const k = state.keys;
  // Controls: arrows / A,D bank; arrows up/down pitch; W/S throttle; mouse steers.
  let bankInput = 0, pitchInput = 0;
  if (k.ArrowLeft || k.KeyA) bankInput -= 1;
  if (k.ArrowRight || k.KeyD) bankInput += 1;
  if (k.ArrowUp) pitchInput += 1;        // climb
  if (k.ArrowDown) pitchInput -= 1;      // dive
  if (state.mouse.active) {
    bankInput += clamp((state.mouse.x - 0.5) * 2.6, -1, 1);
    pitchInput += clamp((0.5 - state.mouse.y) * 2.2, -1, 1);
  }
  if (k.KeyW) state.throttle = clamp(state.throttle + dt * 0.55, 0, 1);
  if (k.KeyS) state.throttle = clamp(state.throttle - dt * 0.55, 0, 1);
  state.boost = !!(k.ShiftLeft || k.ShiftRight) && state.fuel > 0;

  const authority = clamp(state.speed / 110, 0.35, 1.25); // controls answer at every speed
  state.bank = lerp(state.bank, clamp(bankInput, -1, 1) * 0.85, 1 - Math.pow(0.02, dt));
  state.pitch = lerp(state.pitch, clamp(pitchInput, -1, 1) * 0.7, 1 - Math.pow(0.03, dt));

  // Heading follows bank; crosswind pushes the plane toward the terraces.
  state.heading = (state.heading + state.bank * 26 * authority * dt + 360) % 360;
  const windPush = (m.crosswind || 0) * 0.0016;
  state.lateral = clamp(state.lateral + state.bank * 0.34 * authority * dt + windPush * dt,
    -1.55, 1.55);

  // Speed: throttle and pitch trade height for knots; flaps/gear add drag.
  const thrust = state.fuel > 0 ? state.throttle : 0;
  const targetSpeed = 42 + thrust * 118 + (state.boost ? 26 : 0)
    - state.pitch * 34 - (state.flaps ? 14 : 0) - (state.gearDown ? 8 : 0);
  state.speed = lerp(state.speed, clamp(targetSpeed, 30, 205), 1 - Math.pow(0.25, dt));

  // Climb: pitch and excess speed lift; stall mushes the nose down.
  const stall = state.speed < 62;
  const lift = state.pitch * (stall ? 260 : 980) * authority
    + (state.speed - 96) * 3.2 + (state.flaps ? 120 : 0);
  state.verticalSpeed = lerp(state.verticalSpeed, lift, 1 - Math.pow(0.08, dt));
  state.altitude += state.verticalSpeed * dt / 60 * 6;

  // Forward progress along the coast, metres.
  state.distance += state.speed * 0.514 * dt * 2.6;
  state.elapsed += dt;

  // Fuel burn: throttle and boost drink; idle sips.
  state.fuel = Math.max(0, state.fuel - dt * (0.16 + thrust * 0.55 + (state.boost ? 0.7 : 0)));
  if (state.fuel <= 0 && state.throttle > 0) {
    state.throttle = Math.max(0, state.throttle - dt * 0.4);
  }

  // Dropped mail sacks fall under a little parachute.
  for (const sack of state.droppedSacks) {
    sack.alt = Math.max(groundHeightAt(sack.lateral, sack.dist), sack.alt - dt * 260);
    sack.dist += dt * 30;
  }

  checkObjectives(dt);
  checkGroundContact();
  if (stall && state.time > state.warnBeepAt) {
    audio.warningBeep(); state.warnBeepAt = state.time + 1.1;
  }
}

function completeObjective(points, bannerText, bannerSub) {
  state.objectivesDone++;
  state.objectiveIndex++;
  state.score += points;
  showBanner(bannerText, bannerSub, 2.2);
}

function checkObjectives(dt) {
  const m = mission();
  const obj = nextObjective(m, state);
  if (!obj) return;
  const ahead = obj.dist - state.distance;
  if (obj.kind === 'ring' && ahead <= 0) {
    const lateralErr = Math.abs(state.lateral - obj.lateral);
    const altErr = Math.abs(state.altitude - obj.alt);
    if (lateralErr < 0.42 && altErr < 340) {
      const centred = 1 - (lateralErr / 0.42 + altErr / 340) / 2;
      const points = 600 + Math.round(centred * 600);
      audio.ringChime();
      completeObjective(points, 'RING THREADED', `+${points} pts · ${obj.label}`);
    } else {
      state.damage = Math.min(100, state.damage + 6);
      showBanner('RING MISSED', 'The brass ring slips by — next objective marked', 2.2, '#ff9a5a');
      state.objectiveIndex++;
    }
  }
  if (obj.kind === 'drop' && ahead < -500) {
    showBanner('DROP WINDOW MISSED', 'The village waves you on — land to finish', 2.4, '#ff9a5a');
    state.objectiveIndex++;
  }
}

function dropMail() {
  const m = mission();
  const obj = nextObjective(m, state);
  if (state.phase !== 'flying' || state.mailAboard <= 0) return;
  state.mailAboard--;
  state.droppedSacks.push({
    dist: state.distance + 120, lateral: state.lateral, alt: state.altitude - 30,
  });
  audio.dropThump();
  if (obj && obj.kind === 'drop') {
    const ahead = Math.abs(obj.dist - state.distance);
    const lateralErr = Math.abs(state.lateral - obj.lateral);
    if (ahead < 900 && lateralErr < 0.5) {
      const points = 700 + Math.round((1 - ahead / 900) * 500);
      completeObjective(points, 'MAIL DELIVERED', `+${points} pts · right over the rooftops`);
      return;
    }
  }
  showBanner('MAIL AWAY', 'Sack under canopy — watch it drift down', 1.8, '#7ac7ff');
}

function checkGroundContact() {
  const m = mission();
  const obj = nextObjective(m, state);
  const runwayDist = m.objectives[m.objectives.length - 1].dist;
  const overRunway = Math.abs(state.distance - runwayDist) < 1500
    && Math.abs(state.lateral) < 0.30;
  const ground = overRunway ? 0 : groundHeightAt(state.lateral, state.distance);
  if (state.altitude > ground + 6) { state.onGround = false; return; }
  state.altitude = ground;
  const gentle = state.verticalSpeed > -420 && state.speed < 118;
  if (overRunway && obj && obj.kind === 'land') {
    if (!state.gearDown) return crash('Belly landing on Runway 09 — gear was up.');
    if (!gentle) return crash('Too fast, too steep — the strip ran out.');
    const centreBonus = Math.round((1 - Math.abs(state.lateral) / 0.3) * 260);
    const softBonus = Math.round(clamp(1 + state.verticalSpeed / 420, 0, 1) * 240);
    state.landingQuality = centreBonus + softBonus;
    state.objectivesDone++;
    state.objectiveIndex++;
    state.onGround = true;
    state.phase = 'landed';
    state.debrief = scoreSortie(m, state);
    audio.touchdown();
    return;
  }
  if (state.lateral < -0.85) return crash('Ditched in the sea — the boat crew fishes you out.');
  if (!gentle || state.speed > 96) {
    return crash(state.damage > 60
      ? 'The battered airframe gives up on the terrace bund.'
      : 'Clipped the terrace — a very firm arrival.');
  }
  // A gentle field landing: survivable, sortie over, hull takes a knock.
  state.damage = Math.min(100, state.damage + 18);
  state.onGround = true;
  state.phase = 'landed';
  state.debrief = scoreSortie(m, state);
  showBanner('FIELD LANDING', 'Down safe in the terraces — farmers help push', 3, '#ffcf5a');
  audio.touchdown();
}

function crash(reason) {
  state.phase = 'crashed';
  state.crashReason = reason;
  state.damage = 100;
  state.debrief = scoreSortie(mission(), state);
  audio.crash();
}

// ---------- screens ----------
function drawTitle(m, time) {
  ctx.fillStyle = 'rgba(10,16,26,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 92px Verdana';
  ctx.fillText('DAWNPOST', VIEW_W / 2, 178);
  ctx.fillStyle = '#f4ead2'; ctx.font = 'bold 27px Verdana';
  ctx.fillText('TERRACE COAST MAIL FLIGHT', VIEW_W / 2, 222);
  ctx.font = '18px Verdana'; ctx.fillStyle = 'rgba(244,234,210,0.92)';
  ctx.fillText('Thread the brass rings, drop the mail, mind the fuel — and land before dark.',
    VIEW_W / 2, 258);
  // Mission cards.
  MISSIONS.forEach((mm, i) => {
    const x = 150 + i * 255, y = 470, w = 235, h = 128;
    ctx.fillStyle = i === state.missionIndex ? 'rgba(255,207,90,0.92)' : 'rgba(13,20,32,0.78)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,167,90,0.8)'; ctx.stroke();
    ctx.fillStyle = i === state.missionIndex ? '#17202e' : '#ffd97a';
    ctx.font = 'bold 16px Verdana'; ctx.textAlign = 'left';
    ctx.fillText(mm.title, x + 14, y + 30);
    ctx.font = '12.5px Verdana';
    ctx.fillStyle = i === state.missionIndex ? '#2c3648' : 'rgba(244,234,210,0.9)';
    wrapText(mm.brief, x + 14, y + 52, w - 28, 16, 4);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 22px Verdana';
  if (Math.sin(time * 3.2) > -0.4) {
    ctx.fillText('← → choose sortie · ENTER to fly · C camera · M mute', VIEW_W / 2, 652);
  }
}

function wrapText(text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line.trim(), x, y + lines * lineH);
      line = ''; lines++;
      if (lines >= maxLines) return;
    }
    line += word + ' ';
  }
  if (line && lines < maxLines) ctx.fillText(line.trim(), x, y + lines * lineH);
}

function drawBriefing(m) {
  ctx.fillStyle = 'rgba(10,16,26,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = VIEW_W / 2 - 380, y = 120, w = 760, h = 430;
  ctx.fillStyle = 'rgba(13,20,32,0.92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,167,90,0.85)'; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 34px Verdana';
  ctx.fillText(m.title, x + 36, y + 58);
  ctx.fillStyle = '#f4ead2'; ctx.font = '18px Verdana';
  wrapText(m.brief, x + 36, y + 94, w - 72, 25, 3);
  ctx.font = 'bold 17px Verdana'; ctx.fillStyle = '#7ac7ff';
  ctx.fillText('OBJECTIVES', x + 36, y + 196);
  ctx.fillStyle = '#f4ead2'; ctx.font = '17px Verdana';
  m.objectives.forEach((obj, i) => {
    ctx.fillText(`${i + 1}. ${obj.label}`, x + 52, y + 228 + i * 27);
  });
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 19px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('ENTER — take off      ESC — back', VIEW_W / 2, y + h - 30);
}

function drawDebrief(m, crashed) {
  ctx.fillStyle = crashed ? 'rgba(40,12,10,0.55)' : 'rgba(10,20,16,0.50)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const d = state.debrief || scoreSortie(m, state);
  ctx.textAlign = 'center';
  ctx.fillStyle = crashed ? '#ff9a7a' : '#ffd97a';
  ctx.font = 'bold 62px Verdana';
  ctx.fillText(crashed ? 'SORTIE LOST' : 'MAIL DELIVERED', VIEW_W / 2, 168);
  ctx.fillStyle = '#f4ead2'; ctx.font = '19px Verdana';
  ctx.fillText(crashed ? state.crashReason
    : `Touchdown on Runway 09 · landing quality ${state.landingQuality}/500`,
  VIEW_W / 2, 206);
  const rows = [
    ['Objectives', d.objectives], ['Time bonus', d.timeBonus],
    ['Fuel remaining', d.fuelBonus], ['Hull intact', d.hullBonus],
    ['Landing', d.landing], ['TOTAL', d.total],
  ];
  rows.forEach(([label, value], i) => {
    const y = 262 + i * 42;
    ctx.font = i === rows.length - 1 ? 'bold 26px Verdana' : '20px Verdana';
    ctx.fillStyle = i === rows.length - 1 ? '#ffd97a' : '#f4ead2';
    ctx.textAlign = 'left'; ctx.fillText(label, VIEW_W / 2 - 220, y);
    ctx.textAlign = 'right'; ctx.fillText(String(value), VIEW_W / 2 + 220, y);
  });
  // Grade stamp.
  ctx.save();
  ctx.translate(VIEW_W / 2 + 320, 330); ctx.rotate(-0.16);
  ctx.lineWidth = 5; ctx.strokeStyle = crashed ? '#ff9a7a' : '#5ad66a';
  ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = crashed ? '#ff9a7a' : '#5ad66a';
  ctx.font = 'bold 72px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(d.grade, 0, 26);
  ctx.restore();
  ctx.fillStyle = '#ffd97a'; ctx.font = 'bold 21px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('ENTER — next sortie · R — refly · ESC — title', VIEW_W / 2, 612);
}

// ---------- scene composition ----------
function drawScene(time) {
  const m = mission();
  const pal = drawSky(ctx, state, time);
  drawGround(ctx, state, pal);
  const runwayDist = m.objectives[m.objectives.length - 1].dist;
  drawRunway(ctx, state, pal, runwayDist);
  drawLandmarks(ctx, state, pal, time);
  // Rings far-to-near so nearer brass overlaps correctly.
  const ringObjs = m.objectives
    .map((obj, i) => ({ obj, i }))
    .filter(({ obj }) => obj.kind === 'ring')
    .sort((a, b) => b.obj.dist - a.obj.dist);
  for (const { obj, i } of ringObjs) {
    const status = i < state.objectiveIndex ? 'done'
      : i === state.objectiveIndex ? 'active' : 'next';
    drawRing(ctx, state, obj, status, time);
  }
  // Drop target: a parachute marker over the village/boat.
  const obj = nextObjective(m, state);
  if (obj && obj.kind === 'drop') {
    const p = project(state, Math.max(60, obj.dist - state.distance), obj.lateral, obj.alt);
    ctx.fillStyle = '#7ac7ff';
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(90 * p.scale, 5, 44), Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - clamp(90 * p.scale, 5, 44), p.y); ctx.lineTo(p.x, p.y + clamp(70 * p.scale, 4, 34));
    ctx.moveTo(p.x + clamp(90 * p.scale, 5, 44), p.y); ctx.lineTo(p.x, p.y + clamp(70 * p.scale, 4, 34));
    ctx.stroke();
  }
  // Falling mail sacks.
  for (const sack of state.droppedSacks) {
    const p = project(state, Math.max(50, sack.dist - state.distance), sack.lateral, sack.alt);
    const s = clamp(p.scale, 0.05, 1.2);
    ctx.fillStyle = '#e8734a';
    ctx.beginPath(); ctx.arc(p.x, p.y - 16 * s, 26 * s, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#c8a75a';
    ctx.fillRect(p.x - 11 * s, p.y, 22 * s, 26 * s);
  }
  drawShadow(ctx, state);
  if (state.camera === 'cockpit') {
    drawCockpit(ctx, state, time);
  } else {
    drawAircraftChase(ctx, VIEW_W / 2, 438, 156, state, time);
    // Dashboard strip under the chase view: instruments lit while flying.
    if (state.phase !== 'title') {
      drawInstrumentPanel(ctx, VIEW_W / 2, VIEW_H - 64, 386, state);
    }
  }
}

function render(time) {
  const m = mission();
  drawScene(time);
  if (state.phase === 'title') { drawTitle(m, time); return; }
  if (state.phase === 'briefing') { drawHud(ctx, m, state, time, project); drawBriefing(m); return; }
  drawHud(ctx, m, state, time, project);
  if (state.banner && time < state.bannerUntil) {
    drawBanner(ctx, state.banner.text, state.banner.sub, state.banner.color);
  }
  if (state.phase === 'paused') drawBanner(ctx, 'PAUSED', 'P to resume · ESC for title');
  if (state.phase === 'landed') drawDebrief(m, false);
  if (state.phase === 'crashed') drawDebrief(m, true);
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) { state.keys[e.code] = true; return; }
  state.keys[e.code] = true;
  audio.start();
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyC' && state.phase === 'flying') {
    state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
  }
  if (state.phase === 'title') {
    if (e.code === 'ArrowLeft') state.missionIndex = (state.missionIndex + MISSIONS.length - 1) % MISSIONS.length;
    if (e.code === 'ArrowRight') state.missionIndex = (state.missionIndex + 1) % MISSIONS.length;
    if (e.code === 'Enter') { resetSortie(state.missionIndex); state.phase = 'briefing'; }
  } else if (state.phase === 'briefing') {
    if (e.code === 'Enter') state.phase = 'flying';
    if (e.code === 'Escape') state.phase = 'title';
  } else if (state.phase === 'flying') {
    if (e.code === 'Space') dropMail();
    if (e.code === 'KeyG') { state.gearDown = !state.gearDown; audio.gearClunk(); }
    if (e.code === 'KeyF') state.flaps = !state.flaps;
    if (e.code === 'KeyP') state.phase = 'paused';
    if (e.code === 'Escape') state.phase = 'title';
  } else if (state.phase === 'paused') {
    if (e.code === 'KeyP' || e.code === 'Enter') state.phase = 'flying';
    if (e.code === 'Escape') state.phase = 'title';
  } else if (state.phase === 'landed' || state.phase === 'crashed') {
    if (e.code === 'Enter') {
      resetSortie((state.missionIndex + 1) % MISSIONS.length);
      state.phase = 'briefing';
    }
    if (e.code === 'KeyR') { resetSortie(state.missionIndex); state.phase = 'flying'; }
    if (e.code === 'Escape') state.phase = 'title';
  }
});
window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });
canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  state.mouse.x = (e.clientX - rect.left) / rect.width;
  state.mouse.y = (e.clientY - rect.top) / rect.height;
  state.mouse.active = true;
});
canvas.addEventListener('pointerdown', () => { audio.start(); });
canvas.addEventListener('pointerleave', () => { state.mouse.active = false; });

// ---------- staged screenshot scenes (?shot=...) ----------
// Deterministic tableaux: fixed state and clock, so screenshots are real
// renders of the game at its most complete — dawn approach, coast ring run,
// terrace slalom, dusk cockpit landing.
function stageShot(name) {
  const scenes = {
    dawn: () => {           // cover: dawn, ring ahead, runway beyond, terraces + sea
      resetSortie(0);
      Object.assign(state, { phase: 'flying', distance: 40, lateral: 0.10,
        altitude: 1430, speed: 121, heading: 86, throttle: 0.68, bank: -0.13,
        pitch: 0.05, fuel: 78, elapsed: 38, score: 0, objectiveIndex: 0,
        gearDown: false, time: 12.4 });
    },
    coast: () => {          // morning coast rescue, banking through island rings
      resetSortie(1);
      Object.assign(state, { phase: 'flying', distance: 880, lateral: -0.27,
        altitude: 940, speed: 138, heading: 131, throttle: 0.8, bank: -0.36,
        pitch: -0.04, fuel: 57, elapsed: 64, score: 1180, objectiveIndex: 1,
        objectivesDone: 1, gearDown: false, time: 30.2 });
    },
    terrace: () => {        // golden slalom, low over the water steps
      resetSortie(2);
      Object.assign(state, { phase: 'flying', distance: 900, lateral: 0.20,
        altitude: 585, speed: 99, heading: 61, throttle: 0.55, bank: 0.32,
        pitch: 0.1, fuel: 66, elapsed: 47, score: 1040, objectiveIndex: 1,
        objectivesDone: 1, gearDown: false, flaps: true, time: 44.8 });
    },
    dusk: () => {           // dusk final approach in the cockpit, lamps lit
      resetSortie(3);
      Object.assign(state, { phase: 'flying', distance: 1500, lateral: 0.03,
        altitude: 720, speed: 101, heading: 94, throttle: 0.46, bank: 0.05,
        pitch: -0.06, fuel: 34, elapsed: 88, score: 2960, objectiveIndex: 2,
        objectivesDone: 2, gearDown: true, flaps: true, camera: 'cockpit', time: 58.6 });
    },
  };
  (scenes[name] || scenes.dawn)();
}

if (SHOT) {
  stageShot(SHOT);
  render(state.time);
} else {
  resetSortie(0);
  state.phase = 'title';
  state.distance = 1400; state.altitude = 1300; state.bank = -0.12;
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    if (state.phase === 'flying') stepFlight(dt);
    if (state.phase === 'title') {
      // Slow scenic drift behind the title.
      state.distance += dt * 90;
      state.bank = Math.sin(state.time * 0.35) * 0.18;
      state.altitude = 1300 + Math.sin(state.time * 0.5) * 60;
      if (state.distance > 4200) state.distance = 600;
    }
    audio.update(state);
    render(state.time);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
