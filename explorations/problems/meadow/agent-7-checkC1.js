#!/usr/bin/env node
// agent-7's independent check of C1: at how many of 31 ticks (1/60 to 1/240 s, denominators in steps
// of 6) does each meadow, with its own start, split? My harness (agent-7-patch.js): split = mean
// order over 200-300 s, sampled every tick, under 0.9.
'use strict';
const P = require('./agent-7-patch.js');
const ticks = Array.from({ length: 31 }, (_, k) => 60 + 6 * k);
const count = (seed) => ticks.filter((d) => { const m = P.make(seed); let o = 0, n = 0; for (let t = 0; t < 300 * d; t++) { m.step(1 / d); if (t >= 200 * d) { o += P.order(m); n++; } } return o / n < 0.9; }).length;
const res = {}; for (const sd of [3, ...Array.from({ length: 30 }, (_, k) => 101 + k)]) res[sd] = count(sd);
const others = Object.entries(res).filter(([k]) => k !== '3').map(([, v]) => v).sort((a, b) => a - b);
console.log(JSON.stringify({ meadow3: res[3], seeds101to130sorted: others.join(' '), atLeastAsOftenAs3: others.filter((v) => v >= res[3]).length, seed128: res[128] }));
