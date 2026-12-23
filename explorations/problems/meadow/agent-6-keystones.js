#!/usr/bin/env node
// independent check of agent-7's C7.4 (keystones), agent-6's own simulator. From meadow 3's split
// state at 300 s (1/120), set ONE firefly's pace to the field's mean pace, run 200 s more, and call it
// healed if the mean order over the last 50 s is above 0.9. Also: the same 240 runs continued to 400 s,
// to see how many of the "healers" only bring forward the heal meadow 3 makes by itself at ~600 s.
'use strict';
const S = require('./agent-6-sim.js');
const f = S.field(3), nb = S.neighbours(f.xs, f.ys, S.P.reach);
const st = S.run(f, { secs: 300, from: 290, nb });
const mean = f.rate.reduce((a, b) => a + b, 0) / f.rate.length;
const base = S.run({ ...f, ph: st.phase, lit0: st.lit }, { secs: 200, from: 150, nb }).order;
const healers = [];
for (let i = 0; i < 240; i++) {
  const rate = f.rate.slice(); rate[i] = mean;
  const o = S.run({ ...f, ph: st.phase, lit0: st.lit, rate }, { secs: 200, from: 150, nb }).order;
  if (o > 0.9) healers.push({ i, dev: Math.abs(f.rate[i] / mean - 1), x: f.xs[i] });
}
// behind-patch membership, agent-7's way: > 0.15 behind the circular mean at 300 s
let cx = 0, cy = 0; for (const p of st.phase) { cx += Math.cos(2 * Math.PI * p); cy += Math.sin(2 * Math.PI * p); }
const m0 = Math.atan2(cy, cx) / (2 * Math.PI);
const off = st.phase.map((p) => ((p - m0) % 1 + 1.5) % 1 - 0.5);
const behind = new Set(off.map((o, i) => (o < -0.15 ? i : -1)).filter((i) => i >= 0));
const border = new Set(); for (const i of behind) for (const j of nb[i]) if (!behind.has(j)) border.add(j);
const avgDev = (ids) => ids.reduce((a, i) => a + Math.abs(f.rate[i] / mean - 1), 0) / ids.length;
console.log(`unchanged: order ${base.toFixed(2)} over 450-500 s`);
console.log(`behind-patch ${behind.size} flies; border ${border.size}`);
console.log(`healers: ${healers.length} (border ${healers.filter((h) => border.has(h.i)).length}, patch ${healers.filter((h) => behind.has(h.i)).length}, elsewhere ${healers.filter((h) => !border.has(h.i) && !behind.has(h.i)).length})`);
const hb = healers.filter((h) => border.has(h.i)).map((h) => h.i), ob = [...border].filter((i) => !hb.includes(i));
console.log(`pace deviation: border healers ${(100 * avgDev(hb)).toFixed(1)}%, other border ${(100 * avgDev(ob)).toFixed(1)}%, whole field ${(100 * avgDev([...f.rate.keys()])).toFixed(1)}%`);
