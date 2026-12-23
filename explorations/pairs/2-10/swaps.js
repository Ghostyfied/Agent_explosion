#!/usr/bin/env node
'use strict';
// Where in a quatrain do rhythm swaps happen? For every block of 4 consecutive Hiawatha lines,
// every corner swap that keeps all the picture's numbers, tallied by which two lines trade, and
// compared with random 4x8 grids at the same share of stressed syllables. For swaps between the
// first and last line, also what the two middle lines hold in the swapped columns.
//   node pairs/2-10/swaps.js      writes pairs/2-10/swaps.json

const fs = require('fs');
const path = require('path');
const P = require('./survey.js');
const S = require(path.join(__dirname, '..', '..', 'puzzles', 'measurements', 'solver.js'));
const same = (a, b) => a.join() === b.join();

function swapsIn(g) {
  const cl = S.cluesOf(g), h = g.length, w = g[0].length, out = [];
  for (let y1 = 0; y1 < h; y1++) for (let y2 = y1 + 1; y2 < h; y2++) for (let x1 = 0; x1 < w; x1++) for (let x2 = x1 + 1; x2 < w; x2++) {
    const a = g[y1][x1], c = g[y2][x1];
    if (a === c || g[y1][x2] !== c || g[y2][x2] !== a) continue;
    const r1 = g[y1].slice(), r2 = g[y2].slice();
    r1[x1] = c; r1[x2] = a; r2[x1] = a; r2[x2] = c;
    if (!same(S.lineClue(r1), cl.rows[y1]) || !same(S.lineClue(r2), cl.rows[y2])) continue;
    const c1 = g.map((r) => r[x1]), c2 = g.map((r) => r[x2]);
    c1[y1] = c; c1[y2] = a; c2[y1] = a; c2[y2] = c;
    if (!same(S.lineClue(c1), cl.cols[x1]) || !same(S.lineClue(c2), cl.cols[x2])) continue;
    out.push([y1, x1, y2, x2]);
  }
  return out;
}

const lines = P.hiawathaLines();
const grids = [];
for (let i = 0; i + 4 <= lines.length; i += 4) grids.push(P.grid(lines.slice(i, i + 4)));
const density = grids.reduce((k, g) => k + g.flat().filter(Boolean).length, 0) / grids.reduce((k, g) => k + g.length * g[0].length, 0);
const tally = (gs) => {
  const pairs = {}, middle = {};
  let total = 0;
  for (const g of gs) for (const [y1, x1, y2, x2] of swapsIn(g)) {
    total++;
    const k = `${y1 + 1}&${y2 + 1}`;
    pairs[k] = (pairs[k] || 0) + 1;
    if (y1 === 0 && y2 === 3) { const m = [x1, x2].map((x) => `${+g[1][x]}${+g[2][x]}`).sort().join(' '); middle[m] = (middle[m] || 0) + 1; }
  }
  return { total, pairs, firstLastMiddle: middle };
};
const r = S.rng(7);
const random = Array.from({ length: grids.length }, () => Array.from({ length: 4 }, () => Array.from({ length: 8 }, () => r() < density)));
const out = { poem: 'The Song of Hiawatha, blocks of 4 consecutive lines', blocks: grids.length, density: +density.toFixed(3), hiawatha: tally(grids), randomGrids: tally(random) };
fs.writeFileSync(path.join(__dirname, 'swaps.json'), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(out, null, 1));
