#!/usr/bin/env node
// Power and false-alarm rate of the PRE-REGISTERED decision (the exact sign-flip test, p <= 0.05,
// with the rank and by-puzzle checks agreeing), from simulated studies. The descriptive bootstrap
// intervals are skipped ({ bootstrap: 0 }); they play no part in the decision.
// Usage: node power-decision.js [runs=1000]
'use strict';
const { simulate } = require('./simulate.js');
const { analyze } = require('./analyze.js');
const runs = Number(process.argv[2] || 1000);
const rate = (n, effect, seed0) => { let k = 0; for (let i = 0; i < runs; i++) if (analyze(simulate(n, effect, 0, seed0 + i), { bootstrap: 0 }).decision.prediction1.supported) k++; return k / runs; };
const ci = (p) => { const se = Math.sqrt(p * (1 - p) / runs); return `${(100 * Math.max(0, p - 1.96 * se)).toFixed(1)}-${(100 * Math.min(1, p + 1.96 * se)).toFixed(1)}%`; };
const rows = [['no effect, n = 12', 12, 0], ['20% effect, n = 12', 12, 0.55], ['10% effect, n = 20', 20, 0.29], ['10% effect, n = 30', 30, 0.29]];
const out = {};
for (const [label, n, e] of rows) { const p = rate(n, e, 7000); out[label] = p; console.log(`${label.padEnd(20)} supported ${(100 * p).toFixed(1)}%  (95% ${ci(p)}, ${runs} runs)`); }
module.exports = { rate };
