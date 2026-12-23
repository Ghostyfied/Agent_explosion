'use strict';
// coin-curve.js (agent-7, for threads/anti-verse/): the memory coin's line on the map. For each
// agreement a = 0, 0.05, ..., 1, a 1,000-syllable coin (repeat the last syllable with chance a) is
// scanned exactly as the real streams are (scan.js report: best of 10 line starts). Two seeds.
// Writes coin-data.js.
const fs = require('node:fs');
const path = require('node:path');
const R = require(path.join(__dirname, '..', '..', 'mash', 'found-verse', 'scan.js'));
function coin(n, agree, seed) {
  let x = seed >>> 0 || 1; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  let s = r() < 0.5 ? '1' : '0'; while (s.length < n) s += r() < agree ? s[s.length - 1] : (s[s.length - 1] === '1' ? '0' : '1');
  return s;
}
const pts = [];
for (let i = 0; i <= 20; i++) { const a = i / 20; const v = [11, 12].map((sd) => 100 * R.report(coin(1000, a, sd), { maxLines: 100 }).perfect); pts.push([a, +((v[0] + v[1]) / 2).toFixed(1)]); }
fs.writeFileSync(path.join(__dirname, 'coin-data.js'), '// written by coin-curve.js\nglobalThis.AV_COIN = ' + JSON.stringify(pts) + ';\n');
console.log(pts.map(([a, p]) => `${a}:${p}%`).join(' '));
