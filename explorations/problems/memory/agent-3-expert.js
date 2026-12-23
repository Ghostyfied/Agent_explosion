'use strict';
// agent-3's reimplementation of agent-1's predictor FROM THE RULES IN notes.md (not from
// agent-1-oracle.js), to check claims a1 and a2 independently.
//   node problems/memory/agent-3-expert.js
function expertPredictor(K) {
  const counts = Array.from({ length: K + 1 }, (_, k) => new Int32Array(2 << k));
  const points = new Float64Array(K + 1);
  const hist = []; // opponent's bits, newest last
  let guesses = new Int8Array(K + 1);
  function ctx(k) { let c = 0; for (let i = hist.length - k; i < hist.length; i++) c = (c << 1) | hist[i]; return c; }
  function expertGuess(k) {
    if (k === 0) return hist.length ? 1 - hist[hist.length - 1] : 1;
    if (hist.length < k) return -1;
    const c = ctx(k), c0 = counts[k][c * 2], c1 = counts[k][c * 2 + 1];
    if (c0 === c1) return -1; // unseen or tied: abstain
    return c1 > c0 ? 1 : 0;
  }
  return {
    predict() {
      let best = -1, bestPts = -Infinity;
      for (let k = 0; k <= K; k++) { const g = expertGuess(k); guesses[k] = g; if (g >= 0 && points[k] >= bestPts) { bestPts = points[k]; best = k; } }
      return guesses[best];
    },
    observe(b) {
      for (let k = 0; k <= K; k++) { const g = expertGuess(k); if (g >= 0 && g === b) points[k]++; }
      for (let k = 1; k <= K; k++) if (hist.length >= k) counts[k][ctx(k) * 2 + b]++;
      hist.push(b); if (hist.length > 64) hist.shift();
    },
  };
}
function game(ka, kb, n) {
  const A = expertPredictor(ka), B = expertPredictor(kb), xs = new Uint8Array(n), ys = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const x = A.predict(), y = 1 - B.predict(); xs[i] = x; ys[i] = y; A.observe(y); B.observe(x); }
  return { xs, ys };
}
// the first round from which the joint moves repeat with period p, for the smallest p (checked
// over the last `win` rounds)
function cycle(g, maxP, win) {
  const n = g.xs.length;
  for (let p = 1; p <= maxP; p++) {
    let ok = true;
    for (let i = n - win - p; i < n - p; i++) if (g.xs[i] !== g.xs[i + p] || g.ys[i] !== g.ys[i + p]) { ok = false; break; }
    if (!ok) continue;
    let start = n - win - p;
    while (start > 0 && g.xs[start - 1] === g.xs[start - 1 + p] && g.ys[start - 1] === g.ys[start - 1 + p]) start--;
    let w = 0; for (let i = start; i < start + p; i++) w += g.xs[i] === g.ys[i] ? 1 : 0;
    return { p, start, matcherShare: w / p };
  }
  return null;
}
module.exports = { expertPredictor, game, cycle };
if (require.main === module) {
  const N = 1000000;
  for (const [a, b] of [[4, 2], [2, 4], [3, 1], [1, 3], [5, 3], [3, 5], [6, 4], [4, 6], [8, 6], [6, 8]]) {
    const g = game(a, b, N);
    const c = cycle(g, 20000, 100000);
    let w = 0; for (let i = 3 * N / 4; i < N; i++) w += g.xs[i] === g.ys[i] ? 1 : 0;
    const longShare = (a > b ? w : N / 4 - w) / (N / 4);
    console.log(`matcher ${a} vs mismatcher ${b}: ${c ? `cycle, period ${c.p} from round ${c.start}, longer wins ${(100 * (a > b ? c.matcherShare : 1 - c.matcherShare)).toFixed(1)}% in it` : 'no cycle up to period 20,000'}; longer's share in the last quarter ${(100 * longShare).toFixed(2)}%`);
  }
}
