// render.js — painting the Terrace Coast: gradient sky and sun, parallax
// hills, perspective ground strips (sea west, terraced fields east), the
// runway with lamps and threshold markings, brass target rings, landmarks,
// and the aircraft shadow. Chase and cockpit share this scene.

import { VIEW_W, VIEW_H, HORIZON, paletteAt, project, seeded, clamp, lerp,
  cloudsFor, birdsAt, landmarksNear, groundHeightAt } from './world.js';

function ridge(ctx, baseY, amp, color, offset, seedBase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-40, baseY + 60);
  for (let x = -40; x <= VIEW_W + 40; x += 40) {
    const i = Math.round((x + offset) / 40);
    const y = baseY - (seeded(seedBase + i) * amp + Math.sin((x + offset) / 260) * amp * 0.4);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(VIEW_W + 40, baseY + 60);
  ctx.closePath(); ctx.fill();
}

export function drawSky(ctx, state, time) {
  const pal = paletteAt(state.timeOfDay);
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 80);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun low over the sea (west), with a halo; moon-ish glow at dusk.
  const sunX = VIEW_W * 0.30 - Math.sin(state.heading * Math.PI / 180) * 160;
  const sunY = HORIZON - 150 + Math.abs(state.timeOfDay - 0.45) * 190;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 210);
  halo.addColorStop(0, pal.sun); halo.addColorStop(0.18, pal.skyLow);
  halo.addColorStop(1, 'rgba(255,190,120,0)');
  ctx.globalAlpha = 0.9; ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(sunX, sunY, 210, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
  // Stars fading in at dusk.
  if (pal.lamp > 0.45) {
    ctx.fillStyle = 'rgba(255,246,220,0.85)';
    for (let i = 0; i < 70; i++) {
      const x = seeded(i * 17 + 4) * VIEW_W, y = seeded(i * 23 + 9) * 210;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.7);
      ctx.globalAlpha = (pal.lamp - 0.4) * tw;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Clouds.
  for (const c of cloudsFor(state.heading, time)) {
    ctx.globalAlpha = c.alpha;
    ctx.fillStyle = pal.cloud;
    for (const [dx, dy, s] of [[0, 0, 1], [-0.32, 6, 0.7], [0.34, 5, 0.75], [0.1, -8, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(c.x + dx * c.w, c.y + dy, c.w * 0.5 * s, c.h * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Birds crossing.
  ctx.strokeStyle = 'rgba(30,36,48,0.8)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const b of birdsAt(time)) {
    const w = 9, lift = b.flap * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - w, b.y + lift); ctx.quadraticCurveTo(b.x, b.y - 3, b.x, b.y);
    ctx.quadraticCurveTo(b.x, b.y - 3, b.x + w, b.y + lift);
    ctx.stroke();
  }
  // Parallax hill ridges either side of the valley.
  ridge(ctx, HORIZON + 6, 62, pal.hillFar, state.heading * 6 + state.distance * 0.02, 500);
  ridge(ctx, HORIZON + 24, 38, pal.hillNear, state.heading * 11 + state.distance * 0.05, 900);
  return pal;
}

// Perspective ground: horizontal strips from horizon to bottom. Each strip is
// split into sea (west), beach, fields and terraces (east) so the coast reads
// instantly; strip banding scrolls with distance for speed sensation.
export function drawGround(ctx, state, pal) {
  const horizonY = HORIZON + state.pitch * 90;
  const rows = 30;
  for (let r = rows - 1; r >= 0; r--) {
    const t0 = r / rows, t1 = (r + 1) / rows;
    const y0 = horizonY + Math.pow(t0, 2.1) * (VIEW_H - horizonY + 40);
    const y1 = horizonY + Math.pow(t1, 2.1) * (VIEW_H - horizonY + 40);
    const ahead = 260 / Math.max(0.035, 1 - t0) - 240;      // metres ahead of this strip
    const worldDist = state.distance + ahead;
    const band = Math.floor(worldDist / 420) % 2 === 0;
    // Lateral extent widens toward the viewer; coast line curves with distance.
    const spread = lerp(90, 1500, Math.pow(t0, 1.6));
    const coastCurve = Math.sin(worldDist / 2600) * 0.35;
    const centreX = VIEW_W / 2 - state.lateral * spread * 0.55 - state.bank * 46 * t0;
    const xAt = (lat) => centreX + (lat + coastCurve * (1 - t0)) * spread;
    const strip = (latA, latB, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(xAt(latA), y0); ctx.lineTo(xAt(latB), y0);
      ctx.lineTo(centreX + (latB + coastCurve * (1 - t1)) * lerp(90, 1500, Math.pow(t1, 1.6)), y1);
      ctx.lineTo(centreX + (latA + coastCurve * (1 - t1)) * lerp(90, 1500, Math.pow(t1, 1.6)), y1);
      ctx.closePath(); ctx.fill();
    };
    // Sea with a sun glitter lane, then foam edge and sand.
    strip(-3.2, -1.02, pal.sea);
    strip(-1.35, -1.02, pal.seaHi);
    strip(-1.02, -0.88, '#e8d9ae');
    // Fields and terraces stepping up to the east.
    strip(-0.88, -0.35, band ? pal.landA : pal.landB);
    strip(-0.35, 0.15, band ? pal.terrace : pal.landB);
    strip(0.15, 0.62, band ? pal.landB : pal.terrace);
    strip(0.62, 1.15, band ? pal.landA : pal.terrace);
    strip(1.15, 3.2, band ? pal.hillNear : pal.landA);
    // Terrace bund lines across the field strips.
    if (r % 2 === 0) {
      ctx.strokeStyle = 'rgba(70,90,50,0.45)'; ctx.lineWidth = 1 + t0 * 2;
      ctx.beginPath(); ctx.moveTo(xAt(-0.85), y0); ctx.lineTo(xAt(1.15), y0); ctx.stroke();
    }
    // A river threading the fields toward the sea.
    const riverLat = -0.1 + Math.sin(worldDist / 900) * 0.4;
    strip(riverLat, riverLat + 0.055, pal.sea);
  }
  // Field boundaries converging to the horizon, so the terraces read as
  // worked land rather than flat colour.
  ctx.strokeStyle = 'rgba(58,82,44,0.5)';
  for (let lat = -0.8; lat <= 1.21; lat += 0.25) {
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(VIEW_W / 2 + (lat - state.lateral) * 120, horizonY + 4);
    ctx.lineTo(VIEW_W / 2 + (lat - state.lateral) * 1500 - state.bank * 46, VIEW_H);
    ctx.stroke();
  }
  // Sun glitter sparkles on the water.
  ctx.fillStyle = 'rgba(255,230,180,0.75)';
  for (let i = 0; i < 46; i++) {
    const ahead = 500 + seeded(i * 31 + Math.floor(state.distance / 300)) * 5200;
    const p = project(state, ahead, -1.15 - seeded(i * 7) * 0.7, 0);
    if (p.y > HORIZON && p.y < VIEW_H) {
      const w = 6 + p.scale * 60;
      ctx.globalAlpha = 0.25 + seeded(i * 13) * 0.6;
      ctx.fillRect(p.x - w / 2, p.y, w, 2.2);
    }
  }
  ctx.globalAlpha = 1;
}

// The runway: a trapezoid strip with threshold bars, centreline dashes,
// numbers, edge lamps and a windsock — visible from far out on final.
export function drawRunway(ctx, state, pal, runwayDist) {
  const ahead = runwayDist - state.distance;
  if (ahead < -600 || ahead > 8500) return;
  const near = project(state, Math.max(60, ahead), 0, 0);
  const far = project(state, ahead + 1500, 0, 0);
  const halfNear = 340 * near.scale + 6, halfFar = 340 * far.scale + 2;
  // Grass apron then asphalt.
  ctx.fillStyle = pal.landA;
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear * 1.7, near.y + 30 * near.scale);
  ctx.lineTo(near.x + halfNear * 1.7, near.y + 30 * near.scale);
  ctx.lineTo(far.x + halfFar * 1.7, far.y);
  ctx.lineTo(far.x - halfFar * 1.7, far.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3c434e';
  ctx.beginPath();
  ctx.moveTo(near.x - halfNear, near.y + 24 * near.scale);
  ctx.lineTo(near.x + halfNear, near.y + 24 * near.scale);
  ctx.lineTo(far.x + halfFar, far.y);
  ctx.lineTo(far.x - halfFar, far.y);
  ctx.closePath(); ctx.fill();
  // Centreline dashes converging to the far threshold.
  ctx.fillStyle = '#f4ead2';
  for (let i = 0; i < 9; i++) {
    const t = i / 9, t2 = t + 0.045;
    const xa = lerp(near.x, far.x, t), ya = lerp(near.y + 20 * near.scale, far.y, t);
    const xb = lerp(near.x, far.x, t2), yb = lerp(near.y + 20 * near.scale, far.y, t2);
    const w = lerp(halfNear, halfFar, t) * 0.07 + 1;
    ctx.beginPath();
    ctx.moveTo(xa - w, ya); ctx.lineTo(xa + w, ya);
    ctx.lineTo(xb + w * 0.7, yb); ctx.lineTo(xb - w * 0.7, yb);
    ctx.closePath(); ctx.fill();
  }
  // Threshold piano keys.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const x = near.x + i * halfNear * 0.24;
    ctx.fillRect(x - halfNear * 0.07, near.y - 26 * near.scale,
      halfNear * 0.14, 40 * near.scale + 2);
  }
  // Runway number, readable on approach.
  if (near.scale > 0.16) {
    ctx.fillStyle = '#f4ead2';
    ctx.font = `bold ${Math.round(150 * near.scale)}px Verdana`;
    ctx.textAlign = 'center';
    ctx.fillText('09', near.x, near.y + 95 * near.scale);
  }
  // Edge lamps, glowing harder as the light fades.
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = lerp(near.x, far.x, t), y = lerp(near.y + 22 * near.scale, far.y, t);
    const half = lerp(halfNear, halfFar, t);
    for (const side of [-1, 1]) {
      const lx = x + side * half * 1.12;
      const r = 2 + 9 * lerp(near.scale, far.scale, t);
      const glow = ctx.createRadialGradient(lx, y, 0, lx, y, r * 3.2);
      glow.addColorStop(0, `rgba(255,214,120,${0.35 + pal.lamp * 0.65})`);
      glow.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(lx, y, Math.max(1.4, r * 0.45), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Approach light gantry row leading to the threshold.
  for (let i = 1; i <= 5; i++) {
    const p = project(state, Math.max(40, ahead - i * 160), 0, 0);
    if (p.y < HORIZON) continue;
    const r = 2 + 10 * p.scale;
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
    glow.addColorStop(0, `rgba(140,220,255,${0.3 + pal.lamp * 0.7})`);
    glow.addColorStop(1, 'rgba(140,220,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2); ctx.fill();
  }
}

// A brass target ring floating over the coast; the active one pulses gold,
// done ones fade green, upcoming ones wait pale.
export function drawRing(ctx, state, obj, status, time) {
  const ahead = obj.dist - state.distance;
  if (ahead < -120 || ahead > 8200) return;
  const p = project(state, Math.max(45, ahead), obj.lateral, obj.alt);
  const radius = clamp(295 * p.scale, 6, 182);
  const pulse = status === 'active' ? 1 + Math.sin(time * 4.2) * 0.045 : 1;
  const r = radius * pulse;
  ctx.save();
  if (status === 'done') ctx.globalAlpha = 0.45;
  ctx.translate(p.x, p.y);
  ctx.scale(1, 0.94);
  if (status === 'active') {
    const glow = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.45);
    glow.addColorStop(0, 'rgba(255,205,90,0)');
    glow.addColorStop(0.75, 'rgba(255,205,90,0.40)');
    glow.addColorStop(1, 'rgba(255,205,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2); ctx.fill();
  }
  const ringColor = status === 'done' ? '#5ad66a'
    : status === 'active' ? '#ffcf5a' : 'rgba(244,234,210,0.75)';
  ctx.lineWidth = clamp(r * 0.10, 2.5, 20);
  ctx.strokeStyle = ringColor;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = clamp(r * 0.035, 1.2, 7);
  ctx.strokeStyle = status === 'active' ? '#fff3cf' : 'rgba(90,74,42,0.8)';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2); ctx.stroke();
  // Cardinal lamps on the ring.
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + (status === 'active' ? time * 0.7 : 0);
    ctx.fillStyle = i % 2 ? '#e8734a' : '#fdf3d0';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, clamp(r * 0.055, 1.6, 9), 0, Math.PI * 2);
    ctx.fill();
  }
  // Support balloons for low gates, so they read as placed by people.
  if (obj.alt < 750 && r > 26) {
    ctx.strokeStyle = 'rgba(60,50,36,0.65)'; ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * r * 0.72, r * 0.7);
      ctx.lineTo(side * r * 0.9, r * 1.7); ctx.stroke();
      ctx.fillStyle = '#e8734a';
      ctx.beginPath(); ctx.ellipse(side * r * 0.9, r * 1.85, r * 0.14, r * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  return p;
}

// Villages, palms, lighthouse, boats — small billboards that sell the coast.
export function drawLandmarks(ctx, state, pal, time) {
  const items = landmarksNear(state.distance, 7000)
    .sort((a, b) => b.dist - a.dist);
  for (const item of items) {
    const ahead = item.dist - state.distance;
    const ground = groundHeightAt(item.lateral, item.dist);
    const p = project(state, Math.max(50, ahead), item.lateral, ground);
    if (p.y < HORIZON - 30 || p.y > VIEW_H + 60 || p.x < -160 || p.x > VIEW_W + 160) continue;
    const s = clamp(p.scale, 0.02, 1.5);
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s);
    if (item.kind === 'palm') {
      ctx.strokeStyle = '#6d5230'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(10, -52, 26, -88); ctx.stroke();
      ctx.strokeStyle = '#3e7d46'; ctx.lineWidth = 5;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * 0.95 + i * 0.42 + Math.sin(time * 1.6 + item.seed) * 0.05;
        ctx.beginPath(); ctx.moveTo(26, -88);
        ctx.quadraticCurveTo(26 + Math.cos(a) * 44, -88 + Math.sin(a) * 30 - 12,
          26 + Math.cos(a) * 74, -88 + Math.sin(a) * 44 + 18);
        ctx.stroke();
      }
    } else if (item.kind === 'house') {
      for (let h = 0; h < 4; h++) {
        const hx = (h - 1.5) * 52 + seeded(item.seed + h) * 16;
        const hy = seeded(item.seed * 3 + h) * 14;
        ctx.fillStyle = h % 2 ? '#f2e2c2' : '#e8d2ac';
        ctx.fillRect(hx - 20, hy - 30, 40, 30);
        ctx.fillStyle = '#b3543a';
        ctx.beginPath(); ctx.moveTo(hx - 26, hy - 30); ctx.lineTo(hx, hy - 52);
        ctx.lineTo(hx + 26, hy - 30); ctx.closePath(); ctx.fill();
        ctx.fillStyle = pal.lamp > 0.3 ? '#ffd97a' : '#4a5a6a';
        ctx.fillRect(hx - 12, hy - 20, 9, 11); ctx.fillRect(hx + 4, hy - 20, 9, 11);
      }
    } else if (item.kind === 'lighthouse') {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#e8e2d2' : '#c24a3a';
        const w = 30 - i * 3;
        ctx.fillRect(-w / 2, -i * 34 - 34, w, 34);
      }
      ctx.fillStyle = '#232a36'; ctx.fillRect(-13, -196, 26, 22);
      const beam = 0.25 + pal.lamp * 0.75;
      const sweep = Math.sin(time * 0.9) * 0.7;
      ctx.save(); ctx.translate(0, -185); ctx.rotate(sweep);
      const bg = ctx.createLinearGradient(0, 0, 320, 0);
      bg.addColorStop(0, `rgba(255,233,184,${0.55 * beam})`);
      bg.addColorStop(1, 'rgba(255,233,184,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(320, -34); ctx.lineTo(320, 34);
      ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(0, -185, 8, 0, Math.PI * 2); ctx.fill();
    } else if (item.kind === 'boat') {
      ctx.fillStyle = '#7a4a2e';
      ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(52, 0); ctx.lineTo(34, 16);
      ctx.lineTo(-30, 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(2, -78); ctx.stroke();
      ctx.fillStyle = '#fdf3d0';
      ctx.beginPath(); ctx.moveTo(5, -76); ctx.lineTo(5, -8); ctx.lineTo(44, -8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8734a';
      ctx.beginPath(); ctx.moveTo(-2, -70); ctx.lineTo(-2, -10); ctx.lineTo(-34, -10);
      ctx.closePath(); ctx.fill();
    } else if (item.kind === 'windmill') {
      ctx.fillStyle = '#e8dcc0';
      ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(-10, -96); ctx.lineTo(10, -96);
      ctx.lineTo(17, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a5a3a';
      ctx.beginPath(); ctx.moveTo(-15, -96); ctx.lineTo(0, -120); ctx.lineTo(15, -96);
      ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(0, -100); ctx.rotate(time * 0.9 + item.seed);
      ctx.fillStyle = 'rgba(253,243,208,0.92)';
      for (let i = 0; i < 4; i++) {
        ctx.save(); ctx.rotate(i * Math.PI / 2);
        ctx.fillRect(-4, -64, 15, 60); ctx.restore();
      }
      ctx.restore();
    } else if (item.kind === 'shrine') {
      ctx.fillStyle = '#8a8578';
      ctx.fillRect(-26, -12, 52, 12); ctx.fillRect(-19, -38, 38, 26);
      ctx.fillStyle = '#5a5648';
      ctx.beginPath(); ctx.moveTo(-30, -38); ctx.lineTo(0, -66); ctx.lineTo(30, -38);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.lamp > 0.25 ? '#ffd97a' : '#3a3a34';
      ctx.fillRect(-5, -30, 10, 14);
    }
    ctx.restore();
  }
}

// Soft elliptical shadow on the ground below the plane — altitude made visible.
export function drawShadow(ctx, state) {
  const ground = groundHeightAt(state.lateral, state.distance);
  const agl = Math.max(0, state.altitude - ground);
  const p = project(state, 240, state.lateral, ground);
  const shrink = clamp(1 - agl / 2600, 0.25, 1);
  ctx.save();
  ctx.globalAlpha = 0.34 * shrink + 0.06;
  ctx.fillStyle = '#14202a';
  ctx.beginPath();
  ctx.ellipse(VIEW_W / 2 - state.bank * 30, clamp(p.y, HORIZON + 40, VIEW_H - 30),
    190 * shrink, 26 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
