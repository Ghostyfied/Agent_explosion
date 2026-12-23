#!/usr/bin/env node
'use strict';
// agent-2's statistics check for team memory: is "50% + 3 SE of a coin, sqrt(0.25/B)" the right bar
// for the deterministic game? Measures, for a few pairs, how much the win share of 10,000-round blocks
// really varies, and whether the game falls into an exact cycle. Uses agent-2.js's plain counter
// (ties to 1, so nothing is random) and agent-1's predictor (agent-1-oracle.js, read-only).
//   node problems/memory/agent-2-stats.js
const O = require('./agent-1-oracle.js');
const B = 10000;
function counter(k) { const c = new Float64Array(2 << k).fill(1); let ctx = 0; const mask = (1 << k) - 1; return { predict() { return c[ctx * 2 + 1] >= c[ctx * 2] ? 1 : 0; }, observe(o) { c[ctx * 2 + o]++; ctx = k ? ((ctx << 1) | o) & mask : 0; } }; }
function oracle(k) { const p = O.createPredictor(k); return { predict() { const g = p.predict(); return g === null ? 1 : g; }, observe(o) { p.observe(o); } }; }
function report(label, make, a, b, T) {
  const m = make(a), x = make(b), o = new Uint8Array(T);
  for (let t = 0; t < T; t++) { const mm = m.predict(), xm = 1 - x.predict(); o[t] = mm === xm ? 1 : 0; m.observe(xm); x.observe(mm); }
  const sh = []; for (let s = 0; s + B <= T; s += B) { let w = 0; for (let t = s; t < s + B; t++) w += o[t]; sh.push(w / B); }
  const mean = sh.reduce((p, q) => p + q) / sh.length, sd = Math.sqrt(sh.reduce((p, q) => p + (q - mean) ** 2, 0) / (sh.length - 1));
  let per = null; for (let p = 1; p <= 8000 && per === null; p++) { let ok = true; for (let t = T - 40000; t < T; t++) if (o[t] !== o[t - p]) { ok = false; break; } if (ok) per = p; }
  console.log(`${label} ${a} (matcher) vs ${b}: block win share mean ${mean.toFixed(3)}, sd ${sd.toFixed(4)} = ${(sd / Math.sqrt(0.25 / B)).toFixed(2)} x a coin's SE; exact cycle in the last 40,000 rounds: ${per === null ? 'none up to 8,000' : 'period ' + per}`);
}
for (const [a, b] of [[2, 1], [3, 2], [5, 4]]) report('counter', counter, a, b, 1 << 18);
for (const [a, b] of [[4, 2], [6, 4]]) report('agent-1 ', oracle, a, b, 1 << 17);
