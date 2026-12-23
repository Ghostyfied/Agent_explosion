#!/usr/bin/env node
'use strict';
// agent-10: builds calendar.json for the page's calendar section. For each case, a 30-day picture
// (one row per day, `cols` cells per day, filled when the water is above mean, from agent-7's
// heights.js) and what line logic, probing and a uniqueness search make of it.
//   node mash/tide-picross/tidepic-build.js
const fs = require('fs');
const path = require('path');
const H = require('./heights.js');
const S = require('../../puzzles/measurements/solver.js');
const days = 30;
function judge(harbour, only, cols) {
  const hs = H.heights(harbour, days * cols, 24 / cols, 12 / cols, only);
  const g = Array.from({ length: days }, (_, d) => hs.slice(d * cols, d * cols + cols).map((v) => v > 0));
  const cl = S.cluesOf(g);
  const p = S.propagate(cl, S.blank(cl));
  const open = p.board.flat().filter((v) => v === -1).length;
  const pr = S.probeSolve(cl);
  const c = S.countSolutions(cl, null, { limit: 2, maxNodes: 3e6, maxMs: 120000 });
  return { harbour, only: only || null, cols, cells: days * cols, open, probes: pr.solved ? pr.probes : null, unique: c.complete ? c.count === 1 : null,
    picture: g.map((r) => r.map((v) => (v ? '1' : '0')).join('')) };
}
const cases = [
  judge('boston', null, 24), judge('sf', null, 24), judge('pensacola', null, 24),
  judge('boston', ['M2'], 24), judge('boston', ['S2'], 24), judge('pensacola', ['O1'], 24), judge('pensacola', ['K1'], 24),
  judge('boston', null, 12), judge('boston', null, 48), judge('pensacola', null, 12), judge('pensacola', null, 48),
];
// a twin: Boston filled only above half its range (the solver's cells are 0/1, the picture's booleans)
function twin(harbour, frac) {
  const lv = frac * H.range(harbour), hs = H.heights(harbour, days * 24, 1, 0.5);
  const g = Array.from({ length: days }, (_, d) => hs.slice(d * 24, d * 24 + 24).map((v) => v > lv));
  const cl = S.cluesOf(g);
  const fam = S.countSolutions(cl, null, { limit: 1000, maxNodes: 3e6, maxMs: 120000 });
  const o = fam.solutions.find((t) => t.some((r, y) => r.some((v, x) => v !== Number(g[y][x]))));
  return { harbour, frac, family: fam.count, familyComplete: fam.complete, picture: g.map((r) => r.map((v) => (v ? '1' : '0')).join('')), twin: o ? o.map((r) => r.join('')) : null };
}
const twins = [twin('boston', 0.5)];
const data = { days, made: 'tidepic-build.js (agent-10)', cases, twins };
fs.writeFileSync(path.join(__dirname, 'calendar.json'), JSON.stringify(data));
fs.writeFileSync(path.join(__dirname, 'calendar-data.js'), '// written by tidepic-build.js (agent-10)\nglobalThis.CALENDAR = ' + JSON.stringify(data) + ';\n');
for (const c of cases) console.log(`${c.harbour}${c.only ? ' ' + c.only.join('+') : ''}, ${c.cols} cells a day: ${c.open} of ${c.cells} open after line logic; ${c.probes === null ? 'probing stalls' : c.probes + ' probes'}; ${c.unique === null ? 'unknown' : c.unique ? 'unique' : 'not unique'}`);
