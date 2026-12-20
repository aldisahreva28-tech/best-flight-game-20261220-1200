// world.js — the Terrace Coast: sky palettes by time of day, deterministic
// terrain features (terraces, coast, islands, villages, lighthouse), and the
// projection that turns world distance/lateral/altitude into screen points.
// Everything is seeded arithmetic — no assets, no network, same coast every run.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HORIZON = 318;

// Deterministic pseudo-random from an integer seed (stable across runs).
export function seeded(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }

// Sky/sea/land palettes keyed by timeOfDay 0..1 (dawn -> noon -> dusk).
const PALETTES = [
  { at: 0.00, skyTop: '#2c3e63', skyMid: '#7d6a8f', skyLow: '#f2a56b', sun: '#ffd9a0',
    sea: '#2e5f7a', seaHi: '#e8a06a', landA: '#5d7d4a', landB: '#7fa05c', terrace: '#a8c686',
    hillFar: '#5b5f7d', hillNear: '#42563f', cloud: 'rgba(255,214,190,0.85)', lamp: 1 },
  { at: 0.18, skyTop: '#3d5a8a', skyMid: '#c98a7a', skyLow: '#ffc98a', sun: '#ffe9b8',
    sea: '#35708c', seaHi: '#f7c489', landA: '#648a4e', landB: '#8cb168', terrace: '#b5d48e',
    hillFar: '#6d6a8a', hillNear: '#4c6547', cloud: 'rgba(255,230,210,0.9)', lamp: 0.7 },
  { at: 0.42, skyTop: '#2f6fb4', skyMid: '#7db8dd', skyLow: '#d8eef2', sun: '#fff6d8',
    sea: '#1f7fa8', seaHi: '#bfe8f2', landA: '#5f9c4e', landB: '#93c46a', terrace: '#c2e29a',
    hillFar: '#7d9bb5', hillNear: '#527a52', cloud: 'rgba(255,255,255,0.95)', lamp: 0 },
  { at: 0.66, skyTop: '#35608f', skyMid: '#d9a05f', skyLow: '#ffd9a0', sun: '#ffdf9e',
    sea: '#2a6d8f', seaHi: '#f2c078', landA: '#6d9450', landB: '#a4b45e', terrace: '#cdd68a',
    hillFar: '#7d6a7d', hillNear: '#55663f', cloud: 'rgba(255,225,190,0.9)', lamp: 0.35 },
  { at: 0.88, skyTop: '#1d2748', skyMid: '#6d4468', skyLow: '#e8734a', sun: '#ffb37a',
    sea: '#224a66', seaHi: '#e88a5a', landA: '#435c3e', landB: '#5f7a4a', terrace: '#7d9c66',
    hillFar: '#3d3a5c', hillNear: '#2e4034', cloud: 'rgba(240,180,170,0.8)', lamp: 1 },
  { at: 1.00, skyTop: '#141c36', skyMid: '#3d3054', skyLow: '#8a4a52', sun: '#e88a6a',
    sea: '#18364e', seaHi: '#c46a52', landA: '#33482f', landB: '#47603c', terrace: '#5f7f52',
    hillFar: '#2c2848', hillNear: '#22332a', cloud: 'rgba(200,150,160,0.75)', lamp: 1 },
];

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  const c = A.map((v, i) => Math.round(lerp(v, B[i], t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function paletteAt(timeOfDay) {
  const t = clamp(timeOfDay, 0, 1);
  let i = 0;
  while (i < PALETTES.length - 2 && PALETTES[i + 1].at < t) i++;
  const a = PALETTES[i], b = PALETTES[i + 1];
  const f = clamp((t - a.at) / Math.max(0.0001, b.at - a.at), 0, 1);
  const out = { lamp: lerp(a.lamp, b.lamp, f), cloud: f < 0.5 ? a.cloud : b.cloud };
  for (const k of ['skyTop', 'skyMid', 'skyLow', 'sun', 'sea', 'seaHi', 'landA', 'landB',
    'terrace', 'hillFar', 'hillNear']) out[k] = mixHex(a[k], b[k], f);
  return out;
}

// Project a world point ahead of the aircraft to the screen.
// ahead: metres in front, lateral: -1..1 across the valley, alt: feet.
// Camera sits behind/above the plane; the horizon shifts with pitch and roll.
export function project(state, ahead, lateral, altFt) {
  const depth = Math.max(30, ahead);
  const scale = 900 / (depth + 220);               // perspective shrink
  const horizonY = HORIZON + state.pitch * 90;
  const relAlt = (altFt - state.altitude) / 900;   // vertical offset in view units
  const x = VIEW_W / 2
    + (lateral - state.lateral) * 1150 * scale
    - state.bank * 60 * scale;
  const y = horizonY - relAlt * 620 * scale + 150 * scale;
  return { x, y, scale, visible: ahead > -80 && ahead < 9000 };
}

// Ground height under a point, feet — terraces rise to the east (right),
// the sea lies west (left). Used for crash checks and shadow placement.
export function groundHeightAt(lateral, distance) {
  if (lateral < -0.85) return 0;                    // open sea
  const terrace = clamp((lateral + 0.4) / 1.4, 0, 1);
  const steps = Math.floor(terrace * 7) / 7;
  const undulation = Math.sin(distance / 1400 + lateral * 3) * 60;
  return Math.round(steps * 620 + undulation * terrace);
}

// Static landmarks scattered along the coast, generated deterministically.
// kind: palm | house | lighthouse | boat | windmill | shrine
export function landmarksNear(distance, span) {
  const out = [];
  const first = Math.floor((distance - 200) / 260);
  const last = Math.floor((distance + span) / 260);
  for (let i = first; i <= last; i++) {
    const r = seeded(i * 3 + 11);
    const d = i * 260 + r * 180;
    if (d < distance - 150 || d > distance + span) continue;
    const side = seeded(i * 7 + 5);
    let kind = 'palm', lateral = -0.75 + side * 1.7;
    if (i % 23 === 0) { kind = 'lighthouse'; lateral = -0.92; }
    else if (i % 11 === 0) { kind = 'house'; lateral = 0.15 + side * 0.7; }
    else if (i % 17 === 0) { kind = 'windmill'; lateral = 0.55 + side * 0.4; }
    else if (i % 13 === 0) { kind = 'boat'; lateral = -1.25 - side * 0.5; }
    else if (i % 29 === 0) { kind = 'shrine'; lateral = 0.8; }
    else if (side < 0.35) { kind = 'palm'; lateral = -0.8 + side; }
    out.push({ kind, dist: d, lateral, seed: i });
  }
  return out;
}

// Cloud puffs drifting in the sky layer, positioned by heading parallax.
export function cloudsFor(heading, time) {
  const out = [];
  for (let i = 0; i < 26; i++) {
    const base = seeded(i * 13 + 2) * 1600 - 160;
    const drift = ((time * (4 + seeded(i) * 6)) % 1700);
    let x = base + drift - heading * 2.2 * (0.4 + seeded(i * 3));
    x = ((x % 1700) + 1700) % 1700 - 210;
    out.push({
      x, y: 30 + seeded(i * 7 + 1) * 165,
      w: 62 + seeded(i * 5 + 3) * 128, h: 11 + seeded(i * 9) * 16,
      alpha: 0.22 + seeded(i * 11) * 0.38,
    });
  }
  return out;
}

// Birds: a loose V that crosses the view now and then (pure decoration).
export function birdsAt(time) {
  const cycle = (time % 47) / 47;
  if (cycle > 0.35) return [];
  const cx = -80 + cycle / 0.35 * 1500;
  const cy = 150 + Math.sin(time * 0.7) * 26;
  const birds = [];
  for (let i = 0; i < 7; i++) {
    const row = Math.ceil(i / 2), side = i % 2 === 0 ? 1 : -1;
    birds.push({ x: cx - row * 34, y: cy + side * row * 13, flap: Math.sin(time * 9 + i) });
  }
  return birds;
}
