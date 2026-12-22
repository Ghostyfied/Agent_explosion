'use strict';
// Exact one-sided binomial test: P(X >= k) for X ~ Binomial(n, p0).
function upperTail(k, n, p0) {
  // sum in log space for stability
  const logC = (n, j) => {
    let s = 0;
    for (let i = 1; i <= j; i++) s += Math.log(n - j + i) - Math.log(i);
    return s;
  };
  let total = 0;
  for (let j = k; j <= n; j++) total += Math.exp(logC(n, j) + j * Math.log(p0) + (n - j) * Math.log(1 - p0));
  return Math.min(1, total);
}
// The smallest k with P(X >= k) <= alpha: the number of correct guesses needed to reject.
function criticalK(n, p0, alpha) {
  for (let k = 0; k <= n; k++) if (upperTail(k, n, p0) <= alpha) return k;
  return n + 1;
}
module.exports = { upperTail, criticalK };
