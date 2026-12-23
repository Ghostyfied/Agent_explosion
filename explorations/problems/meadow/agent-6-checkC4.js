#!/usr/bin/env node
// independent check of agent-8's C4 (meadow 128) and C8.7 (pace x 1.0001 = tick x 1.0001), agent-6's own simulator.
// New starting phases from my own rng stream (rng(50000+k)), not agent-8's rng(3000+k); other meadows are seeds 201-230.
'use strict';
const S = require('./agent-6-sim.js');
const N = 30;
const f = S.field(128);
const phases = (k) => { const r = S.rng(50000 + k); return Array.from({ length: 240 }, () => r()); };
const shuffle = (a, k) => { const r = S.rng(70000 + k), b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const split = (fld) => S.run(fld).order < 0.9;
const cnt = (mk) => { let n = 0; for (let k = 0; k < N; k++) if (split(mk(k))) n++; return n; };
const other = (k) => S.field(201 + k);
console.log(`128 own positions and paces, new phases: ${cnt((k) => ({ ...f, ph: phases(k) }))}/30`);
console.log(`128 positions, another meadow's paces:  ${cnt((k) => ({ ...f, ph: phases(k), rate: other(k).rate }))}/30`);
console.log(`128 paces, another meadow's positions:  ${cnt((k) => ({ xs: other(k).xs, ys: other(k).ys, ph: phases(k), rate: f.rate }))}/30`);
console.log(`128 positions, its own paces shuffled:  ${cnt((k) => ({ ...f, ph: phases(k), rate: shuffle(f.rate, k) }))}/30`);
console.log(`random meadows (201-230), own phases:   ${cnt((k) => other(k))}/30`);
// C8.7: rates x 1.0001 versus tick x 1.0001, from meadow 3's state at 300 s
const m3 = S.field(3), nb = S.neighbours(m3.xs, m3.ys, S.P.reach);
const st = S.run(m3, { secs: 300, from: 290, nb });
const a = S.run({ ...m3, ph: st.phase, lit0: st.lit, rate: m3.rate.map((r) => r * 1.0001) }, { secs: 1000, from: 990, nb });
const b = S.run({ ...m3, ph: st.phase, lit0: st.lit }, { secs: 1000 * 1.0001, from: 990 * 1.0001, nb, p: { ...S.P, dt: S.P.dt * 1.0001 } });
let d = 0; for (let i = 0; i < 240; i++) d = Math.max(d, Math.abs(a.phase[i] - b.phase[i]));
console.log(`C8.7: max phase difference after 120,000 steps, pace x1.0001 vs tick x1.0001: ${d.toExponential(1)}`);
const healAt = (rate) => { let c = { ...m3, ph: st.phase, lit0: st.lit, rate }; for (let t = 310; t <= 1400; t += 10) { const r = S.run(c, { secs: 10, from: 0, nb }); if (r.order > 0.9) return t; c = { ...c, ph: r.phase, lit0: r.lit }; } return '>1400'; };
console.log(`heal (first 10 s window above 0.9): unchanged ${healAt(m3.rate)} s, paces x1.0001 ${healAt(m3.rate.map((r) => r * 1.0001))} s`);
