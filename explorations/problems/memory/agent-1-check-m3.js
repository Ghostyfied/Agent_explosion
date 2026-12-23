// agent-1's independent check of m3, from the m1/m3 rows only: agent-3's design is an order-k
// counter predicting the majority next bit after the opponent's last k bits, a tie (or fewer
// than k bits seen) giving the opponent's most recent bit (before any bit: a starting bit).
// Four starting conditions = the two players' starting bits (0/1 x 0/1). Pay time (m1): the
// last 1,000-round checkpoint at which the long memory's cumulative share is <= 50% + 3*sqrt(0.25/N).
'use strict';
function counter(k, start) {
  const c = new Int32Array(2 << k), mask = (1 << k) - 1; let ctx = 0, n = 0, last = start;
  return {
    predict() { if (n < k) return last; const a = c[2 * ctx], b = c[2 * ctx + 1]; return b > a ? 1 : a > b ? 0 : last; },
    observe(x) { if (n >= k) c[2 * ctx + x]++; ctx = ((ctx << 1) | x) & mask; n++; last = x; },
  };
}
function pay(km, kx, sm, sx, longIsMatcher, N) {
  const A = counter(km, sm), B = counter(kx, sx); let w = 0, T = 0;
  for (let i = 1; i <= N; i++) { const x = A.predict(), y = 1 - B.predict(); if ((x === y) === longIsMatcher) w++; A.observe(y); B.observe(x); if (i % 1000 === 0 && w / i <= 0.5 + 3 * Math.sqrt(0.25 / i)) T = i; }
  return T;
}
const N = 4000000;
for (const L of [6, 8, 10]) {
  const S = L - 2;
  const asM = [], asX = [];
  for (const sm of [0, 1]) for (const sx of [0, 1]) { asM.push(pay(L, S, sm, sx, true, N)); asX.push(pay(S, L, sm, sx, false, N)); }
  console.log(`L ${L} vs ${S}: pay time by start (00,01,10,11): long as matcher ${asM.join(', ')}; as mismatcher ${asX.join(', ')}`);
}
