#!/usr/bin/env node
// agent-9: does "one guess deep" hold as picross grows? Random blind n x n pictures (rows drawn
// uniformly from silent lines, kept only if every column is silent), the unique ones probed.
// Usage: node agent-9-bigger.js <n> <unique pictures wanted> <seed>
'use strict';
const P = require('../../mash/tide-picross/puzzle.js');
const n = Number(process.argv[2] || 6), want = Number(process.argv[3] || 100); let s = Number(process.argv[4] || 1) >>> 0;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const slack = (c) => n - c.reduce((a, b) => a + b, 0) - Math.max(0, c.length - 1);
const silent = []; for (let m = 1; m < 1 << n; m++) { const l = Array.from({ length: n }, (_, i) => (m >> i) & 1), c = P.clueOf(l); if (Math.max(...c) <= slack(c)) silent.push(l); }
const U = -1; let blind = 0, uniq = 0, depth1 = 0, maxProbes = 0; const stuck = [];
while (uniq < want) {
  const g = Array.from({ length: n }, () => silent[Math.floor(rnd() * silent.length)].slice());
  if (!g[0].every((_, x) => { const c = P.clueOf(g.map((r) => r[x])); return c.length && Math.max(...c) <= slack(c); })) continue;
  blind++;
  const cl = P.cluesOf(g); if (P.countSolutions(cl, n, n, 2, 200000).count !== 1) continue;
  uniq++;
  let st = P.propagate(cl, g.map((r) => r.map(() => U))), probes = 0;
  for (let prog = true; prog && !st.solved;) { prog = false; for (let y = 0; y < n && !prog; y++) for (let x = 0; x < n && !prog; x++) { if (st.board[y][x] !== U) continue; for (const v of [1, 0]) { const b = st.board.map((r) => r.slice()); b[y][x] = v; if (P.propagate(cl, b).contradiction) { const b2 = st.board.map((r) => r.slice()); b2[y][x] = 1 - v; st = P.propagate(cl, b2); probes++; prog = true; break; } } } }
  if (st.solved) { depth1++; maxProbes = Math.max(maxProbes, probes); } else if (stuck.length < 3) stuck.push(g.map((r) => r.join('')).join('/'));
}
console.log(JSON.stringify({ n, blindSampled: blind, unique: uniq, solvedByOneCellProbing: depth1, maxProbes, stuckExamples: stuck }));
