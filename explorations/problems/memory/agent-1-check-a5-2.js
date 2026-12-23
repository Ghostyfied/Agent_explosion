// agent-1's independent check of agent-5's a5-2 (own code from the row): plain counters,
// ties/unseen -> 0, long memory k+1 as MATCHER vs k, share over 20M rounds and by quarter.
'use strict';
function counter(k) {
  const c = new Int32Array(2 << k), mask = (1 << k) - 1; let ctx = 0, n = 0;
  return { predict() { if (n < k) return 0; return c[2 * ctx + 1] > c[2 * ctx] ? 1 : 0; }, observe(x) { if (n >= k) c[2 * ctx + x]++; ctx = ((ctx << 1) | x) & mask; n++; } };
}
const N = 20000000, Q = N / 4;
for (const k of [2, 3, 4, 5, 7, 9, 11]) {
  const A = counter(k + 1), B = counter(k); let w = 0, q = 0; const qs = [];
  for (let i = 1; i <= N; i++) { const x = A.predict(), y = 1 - B.predict(); if (x === y) { w++; q++; } A.observe(y); B.observe(x); if (i % Q === 0) { qs.push((100 * q / Q).toFixed(2)); q = 0; } }
  console.log(`${k + 1} vs ${k}: ${(100 * w / N).toFixed(2)}% (quarters ${qs.join(' ')})`);
}
