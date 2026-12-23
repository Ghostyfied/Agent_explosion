#!/usr/bin/env node
'use strict';
// agent-10, threads/blind-unique: is Boston's tide month blind-but-unique for the same reason as small
// even-sized picross (barely-blind lines), or for another one? Measures:
//  (1) barely-blind lines (longest block = spare room) and freedom per cell (log2 layouts / cells);
//  (2) random BLIND pictures of the same size (rows drawn from blind rows, non-blind columns rejected):
//      how often unique?
//  (3) Boston with the stripes broken: the days in random order (every day keeps its numbers).
// Solver: puzzles/measurements/solver.js. Tide: mash/tide-picross/calendar-data.js (agent-7's heights).
//   node threads/blind-unique/tide-thread.js [samples=40]
const S = require('../../puzzles/measurements/solver.js');
require('../../mash/tide-picross/calendar-data.js');
const SAMPLES = Number(process.argv[2] || 40);
const clueOf = (b) => { const o = []; let r = 0; for (const v of b) { if (v) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const slackOf = (c, n) => n - c.reduce((a, b) => a + b, 0) - Math.max(0, c.length - 1);
const blind = (c, n) => c.length > 0 && Math.max(...c) <= slackOf(c, n);
const choose = (a, b) => { let r = 1; for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i; return r; };
function stats(g) {
  const h = g.length, w = g[0].length;
  const rows = g.map(clueOf), cols = g[0].map((_, x) => clueOf(g.map((r) => r[x])));
  const lines = rows.map((c) => [c, w]).concat(cols.map((c) => [c, h]));
  const allBlind = lines.every(([c, n]) => blind(c, n));
  const barely = lines.filter(([c, n]) => c.length && Math.max(...c) === slackOf(c, n)).length;
  const free = lines.reduce((a, [c, n]) => a + Math.log2(choose(slackOf(c, n) + c.length, c.length)), 0) / (2 * h * w);
  const cl = S.cluesOf(g);
  const res = S.countSolutions(cl, null, { limit: 2, maxNodes: 400000, maxMs: 20000 });
  return { allBlind, barely, lines: lines.length, free: +free.toFixed(3), answers: res.complete ? res.count : res.count >= 2 ? '2+' : '?', guesses: res.guesses };
}
const D = globalThis.CALENDAR;
const boston = D.cases.find((c) => c.harbour === 'boston' && !c.only && c.cols === 24).picture.map((r) => [...r].map((v) => v === '1'));
console.log('(1) Boston month:', JSON.stringify(stats(boston)));
// (2) random blind 30x24
let seed = 12345; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const blindRows = []; for (let m = 0; m < 1 << 24; m += 1) { /* too many to list: sample instead */ break; }
function randomBlindRow() { for (;;) { const r = Array.from({ length: 24 }, () => R() < 0.5); if (blind(clueOf(r), 24)) return r; } }
const rnd = { tried: 0, blind: 0, unique: 0, twin: 0, unknown: 0, free: [] };
while (rnd.blind < SAMPLES && rnd.tried < 200000) {
  rnd.tried++;
  const g = Array.from({ length: 30 }, randomBlindRow);
  if (!g[0].every((_, x) => blind(clueOf(g.map((r) => r[x])), 30))) continue;
  rnd.blind++;
  const s = stats(g); rnd.free.push(s.free);
  if (s.answers === 1) rnd.unique++; else if (s.answers === '2+' || s.answers >= 2) rnd.twin++; else rnd.unknown++;
}
console.log('(2) random blind 30x24 (rows uniform over blind rows at 50% ink):', JSON.stringify({ ...rnd, free: rnd.free.length ? +(rnd.free.reduce((a, b) => a + b, 0) / rnd.free.length).toFixed(3) : null }));
// (3) Boston, days shuffled
const sh = { n: 0, blind: 0, unique: 0, twin: 0, unknown: 0 };
for (let k = 0; k < 20; k++) {
  const g = boston.map((r) => r.slice());
  for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; }
  const s = stats(g); sh.n++; if (s.allBlind) sh.blind++;
  if (s.answers === 1) sh.unique++; else if (s.answers === '2+' || s.answers >= 2) sh.twin++; else sh.unknown++;
}
console.log('(3) Boston with its 30 days in random order (20 shuffles):', JSON.stringify(sh));
