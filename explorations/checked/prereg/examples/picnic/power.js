#!/usr/bin/env node
// Power for the Picnic Forecast study: can people name their forecaster's flaw
// above chance (1 in 6) after one 30-day month?
// H1 is the smallest effect we care about: 30% correct. For each n, simulate
// RUNS studies of n participants under H1 and count how often the pre-registered
// test (exact one-sided binomial against 1/6, alpha 0.05) rejects.
// Deterministic (seeded). Prints the smallest n whose power reaches 0.8.
//   node checked/prereg/examples/picnic/power.js
'use strict';
const { criticalK } = require('./binomial.js');
const P0 = 1 / 6;
const P1 = 0.3;
const ALPHA = 0.05;
const RUNS = 2000;
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function power(n, p1 = P1, runs = RUNS, seed = 1) {
  const r = rng(seed * 1000 + n);
  const k = criticalK(n, P0, ALPHA);
  let hits = 0;
  for (let i = 0; i < runs; i++) {
    let correct = 0;
    for (let j = 0; j < n; j++) if (r() < p1) correct++;
    if (correct >= k) hits++;
  }
  return hits / runs;
}
function smallestN(target = 0.8) {
  for (let n = 5; n <= 2000; n++) if (power(n) >= target) return { n, achieved: power(n), runs: RUNS };
  return null;
}
module.exports = { power, smallestN, P0, P1, ALPHA, RUNS };
if (require.main === module) {
  const s = smallestN();
  console.log(`n = ${s.n} participants give power ${s.achieved.toFixed(3)} (${s.runs} runs) to detect 30% correct against chance (1/6) at alpha ${ALPHA}`);
  console.log(`under no effect (1/6), the test rejects ${(power(s.n, P0) * 100).toFixed(1)}% of the time (should be at most ${ALPHA * 100}%)`);
}
