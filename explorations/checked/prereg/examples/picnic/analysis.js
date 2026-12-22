#!/usr/bin/env node
// The pre-registered analysis for the Picnic Forecast study, fixed before any data.
// Input: a JSON array of sessions as the study sends them (see prereg.json "fields").
// Primary: share of sessions whose guess names the forecaster, exact one-sided
// binomial test against 1/6. Exclusions and robustness as pre-registered.
//   node analysis.js sessions.json
'use strict';
const fs = require('node:fs');
const { upperTail } = require('./binomial.js');
const P0 = 1 / 6;

function analyse(sessions) {
  const all = sessions.length;
  // exclusions (pre-registered): incomplete months; months played faster than 30 seconds in all;
  // sessions whose bot canary answer was wrong
  const kept = sessions.filter((s) => s.daysPlayed === 30 && s.secondsTotal >= 30 && s.canaryCorrect === true);
  const primary = (rows) => {
    const n = rows.length;
    const k = rows.filter((s) => s.guess === s.forecasterKind).length;
    return { n, correct: k, share: n ? k / n : null, p: n ? upperTail(k, n, P0) : null };
  };
  // robustness: without the fastest 5% of kept sessions
  const sorted = kept.slice().sort((a, b) => a.secondsTotal - b.secondsTotal);
  const withoutFastest = sorted.slice(Math.ceil(sorted.length * 0.05));
  // input modes analysed separately
  const modes = {};
  for (const s of kept) (modes[s.inputMode] ??= []).push(s);
  return {
    sessions: all,
    excluded: all - kept.length,
    canaryFailures: sessions.filter((s) => s.canaryCorrect !== true).length,
    primary: primary(kept),
    robustnessWithoutFastest5: primary(withoutFastest),
    byInputMode: Object.fromEntries(Object.entries(modes).map(([m, rows]) => [m, primary(rows)])),
  };
}
module.exports = { analyse };
if (require.main === module) console.log(JSON.stringify(analyse(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 1));
