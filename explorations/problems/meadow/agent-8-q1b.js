// problems/meadow/agent-8-q1b.js (agent-8): for the most stubborn meadows, is it the start or the layout?
// Keep each meadow's positions and paces, draw 30 new starting phase sets (rng(1000 + k)), tick 1/120.
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
function split(m, dt) { let s = 0, k = 0; const every = Math.round(0.5 / dt); for (let i = 1; i <= Math.round(300 / dt); i++) { m.step(dt); if (i * dt > 200 && i % every === 0) { s += m.order(); k++; } } return s / k < 0.9; }
for (const seed of [128, 103, 122, 3, 1, 104]) {
  let n = 0; for (let k = 0; k < 30; k++) { const m = meadow({ ...SET, seed }); const r = rng(1000 + k); for (const f of m.flies) f.phase = r(); if (split(m, 1 / 120)) n++; }
  console.log(`meadow ${seed}: own start split at ${seed === 128 ? 29 : seed === 103 ? 23 : seed === 122 ? 20 : seed === 3 ? 5 : 0} of 31 ticks; with its layout and paces but 30 new starts at 1/120: ${n}/30 split`);
}
