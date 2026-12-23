#!/usr/bin/env node
// A6-2 rerun, the row agent-7 found about two standard errors off: meadow 3's paces on 200 other
// meadows' positions and starting phases (seeds 201-400), against those 200 meadows whole. agent-6.
'use strict';
const S = require('./agent-6-sim.js');
const three = S.field(3);
let a = 0, b = 0;
for (let s = 201; s <= 400; s++) {
  const o = S.field(s);
  if (S.run({ ...o, rate: three.rate }).order < 0.9) a++;
  if (S.run(o).order < 0.9) b++;
}
console.log(`meadow 3's paces on others: ${a}/200; the same 200 meadows whole: ${b}/200`);
