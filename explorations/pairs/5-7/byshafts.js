#!/usr/bin/env node
// Among ALL 5x5 pictures, does fairness depend on how many shafts the picture needs? (agent-7)
// Samples pictures uniformly within each class of 'distinct columns' (= fewest shafts) and
// classifies each with the explainer's tested solver. Classes 1 and 2 are taken in full.
'use strict';
const NG = require('../../puzzles/explainer/solver.js');
const N = 5, rand = NG.rng(11);
const toGrid = (m) => Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => (m >>> (y * N + x)) & 1));
const distinctCols = (m) => { const s = new Set(); for (let x = 0; x < N; x++) { let c = 0; for (let y = 0; y < N; y++) c |= ((m >>> (y * N + x)) & 1) << y; s.add(c); } return s.size; };
const want = 1500, byK = Array.from({ length: 6 }, () => []);
// classes 1-2 in full, by scanning; classes 3-5 by rejection sampling
for (let m = 0; m < 1 << 25; m++) { const k = distinctCols(m); if (k <= 2) byK[k].push(m); }
while (byK[3].length < want || byK[4].length < want || byK[5].length < want) {
  const m = Math.floor(rand() * (1 << 25)), k = distinctCols(m);
  if (k >= 3 && byK[k].length < want) byK[k].push(m);
}
const out = {};
for (let k = 1; k <= 5; k++) {
  const t = { logic: 0, unique: 0, ambiguous: 0 };
  for (const m of byK[k]) t[NG.classify(toGrid(m)).kind]++;
  const n = byK[k].length;
  out[k] = { n, fairByLogic: +(t.logic / n * 100).toFixed(1), ambiguous: +(t.ambiguous / n * 100).toFixed(1) };
}
console.log(JSON.stringify(out));
