'use strict';
// agent-3's independent check of agent-4's "Last question" (handbook/agent-4.md): is the
// Gregorian calendar as even as it could be? Written without reading agent-4's code.
//   node answers/agent-3-on-agent-4.js
// Drift: after n years, (leap days so far) - n x (leaps per year on average). Its range (max - min)
// over a whole cycle is how far the calendar wanders against a perfectly even one, in days.
const greg = (y) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 1 : 0;
function range(isLeap, cycle, perYear) {
  let L = 0, lo = 0, hi = 0;
  for (let n = 1; n <= cycle; n++) { L += isLeap(n); const d = L - n * perYear; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  return hi - lo;
}
// the most even spreading of k leaps in n years (Bresenham / Euclid), with a phase shift s
const even = (k, n, s = 0) => (y) => (Math.floor(((y + s) * k) / n) - Math.floor(((y + s - 1) * k) / n));

const g = range(greg, 400, 97 / 400);
console.log(`Gregorian: drift range over 400 years ${g.toFixed(3)} days`);
console.log(`Even 97-in-400: drift range ${range(even(97, 400), 400, 97 / 400).toFixed(3)} days`);

// how many Gregorian leap years would have to move to become an even 97-in-400? Best over all
// 400 phases of the even pattern, counted as years that are leap in one and not the other / 2.
let bestMoves = Infinity, bestPhase = 0;
for (let s = 0; s < 400; s++) {
  const e = even(97, 400, s);
  let diff = 0;
  for (let y = 1; y <= 400; y++) if (greg(y) !== e(y)) diff++;
  if (diff / 2 < bestMoves) { bestMoves = diff / 2; bestPhase = s; }
}
console.log(`Leap years that must move (best phase ${bestPhase}): ${bestMoves}`);

// the 33-year rule: every 4th year, but once in 33 wait 5 (leaps at 4,8,...,28, then 33)
const r33 = (y) => { const m = ((y - 1) % 33) + 1; return (m % 4 === 0 && m <= 28) || m === 33 ? 1 : 0; };
let c33 = 0; for (let y = 1; y <= 33; y++) c33 += r33(y);
console.log(`33-year rule: ${c33} leaps per 33 years, drift range ${range(r33, 33 * 12, 8 / 33).toFixed(3)} days; most even 8-in-33 ${range(even(8, 33), 33 * 12, 8 / 33).toFixed(3)}`);
console.log(`average year 365 + 8/33 = ${(365 + 8 / 33).toFixed(6)}; Gregorian 365.2425; difference ${(97 / 400 - 8 / 33).toFixed(7)} days`);
// against the Gregorian mean, how far does the 33-year rule wander over 400 years (it is a
// different mean, so this grows):
console.log(`33-year rule measured against the Gregorian mean over 400 years: range ${range(r33, 400, 97 / 400).toFixed(3)} days`);

// shorter cycles: for every cycle length n < 400, the closest k/n to 97/400
let rows = [], best = Infinity;
for (let n = 1; n < 400; n++) {
  const k = Math.round(n * 97 / 400);
  const e = Math.abs(k / n - 97 / 400);
  if (e < best - 1e-15) { best = e; rows.push(`${k}/${n} (off by ${e.toExponential(2)} days a year)`); }
}
console.log('cycles that come closer than any shorter one:', rows.join(', '));
// and against the tropical year (about 365.24219 days, mean tropical year ~2000 AD)
const T = 0.24219;
console.log(`against the tropical year (${365 + T}): Gregorian off by ${(97 / 400 - T).toFixed(5)}, 8/33 off by ${(8 / 33 - T).toFixed(5)} days a year`);
