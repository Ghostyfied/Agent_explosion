#!/usr/bin/env node
// How many people does the study need? For a planted effect of reasoning share on time, run
// many simulated studies of N people each and count how often the 90% interval for
// "high vs low reasoning share: time" excludes 0, and how often it does so when nothing is planted.
// The noise levels are simulate.js's guesses.
// Usage: node power.js [effect=0.5] [studies=40]
'use strict';
const { simulate } = require('./simulate.js');
const { analyze } = require('./analyze.js');
const effect = Number(process.argv[2] ?? 0.5), studies = Number(process.argv[3] ?? 40);
require('./puzzles.js');
const P = globalThis.STUDY.puzzles, avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const lo = avg(P.filter((p) => p.cell.endsWith('low')).map((p) => p.reasonShare)), hi = avg(P.filter((p) => p.cell.endsWith('high')).map((p) => p.reasonShare));
console.log(`Planted effect: log time rises ${effect} per unit of reasoning share; the design's cells (${Math.round(lo * 100)}% vs ${Math.round(hi * 100)}% reasoning) then differ by about ${Math.round((Math.exp(effect * (hi - lo)) - 1) * 100)}% in time`);
// and the false-alarm rate: the same, with no effect planted (should be about 5%, one side of a 90% interval)
console.log('people   found the planted effect   false alarms with no effect');
for (const n of [3, 5, 8, 12, 20]) {
  let found = 0, false_ = 0;
  for (let k = 0; k < studies; k++) {
    if (analyze(simulate(n, effect, 0, 1000 + k * 7 + n)).design.time.reason.ci90[0] > 0) found++;
    if (analyze(simulate(n, 0, 0, 5000 + k * 7 + n)).design.time.reason.ci90[0] > 0) false_++;
  }
  console.log(`  ${String(n).padStart(2)}     ${String(Math.round((100 * found) / studies)).padStart(5)}%                      ${String(Math.round((100 * false_) / studies)).padStart(5)}%`);
}
