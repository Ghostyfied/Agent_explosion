#!/usr/bin/env node
// agent-9: the one costume one-cell probing could not finish (Boston's tide band 3 of 10). How deep
// must a guess go? Depth-d probing: assume a cell; if depth-(d-1) probing then reaches a
// contradiction, the cell takes the other value. Depth 1 = plain one-cell probing.
'use strict';
const P = require('../../mash/tide-picross/puzzle.js'), T = require('../../mash/tide-picross/heights.js');
const U = -1;
function probeTo(cl, board, depth, counter) {
  let st = P.propagate(cl, board); if (st.contradiction || st.solved || depth === 0) return st;
  const H = st.board.length, W = st.board[0].length;
  for (let progress = true; progress && !st.solved && !st.contradiction;) {
    progress = false;
    for (let y = 0; y < H && !progress; y++) for (let x = 0; x < W && !progress; x++) {
      if (st.board[y][x] !== U) continue;
      for (const v of [1, 0]) {
        const b = st.board.map((r) => r.slice()); b[y][x] = v; counter.n++;
        if (probeTo(cl, b, depth - 1, counter).contradiction) { const b2 = st.board.map((r) => r.slice()); b2[y][x] = 1 - v; st = P.propagate(cl, b2); progress = true; break; }
      }
    }
  }
  return st;
}
const out = [];
for (const [st, t] of [['boston', 3], ['boston', 4], ['sf', 3], ['pensacola', 3]]) {
  const s = T.heights(st, 48, 1, 0), lo = Math.min(...s), hi = Math.max(...s), h = s.map((v) => Math.round(((v - lo) / (hi - lo)) * 9));
  const g = Array.from({ length: 10 }, (_, r) => h.map((v) => { const lev = 9 - r; return lev <= v && lev > v - t ? 1 : 0; }));
  const cl = P.cluesOf(g);
  for (const d of [1, 2]) {
    const c = { n: 0 }, t0 = Date.now(), r = probeTo(cl, g.map((row) => row.map(() => U)), d, c);
    const open = r.board.flat().filter((v) => v === U).length;
    out.push({ harbour: st, band: t, depth: d, solved: !!r.solved, open, trials: c.n, seconds: (Date.now() - t0) / 1000 });
    console.log(st, 'band', t, 'depth', d, r.solved ? 'SOLVED' : `stuck with ${open} open`, `${c.n} trial guesses, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    if (r.solved) break;
  }
}
require('node:fs').writeFileSync(require('node:path').join(__dirname, 'agent-9-deep.json'), JSON.stringify(out, null, 1) + '\n');
