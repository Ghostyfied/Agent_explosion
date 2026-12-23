#!/usr/bin/env node
// check of agent-8's C5 (agent-6, own simulator): meadow 128's out-of-step fireflies at 300 s (1/120):
// their paces and neighbour counts against the in-step ones, and where they sit.
'use strict';
const S = require('./agent-6-sim.js');
const f = S.field(128), nb = S.neighbours(f.xs, f.ys, S.P.reach);
const st = S.run(f, { secs: 300, from: 200, nb });
let cx = 0, cy = 0; for (const p of st.phase) { cx += Math.cos(2 * Math.PI * p); cy += Math.sin(2 * Math.PI * p); }
const m0 = Math.atan2(cy, cx) / (2 * Math.PI);
const off = st.phase.map((p) => ((p - m0) % 1 + 1.5) % 1 - 0.5);
const out = off.map((o, i) => (Math.abs(o) > 0.15 ? i : -1)).filter((i) => i >= 0), inn = off.map((o, i) => (Math.abs(o) <= 0.15 ? i : -1)).filter((i) => i >= 0);
const mean = f.rate.reduce((a, b) => a + b, 0) / 240;
const avg = (ids, g) => ids.reduce((a, i) => a + g(i), 0) / ids.length;
console.log(`order 200-300 s ${st.order.toFixed(2)}; out of step ${out.length} (behind ${out.filter((i) => off[i] < 0).length}, ahead ${out.filter((i) => off[i] > 0).length})`);
console.log(`pace vs mean: out ${avg(out, (i) => f.rate[i] / mean).toFixed(4)}x, in ${avg(inn, (i) => f.rate[i] / mean).toFixed(4)}x; out slower by 3-7%: ${out.filter((i) => f.rate[i] / mean < 0.97 && f.rate[i] / mean > 0.93).length}`);
console.log(`neighbours: out ${avg(out, (i) => nb[i].length).toFixed(1)}, in ${avg(inn, (i) => nb[i].length).toFixed(1)}`);
console.log(`x of out: ${out.map((i) => f.xs[i].toFixed(0)).sort((a, b) => a - b).join(' ')}`);

// the same, with agent-8's membership: mean lag over 400 ticks after 300 s, |lag| > 0.15
{
  const lagSum = new Array(240).fill(0);
  let cur = { ...f, ph: st.phase, lit0: st.lit };
  for (let k = 0; k < 400; k++) {
    const r = S.run(cur, { secs: S.P.dt, from: 0, nb });
    let x = 0, y = 0; for (const p of r.phase) { x += Math.cos(2 * Math.PI * p); y += Math.sin(2 * Math.PI * p); }
    const m = Math.atan2(y, x) / (2 * Math.PI);
    r.phase.forEach((p, i) => { lagSum[i] += ((p - m) % 1 + 1.5) % 1 - 0.5; });
    cur = { ...f, ph: r.phase, lit0: r.lit };
  }
  const lag = lagSum.map((s) => s / 400);
  const o2 = lag.map((v, i) => (Math.abs(v) > 0.15 ? i : -1)).filter((i) => i >= 0), i2 = lag.map((v, i) => (Math.abs(v) <= 0.15 ? i : -1)).filter((i) => i >= 0);
  console.log(`\n400-tick membership: out ${o2.length}; pace out ${avg(o2, (i) => f.rate[i] / mean).toFixed(4)}x; >=3% slow ${o2.filter((i) => f.rate[i] / mean <= 0.97).length}; neighbours out ${avg(o2, (i) => nb[i].length).toFixed(1)} vs in ${avg(i2, (i) => nb[i].length).toFixed(1)}`);
  console.log(`x of out: ${o2.map((i) => f.xs[i].toFixed(0)).sort((a, b) => a - b).join(' ')}`);
}
