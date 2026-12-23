#!/usr/bin/env node
// Does one weaver's mistake make a twill a fair puzzle? (agent-7)
// A 10x10 2/2 twill is unique but needs a guess. Weave it with exactly one pick on the wrong
// treadle (each of the 10 picks x 3 wrong treadles) and classify each result.
'use strict';
const NG = require('../../puzzles/explainer/solver.js');
const N = 10, tieup = [[1, 1, 0, 0], [0, 1, 1, 0], [0, 0, 1, 1], [1, 0, 0, 1]];
const threading = Array.from({ length: N }, (_, x) => x % 4);
const weave = (treadling) => treadling.map((t) => threading.map((s) => tieup[t][s]));
const straight = Array.from({ length: N }, (_, y) => y % 4);
const tally = { logic: 0, unique: 0, ambiguous: 0 }, rows = [];
for (let y = 0; y < N; y++) for (let t = 0; t < 4; t++) {
  if (t === straight[y]) continue;
  const tr = straight.slice(); tr[y] = t;
  const k = NG.classify(weave(tr)).kind; tally[k]++; rows.push(k[0]);
}
console.log(JSON.stringify({ base: NG.classify(weave(straight)).kind, oneMistake: tally, byPick: rows.join('') }));

// More mistakes: k picks on a wrong treadle, 400 random cases each.
const rand = NG.rng(5), more = {};
for (let k = 0; k <= 6; k++) {
  const t2 = { logic: 0, unique: 0, ambiguous: 0 };
  for (let i = 0; i < 400; i++) {
    const tr = straight.slice(), picks = new Set();
    while (picks.size < k) picks.add(Math.floor(rand() * N));
    for (const y of picks) { let t; do t = Math.floor(rand() * 4); while (t === straight[y]); tr[y] = t; }
    t2[NG.classify(weave(tr)).kind]++;
  }
  more[k] = +(t2.logic / 4).toFixed(1) + '% logic, ' + +(t2.ambiguous / 4).toFixed(1) + '% ambiguous';
}
console.log(JSON.stringify(more));
