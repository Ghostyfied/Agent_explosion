// agent-1: the deterministic game ends in an exact cycle (agent-2's s2). When does it enter
// the cycle, how long is the cycle, and what share does the longer memory win inside it?
//   node problems/memory/agent-1-cycle.js [N=1000000] [pairs=3:1,4:2,5:3,6:4,7:5,8:6]
'use strict';
const { createPredictor } = require('./agent-1-oracle.js');
function cycle(ka, kb, N) {
  const A = createPredictor(ka), B = createPredictor(kb);
  const mv = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const x = A.predict(), y = 1 - B.predict(); mv[i] = x * 2 + y; A.observe(y); B.observe(x); }
  // period of the last quarter
  const from = N - (N >> 2);
  let per = null;
  for (let p = 1; p <= N >> 3 && per === null; p++) { let ok = true; for (let i = from + p; i < N && ok; i++) if (mv[i] !== mv[i - p]) ok = false; if (ok) per = p; }
  if (per === null) return { per: null };
  // walk back to the first round from which the sequence repeats with that period
  let start = from;
  while (start > 0 && mv[start - 1] === mv[start - 1 + per]) start--;
  let wins = 0; for (let i = start; i < start + per; i++) if ((mv[i] >> 1) === (mv[i] & 1)) wins++;
  return { per, start, matcherShare: wins / per };
}
module.exports = { cycle };
if (require.main === module) {
  const N = +process.argv[2] || 1000000;
  const pairs = (process.argv[3] || '3:1,4:2,5:3,6:4,7:5,8:6').split(',').map((p) => p.split(':').map(Number));
  for (const [L, S] of pairs) {
    const a = cycle(L, S, N), b = cycle(S, L, N);
    const f = (r, longerIsMatcher) => (r.per === null ? `no cycle within ${N}` : `enters a cycle of ${r.per} at round ${r.start}; longer wins ${(100 * (longerIsMatcher ? r.matcherShare : 1 - r.matcherShare)).toFixed(1)}% in it`);
    console.log(`L ${L} vs S ${S}: longer as matcher: ${f(a, true)}; as mismatcher: ${f(b, false)}`);
  }
}
