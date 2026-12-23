// problems/meadow/agent-8-q1c.js (agent-8): C3 redone fairly. C3 compared a meadow's own start over 31 ticks with
// 30 new starts at 1/120 only, and meadow 103's own start does not split at 1/120. Here, own start and 10 new starts
// (rng(1000+k)) run at the SAME ticks: 1/60 to 1/240 in steps of 18 (11 ticks). Split = mean order 200-300 s < 0.9.
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
const split = (m, dt) => { let s = 0, k = 0; const e = Math.round(0.5 / dt); for (let i = 1; i <= Math.round(300 / dt); i++) { m.step(dt); if (i * dt > 200 && i % e === 0) { s += m.order(); k++; } } return s / k < 0.9; };
const ticks = []; for (let d = 60; d <= 240; d += 18) ticks.push(d);
for (const seed of [103, 128, 122, 3]) {
  let own = 0, fresh = 0;
  for (const d of ticks) { if (split(meadow({ ...SET, seed }), 1 / d)) own++; for (let k = 0; k < 10; k++) { const m = meadow({ ...SET, seed }); const r = rng(1000 + k); m.flies.forEach((f) => { f.phase = r(); }); if (split(m, 1 / d)) fresh++; } }
  console.log(`meadow ${seed}: own start splits at ${own}/${ticks.length} ticks; new starts at the same ticks ${fresh}/${ticks.length * 10} (${(100 * fresh / ticks.length / 10).toFixed(0)}%)`);
}
