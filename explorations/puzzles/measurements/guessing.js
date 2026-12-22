#!/usr/bin/env node
'use strict';
// The rare class, looked at closely: puzzles with exactly one answer that line logic cannot
// reach. The main run finds few of them, so here many more 10x10 random pictures are made at
// 40-50% ink, to see how often one-cell probing is not enough and how many probes it takes.
// Writes ../data/guessing.json.
//   node guessing.js [count per density]

const fs = require('fs');
const path = require('path');
const S = require('./solver.js');
const { generate } = require('./run.js');

const N = Number(process.argv[2]) || 6000;
const SIZE = 10;
const DENSITIES = [0.4, 0.45, 0.5];

function main() {
  const t0 = Date.now();
  const result = { size: SIZE, perDensity: N, densities: DENSITIES, groups: [] };
  for (const p of DENSITIES) {
    const g = { p, puzzles: 0, fair: 0, ambiguous: 0, unique: 0, probe: 0, deep: 0, unknown: 0, probesNeeded: {}, deepExamples: [] };
    for (let i = 0; i < N; i++) {
      const seed = 500000 + Math.round(p * 100) * 100000 + i;
      const grid = generate('random', SIZE, p, seed);
      if (!grid.flat().some(Boolean)) continue;
      g.puzzles++;
      const cl = S.cluesOf(grid);
      const line = S.propagate(cl, S.blank(cl));
      if (line.solved) { g.fair++; continue; }
      if (S.findCornerSwap(grid, cl)) { g.ambiguous++; continue; }
      const c = S.countSolutions(cl, line.board, { limit: 2, maxNodes: 40000 });
      if (c.count >= 2) { g.ambiguous++; continue; }
      if (!c.complete) { g.unknown++; continue; }
      g.unique++;
      const pr = S.probeSolve(cl, line.board);
      if (pr.solved) { g.probe++; g.probesNeeded[pr.probes] = (g.probesNeeded[pr.probes] || 0) + 1; }
      else {
        g.deep++;
        if (g.deepExamples.length < 3) g.deepExamples.push({ seed, rows: cl.rows, cols: cl.cols, solution: grid.map((r) => r.map((v) => (v ? 1 : 0)).join('')), probesBeforeStall: pr.probes, guessesToSolve: c.guesses });
      }
    }
    result.groups.push(g);
    process.stderr.write(`p=${p}: ${g.unique} unique-but-unfair (${g.deep} deep) of ${g.puzzles}\n`);
  }
  const all = result.groups.reduce((a, g) => ({ unique: a.unique + g.unique, deep: a.deep + g.deep, puzzles: a.puzzles + g.puzzles }), { unique: 0, deep: 0, puzzles: 0 });
  result.total = all;
  result.seconds = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'guessing.json'), JSON.stringify(result, null, 1) + '\n');
  console.log(`${all.puzzles} puzzles: ${all.unique} with one answer that line logic can't reach, of which ${all.deep} need more than one-cell probing (${result.seconds} s)`);
}

if (require.main === module) main();
