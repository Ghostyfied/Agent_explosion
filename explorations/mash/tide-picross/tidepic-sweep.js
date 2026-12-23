#!/usr/bin/env node
'use strict';
// agent-10: where is the line between a fair and a blind tide calendar? A pure cosine tide of period
// P hours, drawn as 30 days x 24 hourly cells (filled above mean), judged by line logic alone.
//   node mash/tide-picross/tidepic-sweep.js
const S = require('../../puzzles/measurements/solver.js');
const days = 30, cols = 24;
function open(P, phase) {
  const g = Array.from({ length: days }, (_, d) => Array.from({ length: cols }, (_, c) => Math.cos((2 * Math.PI * (d * 24 + c + 0.5)) / P + phase) > 0));
  const cl = S.cluesOf(g);
  return S.propagate(cl, S.blank(cl)).board.flat().filter((v) => v === -1).length;
}
const rows = [];
for (let P = 11.0; P <= 13.001; P += 0.05) rows.push([+P.toFixed(2), [0, 1, 2, 3].map((k) => open(P, k * 0.7))]);
for (let P = 22.0; P <= 27.001; P += 0.25) rows.push([+P.toFixed(2), [0, 1, 2, 3].map((k) => open(P, k * 0.7))]);
for (const [P, o] of rows) console.log(String(P).padStart(6), 'h:', o.map((v) => (v === 0 ? 'fair' : v === 720 ? 'BLIND' : v + ' open')).join(' | '), '  drift', ((24 % P) * 60 > P * 30 ? ((24 % P) - P) * 60 : (24 % P) * 60).toFixed(0), 'min/day');
