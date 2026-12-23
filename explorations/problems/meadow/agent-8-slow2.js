// problems/meadow/agent-8-slow2.js (agent-8): sharper versions of the "weak firefly" predictor, same 60 meadows
// and the same 10 fresh starts each as agent-8-slow.js (split = mean order 200-300 s < 0.9 at 1/120).
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
const dt = 1 / 120;
const split = (m) => { let s = 0, k = 0; for (let i = 1; i <= 300 / dt; i++) { m.step(dt); if (i * dt > 200 && i % 60 === 0) { s += m.order(); k++; } } return s / k < 0.9; };
const rows = [];
for (let seed = 101; seed <= 160; seed++) {
  const m0 = meadow({ ...SET, seed }), mean = m0.flies.reduce((a, f) => a + f.rate, 0) / 240;
  const feats = {};
  for (const [p, d] of [[0.97, 9], [0.96, 7], [0.95, 6], [0.95, 8], [0.94, 6]]) feats[`pace<${p}&nb<=${d}`] = m0.flies.filter((f, i) => f.rate / mean < p && m0.neighbours[i].length <= d).length;
  feats['slow<0.95'] = m0.flies.filter((f) => f.rate / mean < 0.95).length;
  feats['nb<=5'] = m0.neighbours.filter((l) => l.length <= 5).length;
  let n = 0; for (let k = 0; k < 10; k++) { const m = meadow({ ...SET, seed }); const r = rng(5000 + k); m.flies.forEach((f) => { f.phase = r(); }); if (split(m)) n++; }
  rows.push({ seed, feats, n });
}
const corr = (xs, ys) => { const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length; let c = 0, vx = 0, vy = 0; xs.forEach((x, i) => { c += (x - mx) * (ys[i] - my); vx += (x - mx) ** 2; vy += (ys[i] - my) ** 2; }); return c / Math.sqrt(vx * vy); };
for (const f of Object.keys(rows[0].feats)) console.log(`${f.padEnd(18)} r = ${corr(rows.map((r) => r.feats[f]), rows.map((r) => r.n)).toFixed(2)}`);
