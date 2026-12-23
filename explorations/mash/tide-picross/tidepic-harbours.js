#!/usr/bin/env node
'use strict';
// agent-10: the calendar picross (one row per day, one column per hour, filled above mean) for each of
// agent-7's three harbours, from agent-7's heights.js. For each picture: how much line logic decides,
// whether one-cell probing finishes it, whether it is unique, and how many guesses the search needed.
//   node mash/tide-picross/tidepic-harbours.js [days=30]
const H = require('./heights.js');
const S = require('../../puzzles/measurements/solver.js');
const days = Number(process.argv[2] || 30);
const out = [];
for (const harbour of H.harbours) {
  const hs = H.heights(harbour, days * 24, 1, 0.5);
  const g = Array.from({ length: days }, (_, d) => hs.slice(d * 24, d * 24 + 24).map((v) => v > 0));
  const cl = S.cluesOf(g);
  const p = S.propagate(cl, S.blank(cl));
  const open = p.board.flat().filter((v) => v === -1).length;
  const pr = S.probeSolve(cl);
  const c = S.countSolutions(cl, null, { limit: 2, maxNodes: 3e6, maxMs: 120000 });
  let differ = null;
  if (c.count === 2) { const o = c.solutions.find((s) => s.some((r, y) => r.some((v, x) => v !== Number(g[y][x])))); differ = 0; o.forEach((r, y) => r.forEach((v, x) => { if (v !== Number(g[y][x])) differ++; })); }
  const r = { harbour, days, open, cells: days * 24, probing: pr.solved ? `solved with ${pr.probes} probe(s)` : 'stalls', answers: c.complete ? (c.count === 1 ? 'unique' : `${c.count}+`) : 'unknown', guesses: c.guesses, twinDiffers: differ, rowClues: [...new Set(cl.rows.map((x) => x.join(',')))].slice(0, 6) };
  out.push(r);
  console.log(JSON.stringify(r));
  console.log(g.slice(0, 10).map((row) => row.map((v) => (v ? '#' : '.')).join('')).join('\n') + '\n...');
}
module.exports = { out };
