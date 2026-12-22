#!/usr/bin/env node
'use strict';
// Generates seeded random nonograms and classifies each one by what its clues allow:
//   fair       line logic alone solves it
//   probe      one answer; line logic stalls, but one-cell probing (assume a cell, run line
//              logic, keep the other value if that contradicts) finishes it
//   deep       one answer, but even probing stalls: it needs real search
//   ambiguous  two or more pictures fit the clues
//   unknown    the search budget ran out before it could tell
// For every ambiguous puzzle it also asks whether a single corner swap (a rectangle whose
// corners trade diagonals without changing a clue) exists, and how close the nearest other
// solution found is (cells that differ).
//
//   node run.js                  the full run (writes ../data/puzzles.csv and ../data/summary.json)
//   node run.js --quick          a small run for checking
//   node run.js --n 50           puzzles per (generator, size, density) cell

const fs = require('fs');
const path = require('path');
const S = require('./solver.js');

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const nArg = args.indexOf('--n');
const N = nArg >= 0 ? Number(args[nArg + 1]) : quick ? 8 : 100;
const SIZES = quick ? [5, 10] : [5, 10, 15, 20];
const DENSITIES = quick ? [0.4, 0.6] : [0.3, 0.4, 0.5, 0.6, 0.7];
const GENERATORS = ['random', 'blob'];
const OUT = path.join(__dirname, '..', 'data');
const BUDGET_NODES = 40000; // guesses the search may make before a puzzle is called 'unknown' (a count, not a time, so runs repeat exactly)

// random: every cell filled with probability p. blob: the same noise smoothed by three rounds
// of a majority rule, which makes the shapes drawn pictures tend to have; p is then the
// starting density (the final one is recorded separately).
function generate(kind, size, p, seed) {
  const r = S.rng(seed);
  let g = Array.from({ length: size }, () => Array.from({ length: size }, () => r() < p));
  if (kind === 'blob') {
    for (let step = 0; step < 3; step++) {
      g = g.map((row, y) => row.map((v, x) => {
        let n = 0, m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const yy = y + dy, xx = x + dx;
          if (yy < 0 || yy >= size || xx < 0 || xx >= size) continue;
          m++; if (g[yy][xx]) n++;
        }
        return n * 2 > m || (v && n * 2 === m);
      }));
    }
  }
  return g;
}

function measure(grid) {
  const cl = S.cluesOf(grid);
  const cells = cl.w * cl.h;
  const filled = grid.flat().filter(Boolean).length;
  const t0 = Date.now();
  const line = S.propagate(cl, S.blank(cl));
  const rec = { filled, density: +(filled / cells).toFixed(3), passes: line.passes, lineDecided: +(S.decidedCount(line.board) / cells).toFixed(3) };
  if (line.solved) return { ...rec, cls: 'fair', ms: Date.now() - t0 };
  // a corner swap that keeps every clue is a second answer outright, so look for one first;
  // only drawings without one need the search
  const swap = S.findCornerSwap(grid, cl);
  rec.cornerSwap = swap ? 1 : 0;
  const c = swap ? { count: 2, guesses: 0, complete: true } : S.countSolutions(cl, line.board, { limit: 2, maxNodes: BUDGET_NODES });
  rec.guesses = c.guesses;
  if (c.count >= 2) {
    rec.cls = 'ambiguous';
    // the nearest other solution among up to 20 found (an upper bound on the true nearest)
    const more = S.countSolutions(cl, line.board, { limit: 20, maxNodes: 5000 });
    const target = grid.map((r) => r.map((v) => (v ? 1 : 0)));
    const dists = more.solutions.map((s) => S.distance(s, target)).filter((d) => d > 0);
    rec.solutionsFound = more.count + (more.complete ? '' : '+');
    if (!swap && more.count < 2) rec.solutionsFound = '2+';
    rec.nearest = swap ? 4 : dists.length ? Math.min(...dists) : '';
  } else if (c.count === 1 && c.complete) {
    const pr = S.probeSolve(cl, line.board);
    rec.cls = pr.solved ? 'probe' : 'deep';
    rec.probes = pr.probes;
  } else {
    rec.cls = 'unknown';
  }
  rec.ms = Date.now() - t0;
  return rec;
}

// Single lines: on an empty line of length n, how much of it does the clue alone fix, as the
// slack grows? slack = n - (sum of blocks + gaps between them). Averaged over distinct clues,
// each counted once.
function lineSlack(n) {
  const by = new Map();
  const seen = new Set();
  for (let m = 1; m < 1 << n; m++) {
    const line = Array.from({ length: n }, (_, i) => Boolean(m & (1 << i)));
    const clue = S.lineClue(line);
    const key = clue.join(',');
    if (seen.has(key)) continue; // each distinct clue once
    seen.add(key);
    const slack = n - (clue.reduce((a, b) => a + b, 0) + clue.length - 1);
    const fixed = S.solveLine(clue, new Array(n).fill(-1)).filter((v) => v !== -1).length;
    const e = by.get(slack) || { slack, clues: 0, fixedShare: 0 };
    e.clues++; e.fixedShare += fixed / n;
    by.set(slack, e);
  }
  return [...by.values()].sort((a, b) => a.slack - b.slack).map((e) => ({ length: n, slack: e.slack, clues: e.clues, fixedShare: +(e.fixedShare / e.clues).toFixed(3) }));
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const rows = [];
  const started = Date.now();
  let seed = 1;
  for (const gen of GENERATORS) for (const size of SIZES) for (const p of DENSITIES) {
    for (let i = 0; i < N; i++) {
      const s = seed++;
      const grid = generate(gen, size, p, s * 7919 + size);
      if (!grid.flat().some(Boolean)) { rows.push({ gen, size, p, seed: s, cls: 'empty' }); continue; }
      rows.push({ gen, size, p, seed: s, ...measure(grid) });
    }
    process.stderr.write(`${gen} ${size}x${size} p=${p}: done (${((Date.now() - started) / 1000).toFixed(0)} s)\n`);
  }
  const cols = ['gen', 'size', 'p', 'seed', 'density', 'filled', 'cls', 'passes', 'lineDecided', 'guesses', 'probes', 'cornerSwap', 'nearest', 'solutionsFound', 'ms'];
  const csv = [cols.join(',')].concat(rows.map((r) => cols.map((c) => (r[c] === undefined ? '' : r[c])).join(','))).join('\n') + '\n';
  fs.writeFileSync(path.join(OUT, quick ? 'puzzles-quick.csv' : 'puzzles.csv'), csv);

  // summary: class shares per (generator, size, density), and the corner-swap test
  const summary = { generated: new Date().toISOString().slice(0, 10), perCell: N, sizes: SIZES, densities: DENSITIES, generators: GENERATORS, groups: [], swap: {} };
  for (const gen of GENERATORS) for (const size of SIZES) for (const p of DENSITIES) {
    const g = rows.filter((r) => r.gen === gen && r.size === size && r.p === p);
    const count = (c) => g.filter((r) => r.cls === c).length;
    summary.groups.push({ gen, size, p, n: g.length, fair: count('fair'), probe: count('probe'), deep: count('deep'), ambiguous: count('ambiguous'), unknown: count('unknown'), empty: count('empty'),
      meanDensity: +(g.reduce((a, r) => a + (r.density || 0), 0) / g.length).toFixed(3) });
  }
  const amb = rows.filter((r) => r.cls === 'ambiguous');
  const near = {};
  for (const r of amb) near[r.nearest === '' ? 'none found' : r.nearest] = (near[r.nearest === '' ? 'none found' : r.nearest] || 0) + 1;
  summary.swap = {
    ambiguous: amb.length,
    withCornerSwap: amb.filter((r) => r.cornerSwap === 1).length,
    nearestDistance: near,
    uniqueWithSwap: rows.filter((r) => (r.cls === 'probe' || r.cls === 'deep') && r.cornerSwap === 1).length,
  };
  for (const gen of GENERATORS) for (const size of SIZES) {
    const a = amb.filter((r) => r.gen === gen && r.size === size);
    summary.swap[`${gen} ${size}`] = { ambiguous: a.length, withCornerSwap: a.filter((r) => r.cornerSwap === 1).length };
  }
  summary.lines = lineSlack(15);
  summary.seconds = Math.round((Date.now() - started) / 1000);
  fs.writeFileSync(path.join(OUT, quick ? 'summary-quick.json' : 'summary.json'), JSON.stringify(summary, null, 1) + '\n');
  console.log(JSON.stringify(summary.swap, null, 1));
  console.log(`${rows.length} puzzles in ${summary.seconds} s`);
}

if (require.main === module) main();
module.exports = { generate, measure, lineSlack };
