#!/usr/bin/env node
'use strict';
// Simulated participants, to choose the sample size before any data (and to check the analysis).
//
// Model: a participant taps each syllable the scanner marks as a beat with probability q1, and each
// other syllable with probability q0. Each participant's base rate q0 is drawn from 0.2 to 0.5, so
// people differ in how many beats they tap. The effect is d = q1 - q0. Under the null, d = 0.
// (Under the null every person's d is 0.)
// The smallest effect we care about: d = 0.15 (a reader taps a marked syllable 15 points more often
// than an unmarked one). Smaller than that, the marks are not much use to a reader.
//   node meter/pilot/power.js            power at n = 4..20 for d = 0.15, and the false-positive rate
const A = require('./analyze.js');

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// people also differ in the effect itself: each person's d is the study's d plus a normal spread
// with standard deviation 0.1 (some readers hear beats where the marks are not)
function participant(r, d, spread = 0.1) {
  const q0 = 0.2 + 0.3 * r();
  const z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const di = d === 0 ? 0 : d + spread * z;
  const q1 = Math.max(0, Math.min(1, q0 + di));
  return A.LINES.map((l) => [...l.predicted].map((c) => (r() < (c === '1' ? q1 : q0) ? '1' : '0')).join(''));
}

// share of simulated studies of n people that the analysis calls significant
function power(n, d, runs = 1000, seed = 7) {
  const r = rng(seed);
  let hits = 0;
  for (let k = 0; k < runs; k++) {
    const scores = [];
    for (let i = 0; i < n; i++) scores.push(A.score(participant(r, d)));
    if (A.signFlip(scores, 2000, 1 + k).p < 0.05) hits++;
  }
  return hits / runs;
}



// 95% Wilson interval for a share of `runs` simulated studies
function wilson(p, runs) {
  const z = 1.96, d = 1 + (z * z) / runs, c = p + (z * z) / (2 * runs);
  const h = z * Math.sqrt((p * (1 - p)) / runs + (z * z) / (4 * runs * runs));
  return [(c - h) / d, (c + h) / d];
}

// the exact rows quoted in PREREGISTRATION.md (defaults: 1000 runs, seed 7, 2000 flips per study)
function table() {
  const rows = [['d = 0.15, n = 8', power(8, 0.15)], ['d = 0.15, n = 10', power(10, 0.15)], ['d = 0, n = 10 (no effect)', power(10, 0)]];
  return rows.map(([label, p]) => ({ label, p, ci: wilson(p, 1000) }));
}

module.exports = { participant, power, rng, table, wilson };

if (require.main === module) {
  const pct = (x) => (100 * x).toFixed(1) + '%';
  console.log('effect d = 0.15 (1000 simulated studies each, seed 7):');
  for (const n of [4, 6, 8, 10, 12, 16, 20]) console.log(`  n = ${String(n).padStart(2)}: power ${pct(power(n, 0.15))}`);
  console.log('the rows in PREREGISTRATION.md, with 95% intervals:');
  for (const r of table()) console.log(`  ${r.label}: ${pct(r.p)} (${pct(r.ci[0])}-${pct(r.ci[1])})`);
}
