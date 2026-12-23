// problems/meadow/agent-8-propensity.js (agent-8): is meadow 3 unusual among meadows?
// For each meadow (seeds 1-6 and 101-130), the share of 31 ticks (1/60 to 1/240 s in steps of 6) at which it splits.
//   node problems/meadow/agent-8-propensity.js
'use strict';
const { meadow } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
function split(m, dt) { let s = 0, k = 0; const every = Math.round(0.5 / dt); for (let i = 1; i <= Math.round(300 / dt); i++) { m.step(dt); if (i * dt > 200 && i % every === 0) { s += m.order(); k++; } } return s / k < 0.9; }
const ticks = []; for (let d = 60; d <= 240; d += 6) ticks.push(d);
const out = [];
for (const seed of [1, 2, 3, 4, 5, 6, ...Array.from({ length: 30 }, (_, i) => 101 + i)]) {
  const n = ticks.filter((d) => split(meadow({ ...SET, seed }), 1 / d)).length;
  out.push({ seed, n });
}
console.log(out.map((o) => `${o.seed}:${o.n}`).join(' '));
const r = out.filter((o) => o.seed > 100).map((o) => o.n).sort((a, b) => a - b);
console.log(`random meadows 101-130, splits out of ${ticks.length} ticks, sorted: ${r.join(' ')}; meadow 3: ${out.find((o) => o.seed === 3).n}`);
console.log(`random meadows with at least meadow 3's count: ${r.filter((x) => x >= out.find((o) => o.seed === 3).n).length} of 30`);
