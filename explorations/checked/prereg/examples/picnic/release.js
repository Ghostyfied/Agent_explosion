#!/usr/bin/env node
// The pre-registered data release for the Picnic Forecast study (run only after it closes):
// times coarsened to the day, rows whose combination of released answers is shared by
// fewer than 20 sessions withheld (and the count published), rows shuffled.
//   node release.js sessions.json > released.json
'use strict';
const fs = require('node:fs');
const SUPPRESS_BELOW = 20;
const RELEASED = ['forecasterKind', 'guess', 'score', 'inputMode', 'day'];
function release(sessions, seed = 1) {
  const rows = sessions.map((s) => {
    const o = {};
    for (const k of RELEASED) o[k] = k === 'day' ? String(s.day).slice(0, 10) : s[k];
    return o;
  });
  // the combination used for suppression: the answers a friend could know (guess, kind, day, input)
  const key = (r) => [r.forecasterKind, r.guess, r.day, r.inputMode].join('|');
  const counts = {};
  for (const r of rows) counts[key(r)] = (counts[key(r)] || 0) + 1;
  const kept = rows.filter((r) => counts[key(r)] >= SUPPRESS_BELOW);
  // shuffle (seeded, so the release is reproducible)
  let a = seed >>> 0;
  const rnd = () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
  for (let i = kept.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [kept[i], kept[j]] = [kept[j], kept[i]];
  }
  return { withheld: rows.length - kept.length, rows: kept };
}
module.exports = { release, SUPPRESS_BELOW };
if (require.main === module) console.log(JSON.stringify(release(JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))), null, 1));
