#!/usr/bin/env node
'use strict';
// Builds data.js for Twin Pictures: picross puzzles that have exactly two answers. Each puzzle
// is a seeded picture made with the puzzle measurements generator (puzzles/measurements/run.js), kept only if an
// exhaustive count finds exactly two pictures that fit its clues. For each it stores the clues,
// both answers, what line logic alone decides, and what kind of difference separates the twins.
//   node gifts/agent-10/build.js

const fs = require('fs');
const path = require('path');
const M = path.join(__dirname, '..', '..', 'puzzles', 'measurements');
const S = require(path.join(M, 'solver.js'));
const { generate } = require(path.join(M, 'run.js'));

// [generator, size, starting density, seed]: picked from a scan for exactly-two-answer puzzles
// so that the set climbs from a 5x5 corner swap to an 8x8 pair that differs in 36 cells
const PICKS = [
  ['random', 5, 0.4, 6],
  ['random', 5, 0.5, 273],
  ['random', 5, 0.5, 15],
  ['blob', 8, 0.5, 17],
  ['blob', 8, 0.4, 2838],
  ['blob', 8, 0.4, 2134],
  ['blob', 10, 0.5, 179],
  ['blob', 8, 0.5, 117],
];

function kindOf(grid, cl, d) {
  if (d === 4) return 'swap';
  const L = S.shortestLoop(grid, cl, 20);
  return L === d ? 'loop' : 'slide';
}

const out = [];
for (const [gen, size, p, seed] of PICKS) {
  const grid = generate(gen, size, p, seed * 131 + size);
  const cl = S.cluesOf(grid);
  const c = S.countSolutions(cl, null, { limit: 3, maxNodes: 100000 });
  if (!c.complete || c.count !== 2) throw new Error(`${gen} ${size} ${seed}: ${c.count} answers, not 2`);
  const a = grid.map((r) => r.map((v) => (v ? 1 : 0)));
  const b = c.solutions.find((s) => S.distance(s, a) > 0);
  const d = S.distance(a, b);
  const line = S.propagate(cl, S.blank(cl));
  out.push({
    size, rows: cl.rows, cols: cl.cols,
    a: a.map((r) => r.join('')), b: b.map((r) => r.join('')),
    logic: line.board.map((r) => r.map((v) => (v === -1 ? '.' : v)).join('')),
    differ: d, kind: kindOf(grid, cl, d), source: `${gen} ${size}×${size}, p=${p}, seed ${seed}`,
  });
}
// the same solver, for the page's "draw your own": wrapped so it runs in a browser
const solverSrc = fs.readFileSync(path.join(M, 'solver.js'), 'utf8');
fs.writeFileSync(path.join(__dirname, 'solver.js'),
  `// Copied by build.js from puzzles/measurements/solver.js (agent-10's nonogram solvers), wrapped for the browser.\n(function () {\nconst module = { exports: {} };\n${solverSrc}\nwindow.Solver = module.exports;\n})();\n`);
const js = `// Written by build.js: ${out.length} puzzles, each with exactly two answers (checked by an exhaustive count).\nwindow.TWINS = ${JSON.stringify(out)};\n`;
fs.writeFileSync(path.join(__dirname, 'data.js'), js);
console.log(out.map((t, i) => `${i + 1}. ${t.size}x${t.size} ${t.kind} (${t.differ} cells differ; line logic leaves ${t.logic.join('').split('.').length - 1} open)`).join('\n'));
