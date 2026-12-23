// agent-1: s5's slopes in agent-1's OWN design (the expert-following predictor). Edge(t) =
// longer memory's share in the doubling window (t/2, t] minus 50%, both roles averaged;
// slope = least-squares slope of log2(edge) on log2(t) over t = 2^12 .. 2^19 (windows with edge > 0).
'use strict';
const { windows } = require('./agent-1-onset.js');
const maxp = 19;
for (const [L, S] of [[2, 1], [3, 2], [4, 3], [4, 2], [5, 4], [6, 4]]) {
  const a = windows(L, S, maxp), b = windows(S, L, maxp);
  const pts = a.map((r, i) => ({ p: Math.log2(r.t), e: (r.rate + 1 - b[i].rate) / 2 - 0.5 })).filter((x) => x.p >= 12);
  const ok = pts.filter((x) => x.e > 0);
  const n = ok.length, mx = ok.reduce((s, x) => s + x.p, 0) / n, my = ok.reduce((s, x) => s + Math.log2(x.e), 0) / n;
  const slope = ok.reduce((s, x) => s + (x.p - mx) * (Math.log2(x.e) - my), 0) / ok.reduce((s, x) => s + (x.p - mx) ** 2, 0);
  console.log(`${L} vs ${S}: edge at 2^12 ${(100 * pts[0].e).toFixed(2)} pts, at 2^19 ${(100 * pts[pts.length - 1].e).toFixed(2)} pts; slope ${n >= 3 ? slope.toFixed(2) : 'n/a'} (${n} of ${pts.length} windows positive)`);
}
