// How far does a 30-year Islamic leap cycle let the calendar drift from the mean moon?
// After y years a cycle has added L(y) leap days; an even share would be 11y/30. The drift window is
// max - min of L(y) - 11y/30 over the cycle (a constant offset is free). Run: node gifts/agent-4/drift.js
'use strict';
const E = require('./euclid.js');
const fromYears = (ys, n) => Array.from({ length: n }, (_, i) => (ys.includes(i + 1) ? 'x' : '.')).join('');
function windowOf(p, k) { const n = p.length; let L = 0, mx = -Infinity, mn = Infinity; for (let y = 0; y <= n; y++) { if (y > 0 && p[y - 1] === 'x') L++; const e = L - (k * y) / n; mx = Math.max(mx, e); mn = Math.min(mn, e); } return mx - mn; }
const SCHEMES = {
  'Kushyar ibn Labban, Ulugh Beg': [2, 5, 7, 10, 13, 15, 18, 21, 24, 26, 29],
  'al-Khwarizmi, Alfonsine Tables': [2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29],
  'al-Jamairi of Seville': [2, 5, 8, 10, 13, 16, 18, 21, 24, 26, 29],
  'Fatimid, Ibn al-Ajdabi': [2, 5, 8, 10, 13, 16, 19, 21, 24, 27, 29],
  'al-Biruni, Habash al-Hasib': [2, 5, 8, 11, 13, 16, 19, 21, 24, 27, 30],
};
for (const [name, ys] of Object.entries(SCHEMES)) console.log(`${name.padEnd(32)} drift window ${(30 * windowOf(fromYears(ys, 30), 11)).toFixed(0)}/30 day`);
let total = 0, under = 0; const rows = [];
(function choose(start, acc) {
  if (acc.length === 11) { total++; const p = fromYears(acc, 30); if (windowOf(p, 11) < 1 - 1e-9) { under++; rows.push(p); } return; }
  for (let i = start; i <= 30 - (11 - acc.length) + 1; i++) { acc.push(i); choose(i + 1, acc); acc.pop(); }
})(1, []);
const e = E.euclid(11, 30), allTurns = rows.every((p) => { for (let r = 0; r < 30; r++) if (E.rotate(e, r) === p) return true; return false; });
console.log(`all ${total} ways to place 11 leap years in 30: ${under} keep the drift window under one day; all of them turns of Euclid's E(11,30): ${allTurns}`);
