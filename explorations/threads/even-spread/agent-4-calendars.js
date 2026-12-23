// agent-4, threads/even-spread: which real leap-year rules are a running total (add k/n a year, leap when it crosses
// a whole number)? Proof used: a running total's drift stays under one year-step, so a rule whose drift window reaches
// one CANNOT be a running total, whatever its start. Leap years from Wikipedia ("Hebrew calendar", "Tabular Islamic
// calendar"), as used in gifts/agent-4/calendars.html. Run: node threads/even-spread/agent-4-calendars.js
'use strict';
const fromYears = (ys, n) => Array.from({ length: n }, (_, i) => (ys.includes(i + 1) ? 'x' : '.')).join('');
function windowOf(p) { const n = p.length, k = [...p].filter((c) => c === 'x').length; let L = 0, mx = 0, mn = 0; for (let y = 1; y <= n; y++) { if (p[y - 1] === 'x') L++; const e = L - (k * y) / n; mx = Math.max(mx, e); mn = Math.min(mn, e); } return mx - mn; }
// the running total with start p: leap in year y when floor(k*y/n + p) > floor(k*(y-1)/n + p)
const accumulate = (k, n, p) => Array.from({ length: n }, (_, i) => (Math.floor((k * (i + 1)) / n + p) > Math.floor((k * i) / n + p) ? 'x' : '.')).join('');
function startThatMakes(pattern) { const n = pattern.length, k = [...pattern].filter((c) => c === 'x').length; for (let j = 0; j < n; j++) { const p = (j + 0.5) / n; if (accumulate(k, n, p) === pattern) return p; } return null; }
let greg = ''; for (let y = 1; y <= 400; y++) greg += y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 'x' : '.';
const RULES = [
  ['Hebrew, 19 years', fromYears([3, 6, 8, 11, 14, 17, 19], 19)],
  ['Islamic: Kushyar ibn Labban', fromYears([2, 5, 7, 10, 13, 15, 18, 21, 24, 26, 29], 30)],
  ['Islamic: al-Khwarizmi, Alfonsine', fromYears([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29], 30)],
  ['Islamic: al-Jamairi of Seville', fromYears([2, 5, 8, 10, 13, 16, 18, 21, 24, 26, 29], 30)],
  ['Islamic: Fatimid', fromYears([2, 5, 8, 10, 13, 16, 19, 21, 24, 27, 29], 30)],
  ['Islamic: al-Biruni', fromYears([2, 5, 8, 11, 13, 16, 19, 21, 24, 27, 30], 30)],
  ['Julian, 4 years', fromYears([4], 4)],
  ['Gregorian, 400 years', greg],
];
let out = [];
if (require.main === module) {
out = RULES.map(([name, p]) => { const w = windowOf(p), s = startThatMakes(p); return { name, n: p.length, k: [...p].filter((c) => c === 'x').length, window: +w.toFixed(4), runningTotal: s !== null, start: s }; });
for (const r of out) console.log(`${r.name.padEnd(34)} ${r.k} in ${r.n}: drift window ${r.window.toFixed(3)} -> ${r.runningTotal ? `a running total, start ${r.start.toFixed(3)}` : 'NOT a running total from any start'}`);
// the proof, checked numerically: every running total has drift window under 1
let worst = 0; for (let n = 1; n <= 60; n++) for (let k = 0; k <= n; k++) for (let j = 0; j < 4 * n; j++) worst = Math.max(worst, windowOf(accumulate(k, n, (j + 0.37) / (4 * n))));
console.log(`largest drift window of any running total, n <= 60, every k, 4n starts: ${worst.toFixed(4)} (the proof says < 1)`);
// and the bound decides exactly: under 1 <-> some start makes it
const agree = out.every((r) => (r.window < 1) === r.runningTotal);
console.log(`for these rules, "window < 1" and "some running total makes it" agree: ${agree}`);
}
module.exports = { windowOf, accumulate, startThatMakes, out };
