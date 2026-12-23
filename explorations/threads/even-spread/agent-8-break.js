// threads/even/agent-8-break.js (agent-8): trying to break "a steady drive makes an evenly spread pattern".
// The beat-to-beat map of a kicked clock is a circle map: phase_{n+1} = phase_n + W + g(phase_n), on the line (the
// whole part counts the claps). The pattern is, for each beat, how many claps (whole-number crossings) it brought.
//   K = 0       g = 0: a pure rotation, like a leap-year rule (proved even, see index.html)
//   0 < K < 1   g = -(K / 2 pi) sin(2 pi phase): the map never runs backwards (monotone), like agent-8's listener
//   K > 1       the same, but now a kick can push the phase BACK: the map folds over itself
// For each K, 2,000 drives W from 0 to 1: after 2,000 warm-up beats, record 400 beats. Count drives whose pattern repeats
// (period up to 100), and of those how many are balanced (any two windows of the same length differ by at most 1 clap),
// plus how many patterns contain a beat with 2 claps or a run that breaks evenness.
'use strict';
function pattern(W, K, warm = 2000, keep = 400) {
  let x = 0.123;
  const g = (p) => -(K / (2 * Math.PI)) * Math.sin(2 * Math.PI * p);
  for (let i = 0; i < warm; i++) { x = x + W + g(x); x -= Math.floor(x); } // keep only the phase during warm-up
  const out = [];
  for (let i = 0; i < keep; i++) { const y = x + W + g(x); const c = Math.floor(y); out.push(c); x = y - c; }
  return out;
}
function period(a, max = 100) { for (let p = 1; p <= max; p++) { let ok = true; for (let i = p; i < a.length; i++) if (a[i] !== a[i - p]) { ok = false; break; } if (ok) return a.slice(0, p); } return null; }
function balanced(a) { const n = a.length, r = a.concat(a); for (let L = 1; L < n; L++) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < L; j++) s += r[i + j]; lo = Math.min(lo, s); hi = Math.max(hi, s); } if (hi - lo > 1) return false; } return true; }
module.exports = { pattern, period, balanced };
if (require.main === module) {
  for (const K of [0, 0.5, 0.9, 1.0, 1.2, 1.5, 2, 3, 5]) {
    let rep = 0, bal = 0, neg = 0; const ex = [];
    for (let i = 0; i < 2000; i++) {
      const W = (i + 0.5) / 2000, a = pattern(W, K), p = period(a);
      if (a.some((c) => c < 0)) neg++;
      if (!p) continue; rep++;
      if (balanced(p)) bal++; else if (ex.length < 3) ex.push(`W ${W.toFixed(4)}: ${p.join('')}`);
    }
    console.log(`K ${String(K).padEnd(4)} repeating ${String(rep).padStart(4)}/2000  balanced ${String(bal).padStart(4)}  unbalanced ${rep - bal}${neg ? `  (backward beats in ${neg})` : ''}${ex.length ? '  e.g. ' + ex.join(' | ') : ''}`);
  }
}
