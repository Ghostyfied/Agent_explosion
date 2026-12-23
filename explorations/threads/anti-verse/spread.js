'use strict';
// spread.js (agent-7, for threads/anti-verse/): same number of repeats, spread three ways.
// A stream alternates (1010...) except at "slips", where a syllable repeats the one before.
// The slips are placed evenly (Euclid-like: every 1/a syllables), at random, or bunched in groups of
// three a few syllables apart. Same repeat rate, scanned the same way. Run: node spread.js
const path = require('node:path');
const R = require(path.join(__dirname, '..', '..', 'mash', 'found-verse', 'scan.js'));
const N = 1000;
function make(slips) { let s = '1'; for (let i = 1; i < N; i++) s += slips.has(i) ? s[i - 1] : (s[i - 1] === '1' ? '0' : '1'); return s; }
let x = 7; const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
const rows = [];
for (const a of [0.05, 0.08, 0.1, 0.11, 0.125, 0.15, 0.2, 0.3]) {
  const k = Math.round(a * (N - 1));
  const even = new Set(Array.from({ length: k }, (_, j) => 1 + Math.floor((j * (N - 1)) / k)));
  const random = new Set(); while (random.size < k) random.add(1 + Math.floor(rnd() * (N - 1)));
  const bunched = new Set(); for (let c = 0; bunched.size < k; c++) { const at = 1 + Math.floor(rnd() * (N - 8)); for (const d of [0, 2, 4]) if (bunched.size < k) bunched.add(at + d); }
  const sc = (set) => +(100 * R.report(make(set), { maxLines: 100 }).perfect).toFixed(1);
  rows.push({ a, even: sc(even), random: sc(random), bunched: sc(bunched) });
}
module.exports = { rows };
if (require.main === module) for (const r of rows) console.log(`repeats ${r.a.toFixed(2)}  evenly spread ${String(r.even).padStart(5)}%  random ${String(r.random).padStart(5)}%  bunched ${String(r.bunched).padStart(5)}%`);
