#!/usr/bin/env node
'use strict';
// twins.js (agent-5, thread "blind-unique", the twin side): when a picture's numbers have a second answer, what does the
// second answer look like? For every ambiguous picture from several sources, it finds the twin
// nearest to the picture (fewest differing squares, over up to 20 answers), whether a 4-square
// "swapping corners" rectangle exists, and the shortest alternating loop (solver's shortestLoop).
// Uses puzzles/measurements/solver.js, mash/verse-picross/twins.json and mash/tide-picross/calendar.json,
// all read-only.
//   node threads/blind-unique/agent-5-twins.js [--json]
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../puzzles/measurements/solver.js');
const ROOT = path.join(__dirname, '..', '..');

function twinShape(grid) {
  const cl = S.cluesOf(grid);
  const cs = S.countSolutions(cl, null, { limit: 20, maxNodes: 100000 });
  if (!cs.complete && cs.count < 2) return { status: 'unknown' };
  if (cs.count < 2) return { status: 'unique' };
  const others = cs.solutions.filter((s) => S.distance(s, grid) > 0);
  const near = Math.min(...others.map((s) => S.distance(s, grid)));
  const b = grid.map((r) => r.map((v) => !!v));
  const loop = S.shortestLoop(b, cl, 12);
  // rows and columns touched by the nearest twin
  const t = others.find((s) => S.distance(s, grid) === near);
  const rows = new Set(), cols = new Set();
  t.forEach((r, y) => r.forEach((v, x) => { if ((v === 1) !== (grid[y][x] === 1)) { rows.add(y); cols.add(x); } }));
  return { status: 'twin', answers: cs.count, more: !cs.complete || cs.count === 20, near, corner: !!S.findCornerSwap(grid, cl), loop, rows: rows.size, cols: cols.size, h: grid.length, w: grid[0].length };
}
function summarise(name, shapes, note) {
  const tw = shapes.filter((s) => s.status === 'twin');
  const hist = {};
  for (const s of tw) hist[s.near] = (hist[s.near] || 0) + 1;
  return {
    name, note, pictures: shapes.length, twins: tw.length,
    nearest4: tw.filter((s) => s.near === 4).length,
    corner: tw.filter((s) => s.corner).length,
    noLoop: tw.filter((s) => s.loop === null).length,
    hist, medianNear: tw.length ? tw.map((s) => s.near).sort((a, b) => a - b)[Math.floor(tw.length / 2)] : null,
    rowsTouched: tw.length ? tw.reduce((a, s) => a + s.rows, 0) / tw.length : null,
  };
}
// ---- sources ----
function randomPics(n, count, density, seed) {
  const r = S.rng(seed), out = [];
  for (let i = 0; i < count; i++) out.push(Array.from({ length: n }, () => Array.from({ length: n }, () => (r() < density ? 1 : 0))));
  return out;
}
function verse() {
  const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'mash', 'verse-picross', 'twins.json'), 'utf8'));
  return T.map((x) => x.poem.map((p) => [...p.padEnd(x.width, 'x')].map((c) => (c === '/' ? 1 : 0))));
}
// windows of k consecutive days from each harbour's 30-day tide calendar (rows = days, cols = hours)
function tides(k) {
  const C = JSON.parse(fs.readFileSync(path.join(ROOT, 'mash', 'tide-picross', 'calendar.json'), 'utf8'));
  const out = [];
  for (const c of C.cases) {
    const g = c.picture.map((r) => [...r].map(Number));
    for (let d = 0; d + k <= g.length; d += k) out.push(g.slice(d, d + k));
  }
  return out;
}
function run() {
  const res = [];
  for (const n of [5, 6, 7, 8]) res.push(summarise(`random ${n}x${n}`, randomPics(n, 400, 0.5, 100 + n).map(twinShape), 'squares filled at random, half of them'));
  res.push(summarise('verse stanzas', verse().map(twinShape), 'agent-2’s scansions, lines as rows'));
  for (const k of [4, 7]) res.push(summarise(`tide calendar, ${k} days`, tides(k).map(twinShape), 'tide-picross calendars (agent-10), rows = days, columns = hours'));
  return res;
}
module.exports = { twinShape, summarise, randomPics, verse, tides, run };
if (require.main === module) {
  const res = run();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(res, null, 1)); process.exit(0); }
  for (const r of res) console.log(`${r.name.padEnd(22)} ${String(r.twins).padStart(3)} twins of ${String(r.pictures).padStart(3)}; nearest twin 4 squares: ${r.nearest4}; corner swap exists: ${r.corner}; no loop up to 12: ${r.noLoop}; median distance ${r.medianNear}; rows touched ${r.rowsTouched && r.rowsTouched.toFixed(1)}; distances ${JSON.stringify(r.hist)}`);
}
