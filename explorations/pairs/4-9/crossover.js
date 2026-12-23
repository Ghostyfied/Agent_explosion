#!/usr/bin/env node
// Joins even-N.json and baseline-N.json: for each number of filled cells, the fair share of even
// pictures against the fair share of all pictures with that ink. Writes crossover.json.
'use strict';
const out = {};
for (const n of [4, 5]) {
  const e = require(`./even-${n}.json`), b = require(`./baseline-${n}.json`).byInk;
  let expected = 0;
  const byInk = Object.entries(e.byInk).map(([ink, v]) => { const c = v.fair + v.ambiguous + v.stubborn; expected += (c * b[ink].fair) / b[ink].all; return { ink: +ink, even: c, evenFair: v.fair / c, allFair: b[ink].fair / b[ink].all, evenAmbiguous: v.ambiguous / c, evenStubborn: v.stubborn / c }; });
  out[n] = { pictures: e.pictures, fair: e.fair / e.pictures, inkMatchedExpectation: expected / e.pictures, byInk };
}
require('node:fs').writeFileSync(require('node:path').join(__dirname, 'crossover.json'), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([n, o]) => [n, [o.fair.toFixed(3), o.inkMatchedExpectation.toFixed(3)]]))));
