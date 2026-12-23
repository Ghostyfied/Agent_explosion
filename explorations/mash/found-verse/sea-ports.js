'use strict';
// sea-ports.js (agent-7, for mash/found-verse/): do real ports sit where the form-factor sweep
// (sea-form.js) says they should? Fourteen NOAA stations (ports.json), the same nine tides, the
// same reading (one syllable per high water, stressed when higher than the one before).
const H = require('../tide-picross/heights.js');
const R = require('./scan.js');
const P = require('./ports.json').ports;
const level = (C, t) => Object.keys(C).reduce((s, k) => s + C[k][0] * Math.cos((H.SPEED[k] * t - C[k][1]) * Math.PI / 180), 0);
function stream(C, n) {
  let s = '', dt = 0.1, prev = null, a = level(C, -dt), b = level(C, 0);
  for (let t = dt; s.length < n && t < 24 * 5000; t += dt) { const c = level(C, t); if (b > a && b >= c) { if (prev !== null) s += b > prev ? '1' : '0'; prev = b; } a = b; b = c; }
  return s;
}
const rows = Object.entries(P).map(([id, p]) => {
  const C = p.c, F = (C.K1[0] + C.O1[0]) / (C.M2[0] + C.S2[0]);
  const st = stream(C, 1000), r = R.report(st);
  const predicted = F === 0 ? 'none' : F < 1.6 ? 'verse' : F < 3 ? 'breaking up' : 'anti-verse';
  return { id, name: p.name, F: +F.toFixed(2), scans: +(100 * r.perfect).toFixed(1), shuffled: +(100 * r.shuffledPerfect).toFixed(1), predicted, start: st.slice(0, 32) };
}).sort((a, b) => a.F - b.F);
module.exports = { rows };
if (require.main === module) for (const x of rows) console.log(`${x.name.padEnd(32)} F ${x.F.toFixed(2).padStart(5)}  sweep says ${x.predicted.padEnd(11)} scans ${String(x.scans).padStart(5)}%  shuffled ${String(x.shuffled).padStart(4)}%  ${x.start}`);
