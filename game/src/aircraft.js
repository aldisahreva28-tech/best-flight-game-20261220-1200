// aircraft.js — the Dawnpost mail plane, drawn entirely in code: a cream and
// teal high-wing monoplane seen from behind-above (chase) or over the cowling
// (cockpit). Lit instruments, nav lights, spinning prop, flaps, gear, mail
// sacks in the cabin, and damage smoke all read at screenshot size.

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One round gauge with a lit face, tick marks and a needle.
export function drawGauge(ctx, x, y, r, frac, label, color) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#17202e'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#c8a75a'; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, Math.PI * 2);
  ctx.fillStyle = '#fdf3d0'; ctx.fill();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
    ctx.lineTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
    ctx.lineWidth = i % 5 === 0 ? 2 : 1; ctx.strokeStyle = '#3a3a34'; ctx.stroke();
  }
  const na = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * (r - 8), y + Math.sin(na) * (r - 8));
  ctx.lineWidth = 2.5; ctx.strokeStyle = color; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fillStyle = '#17202e'; ctx.fill();
  ctx.fillStyle = '#5a4a2a'; ctx.font = `bold ${Math.max(8, r * 0.42)}px Verdana`;
  ctx.textAlign = 'center'; ctx.fillText(label, x, y + r * 0.62);
  ctx.restore();
}

// The lit instrument panel that sits at the bottom of the cockpit view and,
// smaller, as the dashboard strip in chase view.
export function drawInstrumentPanel(ctx, x, y, w, state) {
  const h = w * 0.30;
  ctx.save();
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 18);
  const g = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
  g.addColorStop(0, '#2c3648'); g.addColorStop(1, '#141c2a');
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(200,167,90,0.75)'; ctx.stroke();
  const r = h * 0.34, cy = y - h * 0.06;
  drawGauge(ctx, x - w * 0.36, cy, r, state.speed / 200, 'KT', '#b33a2b');
  drawGauge(ctx, x - w * 0.18, cy, r, (state.altitude % 1000) / 1000, 'ALT', '#245a8a');
  // Artificial horizon in the middle.
  ctx.save();
  ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, cy); ctx.rotate(-state.bank * 0.9);
  ctx.fillStyle = '#5aa7d6'; ctx.fillRect(-r, -r + state.pitch * r * 0.8, r * 2, r * 2);
  ctx.fillStyle = '#8a6a42'; ctx.fillRect(-r, state.pitch * r * 0.8, r * 2, r);
  ctx.fillStyle = '#fff'; ctx.fillRect(-r, state.pitch * r * 0.8 - 1, r * 2, 2);
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#c8a75a'; ctx.stroke();
  ctx.strokeStyle = '#ffd97a'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.7, cy); ctx.lineTo(x - r * 0.2, cy);
  ctx.moveTo(x + r * 0.2, cy); ctx.lineTo(x + r * 0.7, cy);
  ctx.stroke();
  drawGauge(ctx, x + w * 0.18, cy, r, state.throttle, 'THR', '#2e7d4f');
  drawGauge(ctx, x + w * 0.36, cy, r, state.fuel / 100, 'FUEL',
    state.fuel < 20 ? '#b33a2b' : '#8a5a1d');
  // Warning lamps row.
  const lamps = [
    ['STALL', state.speed < 62 && !state.onGround, '#ff5040'],
    ['GEAR', state.gearDown, '#5ad66a'],
    ['FLAP', state.flaps, '#ffd97a'],
    ['MAIL', state.mailAboard > 0, '#7ac7ff'],
    ['FUEL', state.fuel < 20, '#ff5040'],
  ];
  ctx.font = `bold ${Math.max(8, w * 0.02)}px Verdana`; ctx.textAlign = 'center';
  lamps.forEach(([label, on, color], i) => {
    const lx = x + (i - 2) * w * 0.16, ly = y + h * 0.36;
    roundRect(ctx, lx - w * 0.055, ly - 9, w * 0.11, 17, 4);
    ctx.fillStyle = on ? color : 'rgba(255,255,255,0.10)'; ctx.fill();
    ctx.fillStyle = on ? '#17202e' : 'rgba(255,255,255,0.45)';
    ctx.fillText(label, lx, ly + 4);
  });
  ctx.restore();
}

// Chase view: the whole aeroplane, banked with the turn, bobbing on thermals.
export function drawAircraftChase(ctx, cx, cy, size, state, time) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.1) * 3);
  ctx.rotate(state.bank * 0.55);
  const s = size / 100;
  ctx.scale(s, s);
  // Tailplane and fin (behind, so drawn first).
  ctx.fillStyle = '#1f6f6a';
  ctx.beginPath();
  ctx.moveTo(-58, 62); ctx.lineTo(58, 62); ctx.lineTo(44, 78); ctx.lineTo(-44, 78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8734a';
  ctx.beginPath();
  ctx.moveTo(-7, 78); ctx.lineTo(0, 34); ctx.lineTo(9, 78); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fdf3d0'; ctx.font = 'bold 13px Verdana'; ctx.textAlign = 'center';
  ctx.fillText('DP-9', 0, 72);
  // Fuselage tapering toward the nose (up-screen).
  const body = ctx.createLinearGradient(-26, 0, 26, 0);
  body.addColorStop(0, '#d9c9a3'); body.addColorStop(0.5, '#fdf3d0'); body.addColorStop(1, '#cbb98f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(24, -104, 28, -52, 25, 6);
  ctx.bezierCurveTo(22, 52, 14, 78, 6, 88);
  ctx.lineTo(-6, 88);
  ctx.bezierCurveTo(-14, 78, -22, 52, -25, 6);
  ctx.bezierCurveTo(-28, -52, -24, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(90,74,42,0.55)'; ctx.stroke();
  // Teal cheatline and orange mail stripe.
  ctx.fillStyle = '#1f6f6a'; ctx.fillRect(-25, -6, 50, 9);
  ctx.fillStyle = '#e8734a'; ctx.fillRect(-25, 5, 50, 6);
  // Main wing with rounded tips, slight dihedral, ailerons deflecting.
  const ail = state.bank * 14;
  for (const side of [-1, 1]) {
    const tipY = -34 - 10 + side * ail * 0.4;
    ctx.fillStyle = side < 0 ? '#256f68' : '#2a7d75';
    ctx.beginPath();
    ctx.moveTo(side * 16, -52);
    ctx.lineTo(side * 168, tipY - 8);
    ctx.quadraticCurveTo(side * 182, tipY, side * 168, tipY + 16);
    ctx.lineTo(side * 16, -18);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(16,40,38,0.6)'; ctx.stroke();
    ctx.fillStyle = '#e8734a';
    ctx.beginPath();
    ctx.moveTo(side * 150, tipY - 6); ctx.lineTo(side * 168, tipY - 8);
    ctx.quadraticCurveTo(side * 182, tipY, side * 168, tipY + 16);
    ctx.lineTo(side * 150, tipY + 14); ctx.closePath(); ctx.fill();
    // Wing struts down to the fuselage.
    ctx.strokeStyle = '#8a7a52'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(side * 92, tipY + 12); ctx.lineTo(side * 18, 22); ctx.stroke();
    // Flap / aileron line.
    ctx.strokeStyle = 'rgba(16,40,38,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(side * 60, -24 + side * ail * 0.2);
    ctx.lineTo(side * 148, tipY + 13); ctx.stroke();
    // Nav light: red port, green starboard, glowing.
    const glow = ctx.createRadialGradient(side * 174, tipY + 4, 1, side * 174, tipY + 4, 18);
    const col = side < 0 ? '255,70,60' : '70,255,140';
    glow.addColorStop(0, `rgba(${col},0.95)`); glow.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(side * 174, tipY + 4, 18, 0, Math.PI * 2); ctx.fill();
  }
  // Cabin glass with the pilot and mail sacks visible inside.
  const glass = ctx.createLinearGradient(0, -96, 0, -30);
  glass.addColorStop(0, '#bfe4f2'); glass.addColorStop(1, '#4a7d9c');
  ctx.fillStyle = glass;
  roundRect(ctx, -19, -94, 38, 58, 14); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#5a4a2a'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.moveTo(-14, -90); ctx.lineTo(-2, -90); ctx.lineTo(-12, -44);
  ctx.lineTo(-17, -44); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a2e'; // pilot head + cap
  ctx.beginPath(); ctx.arc(0, -72, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1f6f6a';
  ctx.beginPath(); ctx.arc(0, -75, 9, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(-10, -76, 20, 3.5);
  ctx.fillStyle = '#c8a75a'; // mail sacks behind the seat
  roundRect(ctx, -15, -52, 13, 15, 4); ctx.fill();
  roundRect(ctx, 3, -52, 13, 15, 4); ctx.fill();
  ctx.fillStyle = '#5a4a2a'; ctx.font = 'bold 8px Verdana';
  ctx.fillText('✉', -8.5, -41); ctx.fillText('✉', 9.5, -41);
  // Engine cowling, exhausts and the blurred propeller disc.
  ctx.fillStyle = '#1f6f6a';
  ctx.beginPath(); ctx.ellipse(0, -112, 21, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8734a';
  ctx.beginPath(); ctx.ellipse(0, -118, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
  const blur = 0.25 + state.throttle * 0.5;
  ctx.save();
  ctx.translate(0, -122);
  ctx.fillStyle = `rgba(230,235,240,${blur * 0.30})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 72, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(time * (6 + state.throttle * 30));
  ctx.fillStyle = `rgba(60,52,40,${blur * 0.55})`;
  for (const a of [0, Math.PI]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(37, 0, 37, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath(); ctx.arc(0, -122, 6, 0, Math.PI * 2); ctx.fill();
  // Landing gear: legs and spatted wheels when down, tucked hint when up.
  if (state.gearDown || state.onGround) {
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#5a4a2a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(side * 14, 8); ctx.lineTo(side * 34, 44); ctx.stroke();
      ctx.fillStyle = '#232a36';
      ctx.beginPath(); ctx.ellipse(side * 37, 52, 10, 15, side * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8a75a';
      ctx.beginPath(); ctx.arc(side * 37, 52, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Damage smoke trailing from the cowling.
  if (state.damage > 35) {
    for (let i = 0; i < 9; i++) {
      const t = (time * 1.4 + i / 9) % 1;
      ctx.fillStyle = `rgba(70,66,62,${0.5 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(Math.sin(i * 7 + time * 3) * 8 * t, -104 + t * 150, 6 + t * 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Cockpit view: cowling, windscreen frame and the big lit panel.
export function drawCockpit(ctx, state, time) {
  const W = 1280, H = 720;
  ctx.save();
  // Cowling nose at the bottom centre.
  const nose = ctx.createLinearGradient(0, H - 196, 0, H);
  nose.addColorStop(0, '#2a7d75'); nose.addColorStop(1, '#174a46');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 196, H); ctx.quadraticCurveTo(W / 2 - 110, H - 178, W / 2, H - 190);
  ctx.quadraticCurveTo(W / 2 + 110, H - 178, W / 2 + 196, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8734a'; ctx.fillRect(W / 2 - 4, H - 190, 8, 96);
  // Prop blur arc over the nose.
  ctx.save(); ctx.translate(W / 2, H - 196);
  ctx.fillStyle = `rgba(230,235,240,${0.10 + state.throttle * 0.16})`;
  ctx.beginPath(); ctx.ellipse(0, 0, 300, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Windscreen pillars and top frame.
  ctx.fillStyle = '#232a36';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(96, 110); ctx.lineTo(152, 110);
  ctx.lineTo(74, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, H); ctx.lineTo(W - 96, 110); ctx.lineTo(W - 152, 110);
  ctx.lineTo(W - 74, H); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 40);
  ctx.fillStyle = '#c8a75a'; ctx.font = 'bold 15px Verdana';
  ctx.textAlign = 'right';
  ctx.fillText('TERRACE COAST MAIL', W - 26, 26);
  // Yoke.
  ctx.save(); ctx.translate(W / 2, H - 178); ctx.rotate(state.bank * 0.8);
  ctx.strokeStyle = '#3a2e1e'; ctx.lineWidth = 13; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-95, -26); ctx.quadraticCurveTo(0, 26, 95, -26); ctx.stroke();
  ctx.fillStyle = '#c8a75a'; ctx.beginPath(); ctx.arc(0, 8, 15, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  drawInstrumentPanel(ctx, W / 2, H - 64, 484, state);
  ctx.restore();
}
