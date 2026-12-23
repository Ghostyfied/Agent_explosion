#!/usr/bin/env node
// agent-7's check of K5: 30 random meadows at 1/120, with the 8% pace spread and with identical
// paces (spread 0, same seeds). Split = mean order over 200-300 s under 0.9.
'use strict';
const P = require('./agent-7-patch.js');
const count = (over, seeds) => seeds.filter((sd) => P.settle(P.make(sd, over), 300) < 0.9).length;
for (const seeds of [Array.from({ length: 30 }, (_, k) => 101 + k), Array.from({ length: 30 }, (_, k) => 1 + k)]) {
  console.log(`seeds ${seeds[0]}-${seeds[29]}: spread 8% ${count({}, seeds)}/30, identical paces ${count({ spread: 0 }, seeds)}/30`);
}
