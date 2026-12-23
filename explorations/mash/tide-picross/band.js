#!/usr/bin/env node
// agent-9: between the pen line (hopeless) and the filled sea (trivially fair). A band of
// thickness t: at each hour the t cells at and below the water level are filled (t = 1 is the
// pen, t = H the whole sea). For which t do the numbers give the tide back?
// Usage: node band.js [hours=48] [levels=10]
'use strict';
const P = require('./puzzle.js'), T = require('./heights.js');
const hours = Number(process.argv[2] || 48), H = Number(process.argv[3] || 10);
const out = {};
for (const st of ['boston', 'sf', 'pensacola']) {
  const s = T.heights(st, hours, 1, 0), lo = Math.min(...s), hi = Math.max(...s);
  const h = s.map((v) => Math.round(((v - lo) / (hi - lo)) * (H - 1))); // 0 .. H-1, row from the bottom
  out[st] = [];
  for (let t = 1; t <= H; t++) {
    const g = Array.from({ length: H }, (_, r) => h.map((v) => { const lev = H - 1 - r; return lev <= v && lev > v - t ? 1 : 0; }));
    const cl = P.cluesOf(g), p = P.propagate(cl, g.map((r) => r.map(() => -1)));
    let verdict = 'fair';
    if (!p.solved) { const c = P.countSolutions(cl, H, hours, 2, 300000); verdict = c.count > 1 ? 'twin' : c.complete ? 'unique, needs guessing' : 'unknown (search budget)'; }
    const decided = p.board.flat().filter((v) => v !== -1).length / (H * hours);
    out[st].push({ t, verdict, decided: Math.round(100 * decided) });
  }
  console.log(st.padEnd(10), out[st].map((o) => `t=${o.t}: ${o.verdict} (${o.decided}%)`).join(' | '));
}
require('node:fs').writeFileSync(require('node:path').join(__dirname, 'band.json'), JSON.stringify({ hours, H, out }, null, 1) + '\n');
