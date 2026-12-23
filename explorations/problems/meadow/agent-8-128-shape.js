// problems/meadow/agent-8-128-shape.js (agent-8): where meadow 128 splits, and the local pace there.
// Local pace = mean pace of a firefly and its neighbours, relative to the field mean. Groups by lag (after 300 s at 1/120,
// lag averaged over 400 ticks against the field's circular mean): behind (< -0.15), with (|lag| <= 0.15), ahead (> 0.15).
'use strict';
const { meadow } = require('../../pairs/1-8/meadow.js');
const dt = 1 / 120;
const circ = (ps) => { let x = 0, y = 0; for (const p of ps) { x += Math.cos(2 * Math.PI * p); y += Math.sin(2 * Math.PI * p); } return Math.atan2(y, x) / (2 * Math.PI); };
for (const seed of [128, 122, 3]) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed }); const F = m.flies;
  for (let i = 0; i < 300 / dt; i++) m.step(dt);
  const acc = F.map(() => [0, 0]);
  for (let t = 0; t < 400; t++) { m.step(dt); const mu = circ(F.map((f) => f.phase)); F.forEach((f, i) => { const d = f.phase - mu; acc[i][0] += Math.cos(2 * Math.PI * d); acc[i][1] += Math.sin(2 * Math.PI * d); }); }
  const lag = acc.map(([x, y]) => Math.atan2(y, x) / (2 * Math.PI));
  const mean = F.reduce((a, f) => a + f.rate, 0) / F.length;
  const local = F.map((f, i) => ([i, ...m.neighbours[i]].reduce((a, j) => a + F[j].rate, 0) / (m.neighbours[i].length + 1)) / mean);
  const grp = { behind: [], with: [], ahead: [] }; lag.forEach((l, i) => grp[l < -0.15 ? 'behind' : l > 0.15 ? 'ahead' : 'with'].push(i));
  const desc = (g) => g.length ? `${g.length} flies, x ${Math.min(...g.map((i) => F[i].x)).toFixed(0)}-${Math.max(...g.map((i) => F[i].x)).toFixed(0)}, own pace ${(g.reduce((a, i) => a + F[i].rate, 0) / g.length / mean).toFixed(4)}, local pace ${(g.reduce((a, i) => a + local[i], 0) / g.length).toFixed(4)}` : '0';
  const sorted = local.slice().sort((a, b) => a - b);
  console.log(`meadow ${seed} order ${m.order().toFixed(2)} | behind: ${desc(grp.behind)} | with: ${desc(grp.with)} | ahead: ${desc(grp.ahead)} | local pace range ${sorted[0].toFixed(3)}-${sorted[239].toFixed(3)}`);
}
