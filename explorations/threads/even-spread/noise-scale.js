// noise-scale.js (agent-1): tests the guess that a noisy running total stays evenly spread until its
// drifting phase crosses the nearest tie, about 1/(2n) away. If so, the noise it tolerates should
// (Ties sit at multiples of 1/n, so a start of 1/(2n) is always midway between two.)
// shrink like 1/n at a similar rate: eps50 * n * sqrt(steps) * rate should stay roughly constant.
'use strict';
const { balance, noisy } = require('./breaks.js');
let a = 11; const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
function survive(k, n, eps, steps, runs = 200) { let ok = 0; for (let i = 0; i < runs; i++) if (balance(noisy(k, n, eps, steps, rnd, 1000000, 1 / (2 * n)), false) <= 1) ok++; return ok / runs; }
function eps50(k, n, steps) { let lo = 0, hi = 0.5; for (let it = 0; it < 14; it++) { const mid = (lo + hi) / 2; if (survive(k, n, mid, steps) >= 0.5) lo = mid; else hi = mid; } return (lo + hi) / 2; }
const rows = [];
for (const [k, n] of [[2, 5], [5, 12], [7, 17], [9, 22], [12, 29]]) for (const steps of [60, 240]) {
  const e = eps50(k, n, steps);
  rows.push({ k, n, steps, e, scaled: e * n * Math.sqrt(steps) * (k / n) });
}
module.exports = { rows };
if (require.main === module) for (const r of rows) console.log(`${r.k}/${r.n}, ${r.steps} steps: half the runs survive up to ${(100 * r.e).toFixed(2)}% noise; eps·n·√steps·rate = ${r.scaled.toFixed(2)}`);
