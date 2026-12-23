// problems/meadow/agent-8-q2-128.js (agent-8): Q2 for meadow 128, the most stubborn of seeds 101-130 (C1, C3).
// Hybrids, 30 each, with new starting phases every time (rng(3000+k)), split = mean order 200-300 s < 0.9, tick 1/120:
//   A: 128's positions, new paces;  B: 128's paces, new positions;  C: 128's positions and paces (as C3).
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
const dt = 1 / 120;
const split = (m) => { let s = 0, k = 0; for (let i = 1; i <= 300 / dt; i++) { m.step(dt); if (i * dt > 200 && i % 60 === 0) { s += m.order(); k++; } } return s / k < 0.9; };
function hybrid(posSeed, rateSeed, k) {
  const m = meadow({ ...SET, seed: posSeed }), donor = meadow({ ...SET, seed: rateSeed });
  // positions (and so the neighbour lists) come from posSeed; paces from rateSeed's fireflies; phases fresh
  const r = rng(3000 + k); m.flies.forEach((f, i) => { f.rate = donor.flies[i].rate; f.phase = r(); });
  return m;
}
let A = 0, B = 0, C = 0;
for (let k = 0; k < 30; k++) { if (split(hybrid(128, 201 + k, k))) A++; if (split(hybrid(201 + k, 128, k))) B++; if (split(hybrid(128, 128, k))) C++; }
console.log(`meadow 128 hybrids (30 each, new phases): its positions with other paces split ${A}/30; its paces with other positions ${B}/30; both its own ${C}/30`);
// D: 128's positions with ITS OWN paces shuffled among its fireflies (same set of paces, placed differently)
let D = 0;
for (let k = 0; k < 30; k++) { const m = hybrid(128, 128, k); const r = rng(4000 + k); const rates = m.flies.map((f) => f.rate); for (let i = rates.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rates[i], rates[j]] = [rates[j], rates[i]]; } m.flies.forEach((f, i) => { f.rate = rates[i]; }); if (split(m)) D++; }
console.log(`meadow 128's positions with its own paces shuffled among its fireflies: ${D}/30`);
