#!/usr/bin/env node
// agent-7's check of A6-5: algebraic connectivity (second-smallest eigenvalue of the normalised
// Laplacian I - D^-1/2 A D^-1/2) of meadow 3 and of 80 fields, split vs synced. My own eigen code:
// power iteration on 2I - L with the known top vector (sqrt of degrees) projected out.
'use strict';
const P = require('./agent-7-patch.js');
function fiedler(m) {
  const nb = m.neighbours, n = nb.length, d = nb.map((x) => x.length), sq = d.map(Math.sqrt), norm = Math.hypot(...sq), u = sq.map((x) => x / norm);
  let v = Array.from({ length: n }, (_, i) => Math.sin(i * 12.9898) );
  const proj = (w) => { const a = w.reduce((s, x, i) => s + x * u[i], 0); return w.map((x, i) => x - a * u[i]); };
  v = proj(v); let lam = 0;
  for (let it = 0; it < 4000; it++) {
    const Av = v.map((_, i) => nb[i].reduce((s, j) => s + v[j] / (sq[i] * sq[j]), 0)); // D^-1/2 A D^-1/2 v
    let w = v.map((x, i) => x + Av[i]); // (2I - L) v = v + D^-1/2 A D^-1/2 v
    w = proj(w); const nw = Math.hypot(...w); lam = nw / Math.hypot(...v); v = w.map((x) => x / nw);
  }
  return 2 - lam; // eigenvalue of L
}
const split = (sd) => { const m = P.make(sd); return P.settle(m, 300) < 0.9; };
const f3 = fiedler(P.make(3));
const sp = [], sy = [];
for (let sd = 101; sd <= 180; sd++) (split(sd) ? sp : sy).push(fiedler(P.make(sd)));
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
console.log(JSON.stringify({ meadow3: +f3.toFixed(4), splitFields: sp.length, medianSplit: +med(sp).toFixed(4), syncedFields: sy.length, medianSynced: +med(sy).toFixed(4) }));
