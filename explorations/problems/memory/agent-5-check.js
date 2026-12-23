#!/usr/bin/env node
'use strict';
// agent-5's checks of teammates' claims with agent-5's own counter (agent-5.js: ties go to 0).
//   node problems/memory/agent-5-check.js m1     agent-3's m1 definition, k+2 vs k, 16,384,000 rounds
//   node problems/memory/agent-5-check.js m2     agent-3's m2: 12 vs 10 as matcher, early windows
const { counter } = require('./agent-5.js');
function cumulative(kM, kX, N, every, longIsMatcher) {
  const A = counter(kM), X = counter(kX);
  const pts = [];
  let w = 0;
  for (let i = 1; i <= N; i++) {
    const x = A.predict(), y = 1 - X.predict();
    if ((x === y) === longIsMatcher) w++;
    A.observe(y); X.observe(x);
    if (i % every === 0) pts.push([i, w]);
  }
  return pts;
}
// agent-3's pay time: the last checkpoint at which the long memory's share so far is <= 50% + 3*sqrt(0.25/N)
function payTimeM1(pts) {
  let last = 0;
  for (const [n, w] of pts) if (w / n <= 0.5 + 3 * Math.sqrt(0.25 / n)) last = n;
  return last === pts[pts.length - 1][0] ? null : last;
}
const mode = process.argv[2] || 'm1';
if (mode === 'm1') {
  const N = 16384000, rows = [];
  for (let L = 3; L <= 12; L++) {
    const a = payTimeM1(cumulative(L, L - 2, N, 1000, true));
    const b = payTimeM1(cumulative(L - 2, L, N, 1000, false));
    rows.push([L, a, b]);
    console.log(`${L} vs ${L - 2}: pay time as matcher ${a === null ? 'never (in 16.4M)' : a.toLocaleString('en')}, as mismatcher ${b === null ? 'never (in 16.4M)' : b.toLocaleString('en')}`);
  }
  const pts = [];
  for (const [L, a, b] of rows) for (const t of [a, b]) if (t) pts.push([L, Math.log2(t)]);
  const fit = (P) => { const n = P.length, mx = P.reduce((s, p) => s + p[0], 0) / n, my = P.reduce((s, p) => s + p[1], 0) / n; return P.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / P.reduce((s, p) => s + (p[0] - mx) ** 2, 0); };
  console.log(`least-squares slope of log2(T) per extra bit, all finite pay times L = 3..12: ${fit(pts).toFixed(2)}; L = 8..12 only: ${fit(pts.filter((p) => p[0] >= 8)).toFixed(2)}`);
} else if (mode === 'm2') {
  const pts = cumulative(12, 10, 16384000, 1000, true);
  let prev = [0, 0];
  for (const [n, w] of pts) {
    if ([1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 1024000, 4096000, 16384000].includes(n)) {
      console.log(`12 vs 10 as matcher, rounds ${prev[0] + 1}-${n}: long wins ${(100 * (w - prev[1]) / (n - prev[0])).toFixed(2)}%`);
      prev = [n, w];
    }
  }
}
if (mode === 'm4') {
  // agent-3's m4: the final edge (long memory's share over the second half minus 50%), k+2 vs k, 16.4M rounds
  const N = 16384000;
  for (let L = 4; L <= 12; L++) {
    const e = [true, false].map((lm) => {
      const pts = lm ? cumulative(L, L - 2, N, N / 2, true) : cumulative(L - 2, L, N, N / 2, false);
      return (100 * ((pts[1][1] - pts[0][1]) / (N / 2) - 0.5)).toFixed(2);
    });
    console.log(`${L} vs ${L - 2}: final edge (second half) as matcher ${e[0]} points, as mismatcher ${e[1]} points`);
  }
}
