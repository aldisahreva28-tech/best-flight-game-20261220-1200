// hud.js — flight instruments over the scene: compass tape with heading,
// airspeed and altitude tapes, throttle/fuel/hull bars, mission panel,
// target diamond with distance, minimap of the coast, warnings and banners.
// Altitude, speed and heading are always readable at a glance.

import { VIEW_W, VIEW_H, clamp } from './world.js';
import { objectiveText, nextObjective } from './missions.js';

const PANEL = 'rgba(13,20,32,0.72)';
const EDGE = 'rgba(200,167,90,0.65)';
const INK = '#f4ead2';
const GOLD = '#ffd97a';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = EDGE; ctx.stroke();
}

function bar(ctx, x, y, w, frac, color, label, value) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, 13);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), 13);
  ctx.strokeStyle = 'rgba(244,234,210,0.5)'; ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, 13);
  ctx.fillStyle = INK; ctx.font = 'bold 12px Verdana'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 5);
  ctx.textAlign = 'right'; ctx.fillText(value, x + w, y - 5);
}

// Compass tape across the top centre: cardinal points slide past the lubber.
export function drawCompass(ctx, state) {
  const w = 460, x = VIEW_W / 2 - w / 2, y = 14, h = 52;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 4, w - 12, h - 8); ctx.clip();
  const pxPerDeg = 3.4;
  for (let d = -80; d <= 80; d += 5) {
    const heading = ((Math.round(state.heading / 5) * 5 + d) % 360 + 360) % 360;
    const tx = VIEW_W / 2 + (heading - state.heading + 540) % 360 * 0 + d * pxPerDeg
      - (state.heading % 5) * pxPerDeg;
    if (tx < x + 10 || tx > x + w - 10) continue;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(244,234,210,0.6)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(tx, y + h - 8);
    ctx.lineTo(tx, y + h - (major ? 24 : 16)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading]
        || String(heading / 10).padStart(2, '0');
      ctx.fillStyle = heading % 90 === 0 ? GOLD : INK;
      ctx.font = 'bold 16px Verdana'; ctx.textAlign = 'center';
      ctx.fillText(label, tx, y + 24);
    }
  }
  ctx.restore();
  // Lubber line + digital heading.
  ctx.fillStyle = '#ffcf5a';
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 8, y + h + 2); ctx.lineTo(VIEW_W / 2 + 8, y + h + 2);
  ctx.lineTo(VIEW_W / 2, y + h - 12); ctx.closePath(); ctx.fill();
  panel(ctx, VIEW_W / 2 - 52, y + h + 6, 104, 34, 8);
  ctx.fillStyle = GOLD; ctx.font = 'bold 21px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(`HDG ${String(Math.round(state.heading) % 360).padStart(3, '0')}°`,
    VIEW_W / 2, y + h + 30);
}

// Vertical tape (speed left, altitude right) with a boxed digital readout.
function drawTape(ctx, x, y, h, value, step, label, unit, color, warnBelow) {
  panel(ctx, x, y, 86, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 30, 78, h - 60); ctx.clip();
  const pxPerUnit = (h - 90) / (step * 6);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const ty = y + h / 2 - (v - value) * pxPerUnit;
    if (ty < y + 34 || ty > y + h - 34) continue;
    ctx.strokeStyle = 'rgba(244,234,210,0.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 52, ty); ctx.lineTo(x + 72, ty); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = 'bold 15px Verdana'; ctx.textAlign = 'right';
    ctx.fillText(String(v), x + 48, ty + 5);
  }
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = 'bold 12px Verdana'; ctx.textAlign = 'center';
  ctx.fillText(label, x + 43, y + 20);
  // Digital box in the middle.
  const warn = warnBelow !== undefined && value < warnBelow;
  ctx.fillStyle = warn ? '#b33a2b' : '#17202e';
  ctx.fillRect(x + 6, y + h / 2 - 19, 74, 38);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(x + 6, y + h / 2 - 19, 74, 38);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Verdana';
  ctx.fillText(String(Math.round(value)), x + 43, y + h / 2 + 4);
  ctx.font = 'bold 10px Verdana'; ctx.fillStyle = GOLD;
  ctx.fillText(unit, x + 43, y + h / 2 + 16);
}

export function drawSpeedAltitude(ctx, state) {
  drawTape(ctx, 18, 150, 340, state.speed, 20, 'AIRSPEED', 'KNOTS', '#7ac7ff', 62);
  drawTape(ctx, VIEW_W - 104, 150, 340, state.altitude, 200, 'ALTITUDE', 'FEET', '#ffd97a');
  // Vertical speed arrow beside the altimeter.
  const vs = clamp(state.verticalSpeed / 900, -1, 1);
  ctx.fillStyle = vs >= 0 ? '#5ad66a' : '#ff9a5a';
  const ax = VIEW_W - 122, ay = 320 - vs * 90;
  ctx.beginPath();
  ctx.moveTo(ax, ay - 12); ctx.lineTo(ax + 9, ay + 8); ctx.lineTo(ax - 9, ay + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK; ctx.font = 'bold 11px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('V/S', ax, 500);
}

// Mission card, top-left: title, current objective, progress pips, clock.
export function drawMissionPanel(ctx, mission, state) {
  panel(ctx, 18, 14, 352, 118);
  ctx.fillStyle = GOLD; ctx.font = 'bold 19px Verdana'; ctx.textAlign = 'left';
  ctx.fillText(mission.title.toUpperCase(), 34, 42);
  ctx.fillStyle = INK; ctx.font = 'bold 15px Verdana';
  ctx.fillText(objectiveText(mission, state), 34, 68);
  // Objective pips.
  mission.objectives.forEach((obj, i) => {
    const px = 40 + i * 30, py = 96;
    ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fillStyle = i < state.objectiveIndex ? '#5ad66a'
      : i === state.objectiveIndex ? '#ffcf5a' : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.lineWidth = 1.6; ctx.strokeStyle = EDGE; ctx.stroke();
    ctx.fillStyle = '#17202e'; ctx.font = 'bold 10px Verdana'; ctx.textAlign = 'center';
    ctx.fillText(obj.kind === 'ring' ? '◎' : obj.kind === 'drop' ? '✉' : '▬', px, py + 3.5);
  });
  const mm = Math.floor(state.elapsed / 60), ss = Math.floor(state.elapsed % 60);
  ctx.fillStyle = INK; ctx.font = 'bold 15px Verdana'; ctx.textAlign = 'right';
  ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, 356, 42);
  ctx.font = '11px Verdana'; ctx.fillStyle = 'rgba(244,234,210,0.75)';
  ctx.fillText(`par ${Math.floor(mission.parSeconds / 60)}:${String(mission.parSeconds % 60).padStart(2, '0')}`, 356, 60);
  ctx.fillStyle = GOLD; ctx.font = 'bold 16px Verdana';
  ctx.fillText(`${state.score} pts`, 356, 100);
}

// Throttle, fuel and hull — the decisions of the sortie, bottom-left.
export function drawGauges(ctx, state) {
  panel(ctx, 18, VIEW_H - 148, 268, 132);
  bar(ctx, 34, VIEW_H - 112, 236, state.throttle, '#5ad66a', 'THROTTLE',
    `${Math.round(state.throttle * 100)}%`);
  bar(ctx, 34, VIEW_H - 76, 236, state.fuel / 100,
    state.fuel < 20 ? '#ff5040' : '#ffcf5a', 'FUEL', `${Math.round(state.fuel)}%`);
  bar(ctx, 34, VIEW_H - 40, 236, 1 - state.damage / 100,
    state.damage > 55 ? '#ff5040' : '#7ac7ff', 'HULL',
    `${Math.round(100 - state.damage)}%`);
}

// Minimap, bottom-right: coast curve, objectives, runway, the plane.
export function drawMinimap(ctx, mission, state) {
  const x = VIEW_W - 238, y = VIEW_H - 196, w = 220, h = 180;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 6, y + 6, w - 12, h - 12); ctx.clip();
  ctx.fillStyle = '#1f5f7d'; ctx.fillRect(x, y, w * 0.42, h);        // sea
  ctx.fillStyle = '#4c7a48'; ctx.fillRect(x + w * 0.42, y, w * 0.58, h); // land
  ctx.fillStyle = '#7fa05c';
  for (let i = 0; i < 5; i++) ctx.fillRect(x + w * (0.55 + i * 0.09), y, 5, h);
  ctx.fillStyle = '#e8d9ae'; ctx.fillRect(x + w * 0.40, y, 7, h);    // beach
  const total = mission.objectives[mission.objectives.length - 1].dist + 600;
  const mapY = (dist) => y + h - 14 - (dist / total) * (h - 40);
  const mapX = (lat) => x + w / 2 + lat * w * 0.34;
  // Route line through the objectives.
  ctx.strokeStyle = 'rgba(255,217,122,0.85)'; ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]); ctx.beginPath();
  ctx.moveTo(mapX(0), mapY(0));
  for (const obj of mission.objectives) ctx.lineTo(mapX(obj.lateral), mapY(obj.dist));
  ctx.stroke(); ctx.setLineDash([]);
  mission.objectives.forEach((obj, i) => {
    ctx.beginPath(); ctx.arc(mapX(obj.lateral), mapY(obj.dist), 6, 0, Math.PI * 2);
    ctx.fillStyle = i < state.objectiveIndex ? '#5ad66a'
      : i === state.objectiveIndex ? '#ffcf5a' : '#f4ead2';
    ctx.fill(); ctx.strokeStyle = '#17202e'; ctx.lineWidth = 1.4; ctx.stroke();
  });
  // Runway glyph.
  const rw = mission.objectives[mission.objectives.length - 1];
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(mapX(0) - 3, mapY(rw.dist) - 12, 6, 24);
  // The plane, heading up the map.
  ctx.save();
  ctx.translate(mapX(state.lateral), mapY(state.distance));
  ctx.rotate(state.bank * 0.5);
  ctx.fillStyle = '#ffcf5a'; ctx.strokeStyle = '#17202e'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(10, 8); ctx.lineTo(0, 4); ctx.lineTo(-10, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = GOLD; ctx.font = 'bold 12px Verdana'; ctx.textAlign = 'left';
  ctx.fillText('TERRACE COAST', x + 12, y + 20);
  ctx.fillStyle = INK; ctx.font = 'bold 12px Verdana'; ctx.textAlign = 'right';
  ctx.fillText('N ↑', x + w - 12, y + 20);
}

// Target diamond over the next objective, with range; centre reticle too.
export function drawTargetMarker(ctx, mission, state, projectFn) {
  const obj = nextObjective(mission, state);
  // Flight-path reticle at screen centre.
  ctx.strokeStyle = 'rgba(255,217,122,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(VIEW_W / 2, 330, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 - 34, 330); ctx.lineTo(VIEW_W / 2 - 20, 330);
  ctx.moveTo(VIEW_W / 2 + 20, 330); ctx.lineTo(VIEW_W / 2 + 34, 330);
  ctx.moveTo(VIEW_W / 2, 330 - 34); ctx.lineTo(VIEW_W / 2, 330 - 20);
  ctx.stroke();
  if (!obj) return;
  const ahead = obj.dist - state.distance;
  if (ahead < 0) return;
  const p = projectFn(state, Math.max(60, ahead), obj.lateral, obj.alt || state.altitude);
  const tx = clamp(p.x, 150, VIEW_W - 150), ty = clamp(p.y, 130, VIEW_H - 190);
  ctx.save(); ctx.translate(tx, ty); ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 3;
  ctx.strokeRect(-15, -15, 30, 30);
  ctx.restore();
  ctx.fillStyle = 'rgba(13,20,32,0.78)';
  const label = `${obj.label.split('—')[0].trim()} ${(ahead / 1852).toFixed(1)} nm`;
  ctx.font = 'bold 14px Verdana';
  const tw = ctx.measureText(label).width + 20;
  ctx.fillRect(tx - tw / 2, ty + 26, tw, 26);
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.4; ctx.strokeRect(tx - tw / 2, ty + 26, tw, 26);
  ctx.fillStyle = GOLD; ctx.textAlign = 'center';
  ctx.fillText(label, tx, ty + 44);
}

// Centre warnings: stall, low fuel, gear reminder on final, crosswind.
export function drawWarnings(ctx, mission, state, time) {
  const warnings = [];
  if (state.speed < 62 && !state.onGround && state.phase === 'flying') warnings.push(['STALL — nose down, add power', '#ff5040']);
  if (state.fuel < 18 && state.phase === 'flying') warnings.push(['LOW FUEL', '#ff9a5a']);
  const obj = nextObjective(mission, state);
  if (obj && obj.kind === 'land' && obj.dist - state.distance < 2600 && !state.gearDown) {
    warnings.push(['GEAR UP — press G before touchdown', '#ffcf5a']);
  }
  if (mission.crosswind && state.phase === 'flying') {
    warnings.push([`CROSSWIND ${mission.crosswind} kt from the sea`, '#7ac7ff']);
  }
  warnings.slice(0, 2).forEach(([text, color], i) => {
    if (Math.sin(time * 5 + i) < -0.55) return; // blink
    ctx.font = 'bold 19px Verdana';
    const w = ctx.measureText(text).width + 36;
    panel(ctx, VIEW_W / 2 - w / 2, 118 + i * 44, w, 36, 9);
    ctx.fillStyle = color; ctx.textAlign = 'center';
    ctx.fillText(text, VIEW_W / 2, 142 + i * 44);
  });
}

// Big centre banner for objective clears, landings, crashes.
export function drawBanner(ctx, text, sub, color = GOLD) {
  ctx.save();
  ctx.font = 'bold 54px Verdana';
  const w = Math.max(ctx.measureText(text).width, 420) + 70;
  panel(ctx, VIEW_W / 2 - w / 2, 196, w, sub ? 118 : 88, 16);
  ctx.fillStyle = color; ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, 258);
  if (sub) {
    ctx.fillStyle = INK; ctx.font = 'bold 19px Verdana';
    ctx.fillText(sub, VIEW_W / 2, 292);
  }
  ctx.restore();
}

export function drawHud(ctx, mission, state, time, projectFn) {
  drawMissionPanel(ctx, mission, state);
  drawCompass(ctx, state);
  drawSpeedAltitude(ctx, state);
  drawGauges(ctx, state);
  drawMinimap(ctx, mission, state);
  drawTargetMarker(ctx, mission, state, projectFn);
  drawWarnings(ctx, mission, state, time);
}
