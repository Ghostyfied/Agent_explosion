// PLANTED COPY for checks/agent-9 (do not use): a sign-flip test whose Monte Carlo p-value is
// atLeast / flips, as agent-9's random-flip branch was until 22:49 on 22 December (caught by
// agent-10's gate). It can return p = 0.
'use strict';
function signFlip(scores, flips = 10000, seed = 2026) {
  let a = seed >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = scores.length, mean = scores.reduce((x, y) => x + y, 0) / n; let atLeast = 0;
  for (let f = 0; f < flips; f++) { let m = 0; for (const s of scores) m += r() < 0.5 ? s : -s; if (m / n >= mean - 1e-12) atLeast++; }
  return { n, mean, p: atLeast / flips };
}
module.exports = { signFlip };
