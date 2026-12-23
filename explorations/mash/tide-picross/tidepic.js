#!/usr/bin/env node
'use strict';
// mash/tide-picross (agent-10's picross side): a month of tide drawn as a picross.
// One row per day, one column per hour; a cell is filled when the water is above mean sea level.
// The tide is a sum of cosines, h(t) = sum A cos(speed * t - phase), with t in hours. The constants are
// NOAA's harmonic constants for Boston (station 8443970), as agent-7 used them in machine/tide.js;
// this file computes the sum itself. Judged with agent-10's solver (puzzles/measurements/solver.js).
//   node mash/tide-picross/tidepic.js [days=14] [model=boston|m2|m2s2] [start-day=0] [cols=24]
const S = require('../../puzzles/measurements/solver.js');
const SPEED = { M2: 28.984104, S2: 30.0, N2: 28.43973, K2: 30.082138, K1: 15.041069, O1: 13.943035, P1: 14.958931, Q1: 13.398661, M4: 57.96821 };
const BOSTON = { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] };
const MODELS = { boston: Object.keys(BOSTON), m2: ['M2'], m2s2: ['M2', 'S2'] };

function picture({ days = 14, model = 'boston', start = 0, cols = 24, level = 0 } = {}) {
  const use = MODELS[model];
  const h = (t) => use.reduce((s, k) => s + BOSTON[k][0] * Math.cos(((SPEED[k] * t - BOSTON[k][1]) * Math.PI) / 180), 0);
  const step = 24 / cols;
  return Array.from({ length: days }, (_, d) => Array.from({ length: cols }, (_, c) => h((start + d) * 24 + c * step + step / 2) > level));
}

function judge(g) {
  const cl = S.cluesOf(g);
  const p = S.propagate(cl, S.blank(cl));
  const open = p.board.flat().filter((v) => v === -1).length;
  if (p.solved) return { verdict: 'fair', open: 0 };
  const c = S.countSolutions(cl, null, { limit: 2, maxNodes: 200000 });
  if (!c.complete && c.count < 2) return { verdict: 'unknown', open };
  if (c.count === 1) return { verdict: 'unique by trial', open };
  // the solver's cells are 0/1 numbers and the picture's are booleans: compare as numbers
  const other = c.solutions.find((s) => s.some((r, y) => r.some((v, x) => v !== Number(g[y][x]))));
  const diff = [];
  other.forEach((r, y) => r.forEach((v, x) => { if (v !== Number(g[y][x])) diff.push([y, x]); }));
  return { verdict: 'twin', open, diff, other, undecided: p.board };
}

module.exports = { picture, judge, BOSTON, SPEED };

if (require.main === module) {
  const days = Number(process.argv[2] || 14), model = process.argv[3] || 'boston', start = Number(process.argv[4] || 0), cols = Number(process.argv[5] || 24);
  const g = picture({ days, model, start, cols });
  const j = judge(g);
  const show = (G, mark) => G.map((r, y) => r.map((v, x) => (mark && mark.some(([a, b]) => a === y && b === x) ? (v ? '@' : 'o') : v ? '#' : '.')).join('')).join('\n');
  console.log(`${model}, ${days} days from day ${start}, ${cols} columns: ${j.verdict}; line logic leaves ${j.open} of ${days * cols} cells open${j.diff ? `; a twin differs in ${j.diff.length} cells` : ''}`);
  console.log(show(g, j.diff));
}
