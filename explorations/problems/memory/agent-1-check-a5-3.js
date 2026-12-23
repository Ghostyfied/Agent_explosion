// agent-1's independent check of agent-5's a5-3, written from the row's description only:
// plain order-k counters (majority next bit after the opponent's last k bits; a tie, an
// unseen pattern or fewer than k bits seen -> 0), k+2 vs k, both roles. Pay time = the last
// 10,000-round checkpoint at which the cumulative share since round 1 is NOT above 50% by
// 3 SE, where SE comes from the batch means of the 10,000-round blocks so far.
'use strict';
function counter(k) {
  const c = new Int32Array(2 << k), mask = (1 << k) - 1; let ctx = 0, n = 0;
  return {
    predict() { if (n < k) return 0; const a = c[2 * ctx], b = c[2 * ctx + 1]; return b > a ? 1 : 0; },
    observe(x) { if (n >= k) c[2 * ctx + x]++; ctx = ((ctx << 1) | x) & mask; n++; },
  };
}
function payTime(km, kx, N, longIsMatcher, B = 10000) {
  const A = counter(km), Bp = counter(kx);
  let w = 0, total = 0, sumB = 0, sumB2 = 0, nb = 0, last = 0;
  for (let i = 1; i <= N; i++) {
    const x = A.predict(), y = 1 - Bp.predict();
    const longWins = (x === y) === longIsMatcher;
    if (longWins) { w++; total++; }
    A.observe(y); Bp.observe(x);
    if (i % B === 0) {
      const m = w / B; sumB += m; sumB2 += m * m; nb++; w = 0;
      if (nb >= 2) {
        const mean = sumB / nb, sd = Math.sqrt(Math.max(0, (sumB2 - nb * mean * mean) / (nb - 1)));
        const se = sd / Math.sqrt(nb);
        if (!(total / i - 0.5 > 3 * se)) last = i;
      } else last = i;
    }
  }
  return { T: last, share: total / N };
}
const N = +process.argv[2] || 20000000;
for (let L = 5; L <= 12; L++) {
  const a = payTime(L, L - 2, N, true), b = payTime(L - 2, L, N, false);
  const f = (r) => `${r.T >= N ? 'never' : (r.T / 1e6).toFixed(2) + 'M'} (${(100 * r.share).toFixed(2)}%)`;
  console.log(`L ${L} vs ${L - 2}: matcher ${f(a)} / mismatcher ${f(b)}`);
}
