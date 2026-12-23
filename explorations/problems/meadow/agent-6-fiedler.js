#!/usr/bin/env node
// (B) does a weakly linked patch predict a split? agent-6. Algebraic connectivity (the Fiedler value,
// the second-smallest eigenvalue of the neighbour graph's normalised Laplacian) per field, against
// whether that field split at 200-300 s from its own start. Small value = a thin bridge somewhere.
'use strict';
const S = require('./agent-6-sim.js');
function fiedler(nb) {
  const n = nb.length, deg = nb.map((a) => Math.max(1, a.length));
  // normalised adjacency A' = D^-1/2 A D^-1/2; eigenvalues of L = 1 - eig(A'). Power iteration on (A' + I)
  // after deflating the top eigenvector (sqrt(deg)).
  const top = deg.map(Math.sqrt); const tn = Math.hypot(...top); for (let i = 0; i < n; i++) top[i] /= tn;
  let v = Array.from({ length: n }, (_, i) => Math.sin(i * 1.7 + 0.3));
  const mul = (x) => { const y = x.slice(); for (let i = 0; i < n; i++) { let s = 0; for (const j of nb[i]) s += x[j] / Math.sqrt(deg[i] * deg[j]); y[i] += s; } return y; };
  let lam = 0;
  for (let it = 0; it < 3000; it++) {
    let d = 0; for (let i = 0; i < n; i++) d += v[i] * top[i]; for (let i = 0; i < n; i++) v[i] -= d * top[i];
    const w = mul(v); const norm = Math.hypot(...w); lam = norm / Math.hypot(...v); v = w.map((x) => x / norm);
  }
  return 2 - lam; // L's second eigenvalue = 1 - (lam - 1)
}
const rows = [];
for (const s of [3, ...Array.from({ length: 80 }, (_, i) => 101 + i)]) {
  const f = S.field(s), nb = S.neighbours(f.xs, f.ys, S.P.reach);
  const iso = nb.filter((a) => a.length === 0).length;
  rows.push({ s, fv: fiedler(nb), split: S.run(f, { nb }).order < 0.9, iso });
}
const sp = rows.filter((r) => r.split && r.s !== 3), sy = rows.filter((r) => !r.split && r.s !== 3);
const med = (a) => { const x = a.map((r) => r.fv).sort((p, q) => p - q); return x[Math.floor((x.length - 1) / 2)]; };
const m3 = rows.find((r) => r.s === 3);
const below = rows.filter((r) => r.s !== 3 && r.fv <= m3.fv);
console.log(`meadow 3: Fiedler ${m3.fv.toFixed(4)}, split ${m3.split}`);
console.log(`80 other fields: split ${sp.length}, median Fiedler ${sp.length ? med(sp).toFixed(4) : '-'}; synced ${sy.length}, median ${med(sy).toFixed(4)}`);
console.log(`fields as thinly linked as meadow 3 or thinner: ${below.length}, of which split ${below.filter((r) => r.split).length}`);
const q = [...rows].filter((r) => r.s !== 3).sort((a, b) => a.fv - b.fv); const lo = q.slice(0, 20), hi = q.slice(-20);
console.log(`thinnest 20: ${lo.filter((r) => r.split).length} split; best-linked 20: ${hi.filter((r) => r.split).length} split`);
