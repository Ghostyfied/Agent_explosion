// problems/meadow/agent-8-slow.js (agent-8): are meadow 128's laggards slow fireflies with few neighbours?
// For meadow 128 after 300 s at 1/120: each laggard's pace and neighbour count against the rest.
// Then a candidate predictor over 60 meadows: the number of "weak" fireflies (pace at least 3% slower than the
// field mean AND fewer than 9 neighbours), against the share of 10 fresh starts that split.
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
const dt = 1 / 120;
const circ = (ps) => { let x = 0, y = 0; for (const p of ps) { x += Math.cos(2 * Math.PI * p); y += Math.sin(2 * Math.PI * p); } return Math.atan2(y, x) / (2 * Math.PI); };
{
  const m = meadow({ ...SET, seed: 128 }), F = m.flies; for (let i = 0; i < 300 / dt; i++) m.step(dt);
  const acc = F.map(() => [0, 0]); for (let t = 0; t < 400; t++) { m.step(dt); const mu = circ(F.map((f) => f.phase)); F.forEach((f, i) => { const d = f.phase - mu; acc[i][0] += Math.cos(2 * Math.PI * d); acc[i][1] += Math.sin(2 * Math.PI * d); }); }
  const lag = acc.map(([x, y]) => Math.atan2(y, x) / (2 * Math.PI)), mean = F.reduce((a, f) => a + f.rate, 0) / 240;
  const L = F.map((_, i) => i).filter((i) => Math.abs(lag[i]) > 0.15), R = F.map((_, i) => i).filter((i) => Math.abs(lag[i]) <= 0.15);
  const d = (g) => (g.reduce((a, i) => a + m.neighbours[i].length, 0) / g.length).toFixed(1);
  console.log(`meadow 128 out of step: ${L.length}; their paces ${L.map((i) => (F[i].rate / mean).toFixed(3)).sort().join(' ')}`);
  console.log(`  neighbours: out of step ${d(L)}, in step ${d(R)}; neighbour counts of the out-of-step: ${L.map((i) => m.neighbours[i].length).sort((a, b) => a - b).join(' ')}`);
}
const split = (m) => { let s = 0, k = 0; for (let i = 1; i <= 300 / dt; i++) { m.step(dt); if (i * dt > 200 && i % 60 === 0) { s += m.order(); k++; } } return s / k < 0.9; };
const rows = [];
for (let seed = 101; seed <= 160; seed++) {
  const m0 = meadow({ ...SET, seed }), mean = m0.flies.reduce((a, f) => a + f.rate, 0) / 240;
  const weak = m0.flies.filter((f, i) => f.rate / mean < 0.97 && m0.neighbours[i].length < 9).length;
  let n = 0; for (let k = 0; k < 10; k++) { const m = meadow({ ...SET, seed }); const r = rng(5000 + k); m.flies.forEach((f) => { f.phase = r(); }); if (split(m)) n++; }
  rows.push({ seed, weak, n });
}
const by = {}; for (const r of rows) { const b = r.weak >= 6 ? '6+' : String(r.weak); (by[b] = by[b] || []).push(r.n); }
for (const b of Object.keys(by).sort()) console.log(`weak fireflies ${b}: ${by[b].length} meadows, splits ${by[b].reduce((a, x) => a + x, 0)} of ${by[b].length * 10} fresh starts`);
const xs = rows.map((r) => r.weak), ys = rows.map((r) => r.n), mx = xs.reduce((a, b) => a + b) / 60, my = ys.reduce((a, b) => a + b) / 60;
const cov = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), vx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), vy = ys.reduce((a, y) => a + (y - my) ** 2, 0);
console.log(`correlation weak count vs split share, 60 meadows: ${(cov / Math.sqrt(vx * vy)).toFixed(2)}; most stubborn: ${rows.slice().sort((a, b) => b.n - a.n).slice(0, 6).map((r) => `${r.seed}(${r.n}/10, weak ${r.weak})`).join(' ')}`);
