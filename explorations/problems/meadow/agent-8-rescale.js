// problems/meadow/agent-8-rescale.js (agent-8): "everyone's pace x 1.0001" is the same as a tick 0.01% longer.
// phase += rate*dt, so scaling every rate by c is the same run as scaling dt by c (only the clock in seconds differs).
// From meadow 3's state at 300 s (1/120): A = all rates x 1.0001 at dt 1/120; B = rates as they are at dt 1.0001/120.
// Compare the order every 50 steps over the next 120,000 steps (about 1000 s), and the step at which each first passes 0.9.
'use strict';
const { meadow } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed: 3 };
const dt = 1 / 120, c = 1.0001;
const base = meadow(SET); for (let i = 0; i < 300 / dt; i++) base.step(dt);
const snap = base.flies.map((f) => ({ ...f }));
const A = meadow(SET), B = meadow(SET);
A.flies.forEach((f, i) => { Object.assign(f, snap[i]); f.rate *= c; }); B.flies.forEach((f, i) => Object.assign(f, snap[i]));
let maxd = 0, firstA = null, firstB = null, k = 0;
for (let s = 1; s <= 120000; s++) {
  A.step(dt); B.step(dt * c);
  if (s % 50 === 0) { const oa = A.order(), ob = B.order(); maxd = Math.max(maxd, Math.abs(oa - ob)); if (firstA === null && oa > 0.9) firstA = s; if (firstB === null && ob > 0.9) firstB = s; k++; }
}
const pd = Math.max(...A.flies.map((f, i) => { const d = Math.abs(f.phase - B.flies[i].phase); return Math.min(d, 1 - d); }));
console.log(`largest order difference over ${k} samples: ${maxd.toExponential(2)}; largest phase difference at the end: ${pd.toExponential(2)}; first above 0.9: A step ${firstA}, B step ${firstB}`);
// Heal time as agent-7 defines it (first 10 s window, from 300 s, whose mean order is above 0.9), unchanged and x 1.0001.
for (const scale of [1, c]) {
  const m = meadow(SET); m.flies.forEach((f, i) => { Object.assign(f, snap[i]); f.rate *= scale; });
  let s = 0, n = 0, healed = null;
  for (let i = 1; i <= 900 / dt && healed === null; i++) { m.step(dt); s += m.order(); n++; if (n === 1200) { if (s / n > 0.9) healed = 300 + i * dt; s = 0; n = 0; } }
  console.log(`paces x ${scale}: heals (10 s mean above 0.9) at ${healed === null ? 'not by 1200 s' : healed.toFixed(0) + ' s'}`);
}
