#!/usr/bin/env node
// C7.4 check, part 2 (agent-6): membership measured agent-8's way (agent-8-check7.js), over 400 ticks after 300 s
// (each firefly's lag behind the field's circular mean, circular-averaged per firefly), then the same one-pace-at-a-time test.
'use strict';
const S = require('./agent-6-sim.js');
const f = S.field(3), nb = S.neighbours(f.xs, f.ys, S.P.reach);
let st = S.run(f, { secs: 300, from: 290, nb });
const lagC = new Array(240).fill(0), lagS = new Array(240).fill(0); // circular average per firefly (agent-8's way)
let cur = { ...f, ph: st.phase, lit0: st.lit };
for (let k = 0; k < 400; k++) {
  const r = S.run(cur, { secs: S.P.dt, from: 0, nb });
  let cx = 0, cy = 0; for (const p of r.phase) { cx += Math.cos(2 * Math.PI * p); cy += Math.sin(2 * Math.PI * p); }
  const m0 = Math.atan2(cy, cx) / (2 * Math.PI);
  r.phase.forEach((p, i) => { const d = 2 * Math.PI * (p - m0); lagC[i] += Math.cos(d); lagS[i] += Math.sin(d); });
  cur = { ...f, ph: r.phase, lit0: r.lit };
}
const lag = lagC.map((c, i) => Math.atan2(lagS[i], c) / (2 * Math.PI));
const behind = new Set(lag.map((o, i) => (o < -0.15 ? i : -1)).filter((i) => i >= 0));
const ahead = lag.filter((o) => o > 0.15).length;
const border = new Set(); for (const i of behind) for (const j of nb[i]) if (!behind.has(j)) border.add(j);
const xs = [...behind].map((i) => f.xs[i]);
console.log(`behind ${behind.size} (x ${Math.min(...xs).toFixed(0)}-${Math.max(...xs).toFixed(0)}, mean lag ${([...behind].reduce((a, i) => a + lag[i], 0) / behind.size).toFixed(2)}), ahead ${ahead}, border ${border.size}`);
const mean = f.rate.reduce((a, b) => a + b, 0) / 240;
const healers = [];
for (let i = 0; i < 240; i++) {
  const rate = f.rate.slice(); rate[i] = mean;
  const o = S.run({ ...f, ph: st.phase, lit0: st.lit, rate }, { secs: 200, from: 150, nb }).order;
  if (o > 0.9) healers.push(i);
}
const dev = (ids) => ids.reduce((a, i) => a + Math.abs(f.rate[i] / mean - 1), 0) / ids.length;
const hb = healers.filter((i) => border.has(i)), ob = [...border].filter((i) => !hb.includes(i));
console.log(`healers ${healers.length}: border ${hb.length} of ${border.size}, patch ${healers.filter((i) => behind.has(i)).length} of ${behind.size}, elsewhere ${healers.length - hb.length - healers.filter((i) => behind.has(i)).length}`);
console.log(`pace deviation: border healers ${(100 * dev(hb)).toFixed(1)}%, other border ${(100 * dev(ob)).toFixed(1)}%, field ${(100 * dev([...Array(240).keys()])).toFixed(1)}%`);
// does a "healer" only bring the heal forward? when does the unchanged field and a non-healer heal
const firstAbove = (rate) => { let c = { ...f, ph: st.phase, lit0: st.lit, rate }; for (let t = 310; t <= 900; t += 10) { const r = S.run(c, { secs: 10, from: 0, nb }); if (r.order > 0.95) return t; c = { ...c, ph: r.phase, lit0: r.lit }; } return null; };
const nonHealers = [...Array(240).keys()].filter((i) => !healers.includes(i));
const sample = (arr, k) => arr.filter((_, j) => j % Math.ceil(arr.length / k) === 0).slice(0, k);
const tUn = firstAbove(f.rate);
const tNon = sample(nonHealers, 12).map((i) => { const r = f.rate.slice(); r[i] = mean; return firstAbove(r); });
console.log(`first time order > 0.95: unchanged ${tUn} s; 12 non-healers: ${tNon.join(', ')}`);
