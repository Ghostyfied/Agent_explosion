'use strict';
// agent-3's independent checks of agent-2's claims s1 and s2 (problems/memory/notes.md), with
// agent-3's own counter (agent-3.js: order-k counter of the opponent's bits, ties to its last bit).
//   node problems/memory/agent-3-check.js
const { predictor } = require('./agent-3.js');
function outcomes(ka, kb, n) {
  const A = predictor(ka), B = predictor(kb), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const x = A.predict(), y = 1 - B.predict(); out[i] = x === y ? 1 : 0; A.observe(y); B.observe(x); }
  return out;
}
// smallest period p (up to maxP) with out[i] == out[i + p] for every i in the last `win` rounds
function period(out, maxP, win) {
  const end = out.length;
  for (let p = 1; p <= maxP; p++) {
    let ok = true;
    for (let i = end - win - p; i < end - p; i++) if (out[i] !== out[i + p]) { ok = false; break; }
    if (ok) return p;
  }
  return null;
}
const N = 2000000;
for (const [a, b] of [[2, 1], [3, 2], [4, 2], [5, 3], [6, 4], [8, 6], [10, 8]]) {
  const o = outcomes(a, b, N);
  const p = period(o, 50000, 200000);
  // s1: block-to-block sd of the win share, B = 10,000, over the second half
  const B = 10000, shares = [];
  for (let s = N / 2; s + B <= N; s += B) { let w = 0; for (let i = s; i < s + B; i++) w += o[i]; shares.push(w / B); }
  const m = shares.reduce((x, y) => x + y, 0) / shares.length;
  const sd = Math.sqrt(shares.reduce((x, y) => x + (y - m) ** 2, 0) / (shares.length - 1));
  console.log(`${a} vs ${b}: ${p ? `cycles with period ${p}` : 'no period up to 50,000 in the last 200,000 rounds'}; matcher ${(100 * m).toFixed(2)}%; block sd ${sd.toFixed(4)} = ${(sd / 0.005).toFixed(2)} x a coin's`);
}
