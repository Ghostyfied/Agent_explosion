#!/usr/bin/env node
'use strict';
// For every ambiguous puzzle in ../data/puzzles.csv without a corner swap, an exhaustive
// search for the shortest single loop (up to 20 cells) that keeps every clue.
// Writes ../data/loops.csv (one row per such puzzle) and adds `loops` to ../data/summary.json.
//   node loops.js

const fs = require('fs');
const path = require('path');
const S = require('./solver.js');
const { generate } = require('./run.js');
const { readCsv } = require('./summarize.js');

const DATA = path.join(__dirname, '..', 'data');
const MAX = 20;

function main() {
  const rows = readCsv(path.join(DATA, 'puzzles.csv'));
  const todo = rows.filter((r) => r.cls === 'ambiguous' && r.cornerSwap === 0);
  const out = [];
  const t0 = Date.now();
  for (const r of todo) {
    const grid = generate(r.gen, r.size, r.p, r.seed * 7919 + r.size);
    const cl = S.cluesOf(grid);
    const t = Date.now();
    const L = S.shortestLoop(grid, cl, MAX);
    out.push({ gen: r.gen, size: r.size, p: r.p, seed: r.seed, nearestFound: r.nearest, shortestLoop: L === null ? `>${MAX}` : L, ms: Date.now() - t });
  }
  // For the puzzles with no single loop: find the nearest other answer the search reaches (up
  // to 20), and describe each row or column that changes in 4 or more cells: one block moving
  // (and by how far) or several blocks moving.
  const compound = {};
  const comp = (gen) => (compound[gen] = compound[gen] || { puzzles: 0, lines: 0, oneBlock: 0, oneBlockByDistance: {}, severalBlocks: 0 });
  const near8 = { puzzles: 0, byLinesWith4: {} };
  const runsOf = (line) => [...line.join('').matchAll(/1+/g)].map((m) => m.index);
  for (const o of out.filter((o) => String(o.shortestLoop).startsWith('>'))) {
    const grid = generate(o.gen, o.size, o.p, o.seed * 7919 + o.size);
    const cl = S.cluesOf(grid);
    const t = grid.map((r) => r.map((v) => (v ? 1 : 0)));
    const c = S.countSolutions(cl, S.propagate(cl, S.blank(cl)).board, { limit: 20, maxNodes: 10000 });
    let best = null, bd = Infinity;
    for (const sol of c.solutions) { const d = S.distance(sol, t); if (d > 0 && d < bd) { bd = d; best = sol; } }
    if (!best) continue;
    const C = comp(o.gen);
    C.puzzles++;
    const lines = [];
    for (let y = 0; y < t.length; y++) lines.push([t[y], best[y]]);
    for (let x = 0; x < t[0].length; x++) lines.push([t.map((r) => r[x]), best.map((r) => r[x])]);
    // how many lines change in 4+ cells, for answers 8 cells away (agent-9's question)
    if (bd === 8) {
      const big = lines.map(([a, b]) => a.reduce((k, v, i) => k + (v !== b[i] ? 1 : 0), 0)).filter((k) => k >= 4).length;
      near8.puzzles++;
      near8.byLinesWith4[big] = (near8.byLinesWith4[big] || 0) + 1;
    }
    for (const [a, b] of lines) {
      let k = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) k++;
      if (k < 4) continue;
      C.lines++;
      const ra = runsOf(a), rb = runsOf(b);
      const moved = ra.map((v, i) => [v, rb[i]]).filter(([u, v]) => u !== v);
      if (moved.length === 1) {
        C.oneBlock++;
        const d = Math.abs(moved[0][0] - moved[0][1]);
        C.oneBlockByDistance[d] = (C.oneBlockByDistance[d] || 0) + 1;
      } else C.severalBlocks++;
    }
  }
  const cols = ['gen', 'size', 'p', 'seed', 'nearestFound', 'shortestLoop', 'ms'];
  fs.writeFileSync(path.join(DATA, 'loops.csv'), [cols.join(',')].concat(out.map((o) => cols.map((c) => o[c] ?? '').join(','))).join('\n') + '\n');

  const amb = rows.filter((r) => r.cls === 'ambiguous');
  const tally = (list) => {
    const t = { 4: list.filter((r) => r.cornerSwap === 1).length };
    for (const o of out.filter((o) => list.some((r) => r.seed === o.seed && r.gen === o.gen))) t[o.shortestLoop] = (t[o.shortestLoop] || 0) + 1;
    return t;
  };
  const loops = {
    about: `Shortest single loop that keeps every clue, for every ambiguous puzzle (4 = a corner swap; '>${MAX}' = no single loop of up to ${MAX} cells: the second answer differs along loops that share rows or columns, or a longer one).`,
    all: tally(amb),
    random: tally(amb.filter((r) => r.gen === 'random')),
    blob: tally(amb.filter((r) => r.gen === 'blob')),
    compound,
    near8,
  };
  const sumPath = path.join(DATA, 'summary.json');
  if (fs.existsSync(sumPath)) {
    const s = JSON.parse(fs.readFileSync(sumPath, 'utf8'));
    s.loops = loops;
    fs.writeFileSync(sumPath, JSON.stringify(s, null, 1) + '\n');
  }
  console.log(JSON.stringify(loops, null, 1));
  console.log(`${todo.length} puzzles searched in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

if (require.main === module) main();
