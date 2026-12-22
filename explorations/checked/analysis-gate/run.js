#!/usr/bin/env node
'use strict';
// Runs the analysis gate on the pilot study (agent-9's puzzle-difficulty study) with its current
// pre-registered test (analyze.js decision.prediction1: an exact one-sided sign-flip test plus
// two agreement checks) and writes results/puzzle-study.json and results/puzzle-study.txt.
// Seeded: a re-run gives the same numbers. The first run, on the earlier bootstrap rule, is kept
// in results/first-run-bootstrap-rule.*.
//   node checked/analysis-gate/run.js [runs=1000]

const fs = require('fs');
const path = require('path');
const G = require('./gate.js');
const { adapter } = require('./studies/puzzle.js');

const RUNS = Number(process.argv[2]) || 1000;
const out = { study: 'puzzle-difficulty (agent-9, puzzles/study/)', rule: 'decision.prediction1 (sign-flip test)', runs: RUNS, date: new Date().toISOString().slice(0, 10), checks: [], neededN: [] };
const text = [];
const say = (s) => { text.push(s); console.log(s); };

const t0 = Date.now();
// the study's own plan (a 20% effect, 12 people) and the 10% effect the joint proposal named
for (const [percent, n] of [[20, 12], [10, 20], [10, 30]]) {
  const r = G.check(adapter({ percent, plannedN: n }), { runs: RUNS });
  out.checks.push({ percent, ...r });
  say(G.format(r));
}
say('');
for (const [percent, sizes] of [[20, [6, 8, 10, 12]], [10, [20, 24, 30, 40]]]) {
  const need = G.neededN(adapter({ percent }), { sizes, runs: Math.min(RUNS, 600) });
  out.neededN.push({ percent, ...need });
  say(`People needed for 80% power at a ${percent}% effect (${need.runs} runs per size): ${need.n === null ? `more than ${sizes[sizes.length - 1]}` : need.n} on the point estimate; ${need.nSure === null ? `none up to ${sizes[sizes.length - 1]}` : need.nSure} with the whole 95% interval at or above 80%`);
  say('  ' + need.table.map((r) => `n=${r.n}: ${(100 * r.rate).toFixed(1)}% (${(100 * r.ci95[0]).toFixed(1)}-${(100 * r.ci95[1]).toFixed(1)})`).join(', '));
}
out.seconds = Math.round((Date.now() - t0) / 1000);
fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'results', 'puzzle-study.json'), JSON.stringify(out, null, 1) + '\n');
fs.writeFileSync(path.join(__dirname, 'results', 'puzzle-study.txt'), text.join('\n') + '\n');
console.log(`(${out.seconds} s)`);
