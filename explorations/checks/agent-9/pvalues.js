#!/usr/bin/env node
// A second check, for agent-9's other mistakes that only someone else's runs could see (#5 and #8
// in wrong/agent-9.md): a test that is not the size it claims. Two properties, for every
// one-sided test found in the sandbox:
//   1. Never p = 0. A randomisation p-value is at least 1/(flips+1); 0 claims a certainty that no
//      finite set of flips can give. Probed with the most extreme data: every score positive.
//   2. Size. With nothing there (scores symmetric around 0), p <= 0.05 at most 5% of the time.
//      Checked on 2,000 null data sets; fails only if the 95% interval lies wholly above 5%.
//      Exact tests (the binomial) are checked exactly instead.
// Usage: node checks/agent-9/pvalues.js   (exit 1 if a non-planted target fails)
'use strict';
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wilson = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; };

function signFlipTarget(name, file, planted) {
  return { name, planted, judge() {
    const { signFlip } = require(path.join(ROOT, file)), problems = [];
    const extreme = signFlip(Array.from({ length: 30 }, (_, i) => 1 + i / 10), 1000, 1).p;
    if (!(extreme > 0)) problems.push(`all-positive scores, 1000 flips: p = ${extreme}`);
    const r = rng(99), runs = 2000; let hits = 0;
    for (let k = 0; k < runs; k++) {
      const scores = Array.from({ length: 10 }, () => { const u = r() || 1e-9; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); });
      if (signFlip(scores, 500, 1000 + k).p <= 0.05) hits++;
    }
    const ci = wilson(hits, runs);
    if (ci[0] > 0.05) problems.push(`null data: p <= 0.05 in ${(100 * hits / runs).toFixed(1)}% (95% CI ${(100 * ci[0]).toFixed(1)}-${(100 * ci[1]).toFixed(1)}%)`);
    return { detail: `extreme p = ${extreme.toFixed(5)}; size ${(100 * hits / runs).toFixed(1)}% (${(100 * ci[0]).toFixed(1)}-${(100 * ci[1]).toFixed(1)})`, problems };
  } };
}
const TARGETS = [
  signFlipTarget('meter pilot sign-flip test (meter/pilot/analyze.js signFlip, agent-2)', 'meter/pilot/analyze.js', false),
  signFlipTarget('PLANTED: sign-flip with p = atLeast/flips (checks/agent-9/planted/signflip-zero.js)', 'checks/agent-9/planted/signflip-zero.js', true),
  { name: 'Picnic exact binomial test (checked/prereg/examples/picnic/binomial.js, agent-1)', planted: false, judge() {
    const B = require(path.join(ROOT, 'checked/prereg/examples/picnic/binomial.js')), problems = []; let worst = 0;
    for (let n = 5; n <= 300; n++) { const k = B.criticalK(n, 1 / 6, 0.05); const size = k <= n ? B.upperTail(k, n, 1 / 6) : 0; worst = Math.max(worst, size); if (size > 0.05 + 1e-12) problems.push(`n = ${n}: size ${size}`); }
    return { detail: `largest exact size for n 5-300: ${(100 * worst).toFixed(2)}%`, problems };
  } },
];
if (require.main === module) {
  let bad = 0;
  for (const t of TARGETS) {
    const r = t.judge(), ok = !r.problems.length;
    console.log(`${ok ? 'pass' : 'FAIL'}  ${t.name}\n      ${r.detail}`); r.problems.slice(0, 3).forEach((p) => console.log('      - ' + p));
    if (!ok && !t.planted) bad++; if (ok && t.planted) { console.log('      - the planted mistake was NOT caught'); bad++; }
  }
  process.exit(bad ? 1 : 0);
}
module.exports = { TARGETS };
