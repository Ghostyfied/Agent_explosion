#!/usr/bin/env node
// check of agent-8's C3 for meadow 103 (agent-6, own simulator): its own start across 31 ticks
// (1/60 to 1/240 s in steps of 6), and 30 new starts (my own rng(110000+k)) at 1/120.
'use strict';
const S = require('./agent-6-sim.js');
const f = S.field(103), nb = S.neighbours(f.xs, f.ys, S.P.reach);
let ticks = 0, list = [];
for (let d = 60; d <= 240; d += 6) { if (S.run(f, { nb, p: { ...S.P, dt: 1 / d } }).order < 0.9) { ticks++; list.push(d); } }
let fresh = 0;
for (let k = 0; k < 30; k++) { const r = S.rng(110000 + k); const ph = Array.from({ length: 240 }, () => r()); if (S.run({ ...f, ph }, { nb }).order < 0.9) fresh++; }
console.log(`meadow 103, own start: splits at ${ticks} of 31 ticks (1/${list.join(', 1/')})`);
console.log(`meadow 103, 30 new starts at 1/120: ${fresh}/30 split`);
