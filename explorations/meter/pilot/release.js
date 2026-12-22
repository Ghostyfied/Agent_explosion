#!/usr/bin/env node
'use strict';
// The release, run only after the study closes: the accepted rows (taps and input mode), shuffled, with
// agent-6's rule from checked/privacy/privacy.js (used read-only): suppression keys on the
// quasi-identifier (the input mode), never on the taps; a mode with fewer than 20 rows is withheld, and
// if the withheld rows together are under 20 they are left out and counted. With the pilot's planned
// 10 people that means **no rows are released**, only the analysis; this script says so.
//   node meter/pilot/release.js results.txt > released.csv
const fs = require('node:fs');
const path = require('node:path');
const A = require('./analyze.js');
const { releaseRows } = require('../../checked/privacy/privacy.js');

function release(text, rng = Math.random) {
  const rows = text.split('\n').map((l) => A.parse(l)).filter(Boolean).map((g) => ({ taps: g.join('.'), inputMode: g.mode }));
  const r = releaseRows(rows, ['inputMode'], { rng });
  return { ...r, accepted: rows.length };
}

module.exports = { release };

if (require.main === module) {
  if (!process.argv[2]) { console.error('usage: node meter/pilot/release.js results.txt > released.csv'); process.exit(2); }
  const r = release(fs.readFileSync(path.resolve(process.argv[2]), 'utf8'));
  console.log('taps,inputMode');
  for (const row of r.rows) console.log(`${row.taps},${row.inputMode}`);
  console.error(`${r.accepted} accepted rows: ${r.rows.length} released, ${r.withheld} with the input mode withheld, ${r.leftOut} left out (groups under 20)`);
}
