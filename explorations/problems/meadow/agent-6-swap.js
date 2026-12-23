#!/usr/bin/env node
// (A) which of meadow 3's ingredients carries the split? agent-6.
'use strict';
const S = require('./agent-6-sim.js');
const N = Number(process.argv[2] || 30);
const split = (r) => r.order < 0.9;
const three = S.field(3);
const others = []; for (let s = 101; s < 101 + N; s++) others.push(S.field(s));
const count = (make) => { let k = 0; for (let i = 0; i < N; i++) if (split(S.run(make(i)))) k++; return k; };
const res = {
  'fresh fields (other seeds, nothing from 3)': count((i) => others[i]),
  "3's positions, others' paces and phases": count((i) => ({ xs: three.xs, ys: three.ys, ph: others[i].ph, rate: others[i].rate })),
  "3's paces, others' positions and phases": count((i) => ({ xs: others[i].xs, ys: others[i].ys, ph: others[i].ph, rate: three.rate })),
  "3's positions and paces, others' phases": count((i) => ({ xs: three.xs, ys: three.ys, ph: others[i].ph, rate: three.rate })),
  "3's starting phases, others' positions and paces": count((i) => ({ xs: others[i].xs, ys: others[i].ys, ph: three.ph, rate: others[i].rate })),
};
for (const [k, v] of Object.entries(res)) console.log(`${String(v).padStart(3)} of ${N} split  ${k}`);
