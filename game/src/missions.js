// missions.js — the four sorties of Dawnpost, each with a different goal.
// A mission is a list of objectives flown in order: thread a ring, drop a
// mail sack over a village, skim a terrace gate low, then land on the strip.
// Fuel, hull damage and the clock turn every sortie into decisions.

export const MISSIONS = [
  {
    id: 'dawn-mail',
    title: '1 · Dawn Mail Run',
    brief: 'Thread 4 brass rings over the terraces, drop the mail at Kayu Village, then land on Runway 09.',
    timeOfDay: 0.18,            // dawn
    startAlt: 1450, startSpeed: 118, startHeading: 84, fuel: 82,
    parSeconds: 150,
    objectives: [
      { kind: 'ring', label: 'Ring 1 — Terrace Gate', dist: 900,  lateral: -0.25, alt: 1450 },
      { kind: 'ring', label: 'Ring 2 — River Bend',   dist: 2100, lateral: 0.35,  alt: 1250 },
      { kind: 'ring', label: 'Ring 3 — Coast Arch',   dist: 3300, lateral: -0.45, alt: 1050 },
      { kind: 'ring', label: 'Ring 4 — Lighthouse',   dist: 4500, lateral: 0.15,  alt: 900 },
      { kind: 'drop', label: 'Drop mail — Kayu Village', dist: 5600, lateral: 0.0, alt: 800 },
      { kind: 'land', label: 'Land — Runway 09',      dist: 7200, lateral: 0.0,  alt: 0 },
    ],
  },
  {
    id: 'coast-rescue',
    title: '2 · Coast Rescue',
    brief: 'A fishing boat is signalling off the islands. Fly the coast rings fast, drop the rescue kit, and return before fuel runs dry.',
    timeOfDay: 0.42,            // bright morning
    startAlt: 1100, startSpeed: 132, startHeading: 132, fuel: 64,
    parSeconds: 130,
    objectives: [
      { kind: 'ring', label: 'Ring 1 — Island Gap',   dist: 800,  lateral: 0.55,  alt: 1000 },
      { kind: 'ring', label: 'Ring 2 — Reef Channel', dist: 1900, lateral: -0.6,  alt: 850 },
      { kind: 'ring', label: 'Ring 3 — Headland',     dist: 3000, lateral: 0.3,   alt: 950 },
      { kind: 'drop', label: 'Drop kit — Fishing Boat', dist: 4200, lateral: -0.2, alt: 650 },
      { kind: 'ring', label: 'Ring 4 — Home Coast',   dist: 5400, lateral: 0.1,   alt: 900 },
      { kind: 'land', label: 'Land — Runway 09',      dist: 6800, lateral: 0.0,  alt: 0 },
    ],
  },
  {
    id: 'terrace-slalom',
    title: '3 · Terrace Slalom',
    brief: 'Low and precise: skim every terrace gate under 700 ft without clipping a bund. Slow is smooth, smooth is fast.',
    timeOfDay: 0.66,            // golden afternoon
    startAlt: 750, startSpeed: 96, startHeading: 58, fuel: 70,
    parSeconds: 140,
    objectives: [
      { kind: 'ring', label: 'Gate 1 — Upper Terrace', dist: 700,  lateral: -0.5, alt: 620 },
      { kind: 'ring', label: 'Gate 2 — Water Steps',   dist: 1600, lateral: 0.5,  alt: 540 },
      { kind: 'ring', label: 'Gate 3 — Palm Alley',    dist: 2500, lateral: -0.35, alt: 500 },
      { kind: 'ring', label: 'Gate 4 — Stone Bridge',  dist: 3400, lateral: 0.4,  alt: 560 },
      { kind: 'ring', label: 'Gate 5 — Lower Fields',  dist: 4300, lateral: 0.0,  alt: 480 },
      { kind: 'land', label: 'Land — Runway 09',       dist: 5800, lateral: 0.0,  alt: 0 },
    ],
  },
  {
    id: 'dusk-landing',
    title: '4 · Dusk Landing',
    brief: 'Last light, thin fuel, a crosswind off the sea. Follow the runway lamps home and grease the touchdown.',
    timeOfDay: 0.88,            // dusk
    startAlt: 1650, startSpeed: 122, startHeading: 96, fuel: 46,
    parSeconds: 120,
    crosswind: 14,
    objectives: [
      { kind: 'ring', label: 'Ring 1 — Evening Star', dist: 900,  lateral: 0.2,  alt: 1500 },
      { kind: 'ring', label: 'Ring 2 — Harbour Lights', dist: 2200, lateral: -0.3, alt: 1200 },
      { kind: 'ring', label: 'Ring 3 — Final Approach', dist: 3500, lateral: 0.0, alt: 850 },
      { kind: 'land', label: 'Land — Runway 09 (lamps lit)', dist: 5200, lateral: 0.0, alt: 0 },
    ],
  },
];

export function missionByIndex(i) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, i))];
}

// Score a finished sortie: objectives, time against par, fuel left, hull left,
// and the quality of the touchdown. Returns a breakdown the debrief can show.
export function scoreSortie(mission, state) {
  const objectives = state.objectivesDone * 1000;
  const timeBonus = Math.max(0, Math.round((mission.parSeconds - state.elapsed) * 8));
  const fuelBonus = Math.round(Math.max(0, state.fuel) * 6);
  const hullBonus = Math.round(Math.max(0, 100 - state.damage) * 4);
  const landing = state.landingQuality || 0; // 0..500, set on touchdown
  const total = objectives + timeBonus + fuelBonus + hullBonus + landing;
  const grade = total >= 6500 ? 'S' : total >= 5400 ? 'A' : total >= 4300 ? 'B'
    : total >= 3200 ? 'C' : 'D';
  return { objectives, timeBonus, fuelBonus, hullBonus, landing, total, grade };
}

// Human label for the current objective, with distance in nautical miles.
export function objectiveText(mission, state) {
  const obj = mission.objectives[state.objectiveIndex];
  if (!obj) return 'Sortie complete — well flown, postie.';
  const ahead = Math.max(0, obj.dist - state.distance);
  const nm = (ahead / 1852).toFixed(1);
  return `${obj.label} · ${nm} nm`;
}

// Where the pilot should aim next, for the HUD target diamond and minimap.
export function nextObjective(mission, state) {
  return mission.objectives[state.objectiveIndex] || null;
}
