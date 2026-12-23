#!/usr/bin/env node
'use strict';
// Picks small, human-sized example puzzles of each kind from seeded random pictures and writes
// ../data/examples.json: clues, the picture, and for ambiguous ones a second answer and the
// cells where the two differ. The first match in seed order is taken, so the choice is
// reproducible and not hand-tuned.
//   node examples.js

const fs = require('fs');
const path = require('path');
const S = require('./solver.js');
const { generate } = require('./run.js');

const WANT = [
  { kind: 'fair-quick', note: 'line logic alone solves it in at most 3 passes', size: 8, test: (m) => m.cls === 'fair' && m.passes <= 3 },
  { kind: 'fair-long', note: 'line logic alone solves it, but only after many passes back and forth', size: 10, test: (m) => m.cls === 'fair' && m.passes >= 7 },
  { kind: 'probe', note: 'one answer; line logic stalls, and trying one cell until it contradicts finishes it', size: 10, test: (m) => m.cls === 'probe' },
  { kind: 'deep', note: 'one answer, but line logic and one-cell probing both stall: it needs real search', size: 10, test: (m) => m.cls === 'deep' },
  { kind: 'ambiguous-swap', note: 'two answers that differ in the four corners of a rectangle (a corner swap)', size: 8, test: (m) => m.cls === 'ambiguous' && m.cornerSwap === 1 },
  { kind: 'ambiguous-6', note: 'two answers, but no corner swap: the nearest other answer differs in 6 cells (a 6-cycle)', size: 10, test: (m) => m.cls === 'ambiguous' && m.cornerSwap === 0 && m.nearest === 6 },
  { kind: 'ambiguous-long', note: 'two answers, no corner swap, and the nearest other answer found differs in 8 or more cells', size: 10, test: (m) => m.cls === 'ambiguous' && m.cornerSwap === 0 && m.nearest >= 8 },
];

function classify(grid) {
  const cl = S.cluesOf(grid);
  const line = S.propagate(cl, S.blank(cl));
  if (line.solved) return { cls: 'fair', passes: line.passes, cl };
  const swap = S.findCornerSwap(grid, cl);
  const c = S.countSolutions(cl, line.board, { limit: 20, maxNodes: 20000 });
  const target = grid.map((r) => r.map((v) => (v ? 1 : 0)));
  if (swap || c.count >= 2) {
    let other = null, nearest = Infinity;
    if (swap) {
      const [y1, x1, y2, x2] = swap;
      other = target.map((r) => r.slice());
      [other[y1][x1], other[y1][x2], other[y2][x1], other[y2][x2]] = [target[y1][x2], target[y1][x1], target[y2][x2], target[y2][x1]];
      nearest = 4;
    } else {
      for (const s of c.solutions) { const d = S.distance(s, target); if (d > 0 && d < nearest) { nearest = d; other = s; } }
    }
    return { cls: 'ambiguous', cornerSwap: swap ? 1 : 0, nearest, other, cl, line };
  }
  if (c.count === 1 && c.complete) {
    const pr = S.probeSolve(cl, line.board);
    return { cls: pr.solved ? 'probe' : 'deep', probes: pr.probes, cl, line };
  }
  return { cls: 'unknown', cl };
}

function main() {
  const out = [];
  for (const w of WANT) {
    let found = null;
    for (let seed = 1; seed < 20000 && !found; seed++) {
      for (const gen of ['blob', 'random']) {
        const p = [0.4, 0.5, 0.6][seed % 3];
        const grid = generate(gen, w.size, p, seed * 31 + w.size);
        if (!grid.flat().some(Boolean)) continue;
        const m = classify(grid);
        if (!w.test(m)) continue;
        const e = { kind: w.kind, note: w.note, gen, size: w.size, p, seed, rows: m.cl.rows, cols: m.cl.cols, solution: grid.map((r) => r.map((v) => (v ? 1 : 0)).join('')) };
        if (m.passes) e.passes = m.passes;
        if (m.line) e.lineLogic = m.line.board.map((r) => r.map((v) => (v === -1 ? '?' : v)).join(''));
        if (m.probes !== undefined) e.probes = m.probes;
        if (m.other) {
          e.other = m.other.map((r) => r.join(''));
          e.differ = [];
          m.other.forEach((r, y) => r.forEach((v, x) => { if (v !== (grid[y][x] ? 1 : 0)) e.differ.push([y, x]); }));
        }
        found = e;
        break;
      }
    }
    if (!found && w.kind === 'deep') {
      // so rare that the scan above may miss it: take the first one guessing.js found
      try {
        const G = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'guessing.json'), 'utf8'));
        const d = G.groups.flatMap((g) => g.deepExamples.map((x) => ({ ...x, p: g.p })))[0];
        if (d) {
          const grid = generate('random', G.size, d.p, d.seed);
          const m = classify(grid);
          if (m.cls === 'deep') found = { kind: w.kind, note: w.note + ' (taken from guessing.js, which found it among 300,000 pictures)', gen: 'random', size: G.size, p: d.p, seed: d.seed, seedIsRaw: true, rows: m.cl.rows, cols: m.cl.cols, solution: grid.map((r) => r.map((v) => (v ? 1 : 0)).join('')), lineLogic: m.line.board.map((r) => r.map((v) => (v === -1 ? '?' : v)).join('')), probes: m.probes };
        }
      } catch (e) { /* no guessing.json yet */ }
    }
    if (found) out.push(found);
    console.log(`${w.kind}: ${found ? `${found.gen} seed ${found.seed}` : 'none found in the seeds tried'}`);
  }
  const file = path.join(__dirname, '..', 'data', 'examples.json');
  fs.writeFileSync(file, JSON.stringify({ about: 'Example puzzles of each kind, the first found in seed order. Regenerate one with generate(gen, size, p, seed * 31 + size) from run.js (this file's own formula, not the seed * 7919 + size of puzzles.csv), or with the raw seed when seedIsRaw is true. Cells: 1 filled, 0 empty; lineLogic: what line logic alone decides (? = undecided); differ: [row, column] cells where the second answer differs.', examples: out }, null, 1) + '\n');
}

if (require.main === module) main();
module.exports = { classify };
