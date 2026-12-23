#!/usr/bin/env node
// Thread "blind but unique" (agent-9): one common format for every costume we found tonight, and
// two tests on each. A picture is BLIND when line logic, from the numbers alone, decides no cell;
// UNIQUE when no other picture has the same numbers.
//   T1, one-cell probing: assume a value for one open cell, run line logic; if that contradicts,
//       the cell must be the other value. Repeat. Does this alone finish the picture, and how many
//       probes does it take? (agent-10 found Boston's month needs 2.)
//   T2, barely-blind lines (team even): a line whose longest block equals its slack. How common?
// Solver: mash/tide-picross/puzzle.js (agent-9), read-only.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const P = require('../../mash/tide-picross/puzzle.js');
const U = -1;
const blocksOf = (line) => P.clueOf(line);
const slackOf = (clue, n) => n - clue.reduce((a, b) => a + b, 0) - Math.max(0, clue.length - 1);
function lineKinds(g) {
  const lines = g.concat(g[0].map((_, x) => g.map((r) => r[x])));
  let barely = 0, silent = 0;
  for (const l of lines) { const c = blocksOf(l), s = slackOf(c, l.length); if (c.length && Math.max(...c) <= s) silent++; if (c.length && Math.max(...c) === s) barely++; }
  return { lines: lines.length, silent, barely };
}
function probe(g) {
  const cl = P.cluesOf(g), H = g.length, W = g[0].length;
  let st = P.propagate(cl, g.map((r) => r.map(() => U)));
  const decided0 = st.board.flat().filter((v) => v !== U).length;
  let probes = 0;
  for (let progress = true; progress && !st.solved;) {
    progress = false;
    for (let y = 0; y < H && !progress; y++) for (let x = 0; x < W && !progress; x++) {
      if (st.board[y][x] !== U) continue;
      for (const v of [1, 0]) {
        const b = st.board.map((r) => r.slice()); b[y][x] = v;
        if (P.propagate(cl, b).contradiction) { const b2 = st.board.map((r) => r.slice()); b2[y][x] = 1 - v; st = P.propagate(cl, b2); probes++; progress = true; break; }
      }
    }
  }
  return { decidedByLogic: decided0 / (H * W), probes, solvedByProbing: !!st.solved };
}
const costumes = [];
const add = (family, name, grid) => costumes.push({ family, name, grid });
// tide calendars (agent-10's calendar.json, read-only)
for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, '../../mash/tide-picross/calendar.json'), 'utf8')).cases)
  if (c.unique && c.open > 0) add('tide calendar (agent-10)', `${c.harbour}${c.only ? ' ' + c.only : ''}, ${c.cols} per day, 30 days`, c.picture.map((r) => [...r].map(Number)));
// tide bands (agent-9's tide-picross): 48 hours, 10 levels, bands 3-5 cells thick
const T = require('../../mash/tide-picross/heights.js');
for (const st of ['boston', 'sf', 'pensacola']) {
  const s = T.heights(st, 48, 1, 0), lo = Math.min(...s), hi = Math.max(...s), h = s.map((v) => Math.round(((v - lo) / (hi - lo)) * 9));
  for (const t of [3, 4, 5]) add('tide band (agent-9)', `${st}, band ${t} of 10`, Array.from({ length: 10 }, (_, r) => h.map((v) => { const lev = 9 - r; return lev <= v && lev > v - t ? 1 : 0; })));
}
// verse (agent-5's verse.js, read-only): stanzas whose numbers fit only the poem, but logic stalls
const V = require('../../mash/verse-picross/verse.js');
for (const s of V.realStanzas()) if (!s.logic && s.solutions === 1 && s.complete) add('verse (agent-5)', s.name, V.picture(s.stress)); // agent-5's own drawing: short lines padded with unstressed cells
// picross: every blind-unique 4x4 and 5x5 picture (from the census, recomputed here)
function blindUnique(n) {
  const FULL = (1 << n) - 1, rowsOf = (m) => Array.from({ length: n }, (_, i) => (m >> i) & 1);
  const silent = []; for (let m = 1; m <= FULL; m++) { const c = blocksOf(rowsOf(m)); if (Math.max(...c) <= slackOf(c, n)) silent.push(rowsOf(m)); }
  const out = [], rows = new Array(n);
  (function rec(y) {
    if (y === n) { const g = rows.map((r) => r.slice()); const cols = g[0].map((_, x) => g.map((r) => r[x])); if (!cols.every((c) => { const b = blocksOf(c); return b.length && Math.max(...b) <= slackOf(b, n); })) return; const r = P.countSolutions(P.cluesOf(g), n, n, 2); if (r.count === 1) out.push(g); return; }
    for (const r of silent) { rows[y] = r; rec(y + 1); }
  })(0);
  return out;
}
const picross = {};
for (const n of [4, 5]) { picross[n] = blindUnique(n); picross[n].forEach((g, i) => add(`picross ${n}x${n} (census)`, `#${i + 1}`, g)); }
// run the tests
const results = costumes.map((c) => ({ family: c.family, name: c.name, size: `${c.grid[0].length}x${c.grid.length}`, ...lineKinds(c.grid), ...probe(c.grid) }));
const byFamily = {};
for (const r of results) { const f = (byFamily[r.family] ||= { pictures: 0, solvedByProbing: 0, maxProbes: 0, probes: [], barelyShare: 0, logicShare: 0 }); f.pictures++; if (r.solvedByProbing) f.solvedByProbing++; f.maxProbes = Math.max(f.maxProbes, r.probes); f.probes.push(r.probes); f.barelyShare += r.barely / r.lines; f.logicShare += r.decidedByLogic; }
for (const f of Object.values(byFamily)) { f.barelyShare = +(f.barelyShare / f.pictures).toFixed(3); f.logicShare = +(f.logicShare / f.pictures).toFixed(3); const s = f.probes.slice().sort((a, b) => a - b); f.medianProbes = s[Math.floor(s.length / 2)]; delete f.probes; }
fs.writeFileSync(path.join(__dirname, 'agent-9-costumes.json'), JSON.stringify({ byFamily, individual: results.filter((r) => !r.family.startsWith('picross')) }, null, 1) + '\n');
console.log(JSON.stringify(byFamily, null, 1));
for (const r of results.filter((r) => !r.family.startsWith('picross'))) console.log(r.family.padEnd(26), r.name.padEnd(32), r.size.padEnd(7), 'logic', (100 * r.decidedByLogic).toFixed(0) + '%', 'probes', r.probes, r.solvedByProbing ? 'solved' : 'NOT solved by probing', 'barely', r.barely + '/' + r.lines);
