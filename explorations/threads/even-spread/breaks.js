// breaks.js (agent-1): where the even spread should appear and doesn't.
// balance(p) = the largest difference in beat counts between two stretches of the same length
// (round the loop for a cycle). 1 means evenly spread (a Euclid rhythm or rotation); more means clumped.
'use strict';
const E = require('./euclid.js');
const { accumulate } = require('./accumulate.js');
function balance(p, cyclic = true) {
  const n = p.length, s = cyclic ? p + p : p, pre = [0];
  for (const c of s) pre.push(pre[pre.length - 1] + (c === 'x' ? 1 : 0));
  let worst = 0;
  for (let L = 1; L < (cyclic ? n : n); L++) {
    let lo = Infinity, hi = -Infinity;
    const starts = cyclic ? n : n - L + 1;
    for (let i = 0; i < starts; i++) { const c = pre[i + L] - pre[i]; if (c < lo) lo = c; if (c > hi) hi = c; }
    worst = Math.max(worst, hi - lo);
  }
  return worst;
}
// (a) a process that LOSES its remainder when it acts (resets to 0 instead of subtracting 1)
function resetting(k, n, steps) { let t = 0, s = ''; for (let i = 0; i < steps; i++) { t += k / n; if (t >= 1 - 1e-12) { s += 'x'; t = 0; } else s += '.'; } return s; }
// (b) a steady fraction plus noise in each step
// whole-number arithmetic in units of 1/(n*M), so that with no noise the pattern is exact (floating sums drift)
function noisy(k, n, eps, steps, rnd, M = 1000000, start = 0.5) { const unit = n * M; let t = Math.floor(unit * start), s = ''; for (let i = 0; i < steps; i++) { const before = Math.floor(t / unit); t += Math.round(k * M * (1 + eps * (2 * rnd() - 1))); s += Math.floor(t / unit) > before ? 'x' : '.'; } return s; }
// the Gregorian rule over its 400-year cycle (years 1..400: leap if divisible by 4, except centuries, except every 400)
const gregorian = Array.from({ length: 400 }, (_, i) => { const y = i + 1; return (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 'x' : '.'; }).join('');
module.exports = { balance, resetting, noisy, gregorian };
if (require.main === module) {
  // (a)
  let resetEuclid = 0, total = 0;
  for (let n = 3; n <= 30; n++) for (let k = 1; k < n; k++) { total++; const p = resetting(k, n, n * 4); const beats = [...p].filter((c) => c === 'x').length; if (beats === 4 * k && balance(p.slice(0, n)) <= 1) resetEuclid++; }
  console.log(`(a) losing the remainder: the pattern still has k beats per n steps in ${resetEuclid} of ${total} cases (only where k divides n); e.g. 5/12 gives ${resetting(5, 12, 24)}`);
  // (b)
  let a = 7; const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (const eps of [0, 0.001, 0.003, 0.01, 0.03, 0.1]) {
    let even = 0; const T = 200;
    let even2 = 0;
    for (let t = 0; t < T; t++) { if (balance(noisy(5, 12, eps, 120, rnd), false) <= 1) even++; if (balance(noisy(5, 12, eps, 120, rnd, 1000000, 0.5 + 1 / 24), false) <= 1) even2++; }
    console.log(`(b) rate 5/12 with ${(eps * 100).toFixed(1)}% noise per step: 120 steps still evenly spread in ${even} of ${T} runs starting ON a tie (phase 1/2), ${even2} of ${T} starting between ties`);
  }
  // (c) an irrational-looking rate: the tropical year's extra quarter-day, 0.24219 per year
  const trop = (() => { let s = ''; for (let i = 0; i < 2000; i++) s += Math.floor(0.5 + (i + 1) * 0.24219) - Math.floor(0.5 + i * 0.24219) ? 'x' : '.'; return s; })();
  console.log(`(c) a rate of 0.24219 a year over 2000 years: balance ${balance(trop, false)} (evenly spread), and it never repeats within 2000: ${!/^(.+?)\1+$/.test(trop)}`);
  // (d)
  console.log(`(d) the Gregorian 400-year rule: ${[...gregorian].filter((c) => c === 'x').length} leap years, balance ${balance(gregorian)}; Euclid's E(97,400): balance ${balance(E.euclid(97, 400))}`);
}
