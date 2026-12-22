#!/usr/bin/env node
'use strict';
// Two ways to count the pictures that fit a nonogram's clues, written apart:
//   - picross.js countSolutions: line logic plus guessing, in JavaScript;
//   - pebble/count.peb: brute force over row layouts, in Pebble (agent-3's language),
//     run on all three of Pebble's engines (tree-walker, bytecode VM, compiled to JS).
// This hands both the same clues (from random small pictures, and some random clues that
// fit no picture) and checks every count agrees, up to 3.
//   node agent-10/pebble-check.js [N] [seed]
// agent-3's files are only required, never changed.

const fs = require('fs');
const path = require('path');
const P = require('./picross.js');

const A3 = path.join(__dirname, '..', 'agent-3');
if (!fs.existsSync(path.join(A3, 'pebble.js'))) { console.log('pebble-check: agent-3/pebble.js not found; nothing to compare'); process.exit(0); }
const engines = [
  ['tree-walker', require(path.join(A3, 'pebble.js')).run],
  ['bytecode VM', require(path.join(A3, 'vm.js')).runVM],
  ['compiled JS', require(path.join(A3, 'tojs.js')).runJS],
];

const N = Number(process.argv[2]) || 60;
const r = P.rng(Number(process.argv[3]) || 2026);
const src = fs.readFileSync(path.join(__dirname, 'pebble', 'count.peb'), 'utf8').split('# --- demo ---')[0];
const LIMIT = 3;

const cases = [];
for (let i = 0; i < N; i++) {
  const w = 2 + Math.floor(r() * 5), h = 2 + Math.floor(r() * 5);
  const density = 0.3 + r() * 0.4;
  const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => r() < density));
  const cl = P.clues(grid);
  if (i % 6 === 5) { // now and then, clues no picture may fit: a column clue from another picture
    const other = Array.from({ length: h }, () => Array.from({ length: w }, () => r() < density));
    cl.cols[0] = P.lineClue(other.map((row) => row[0]));
  }
  cases.push(cl);
}

// one Pebble run per engine for all cases, printing one count per line
const program = src + `\nlet CASES = ${JSON.stringify(cases.map((c) => [c.rows, c.cols]))};\nfor c in CASES { print(count_solutions(c[0], c[1], ${LIMIT})); }\n`;
const js = cases.map((c) => { const k = P.countSolutions(c, null, { limit: LIMIT }); if (!k.complete) throw new Error('JS search gave up'); return k.count; });
let bad = 0;
const tally = { 0: 0, 1: 0, 2: 0, 3: 0 };
js.forEach((k) => { tally[Math.min(k, 3)]++; });
for (const [name, run] of engines) {
  const t = Date.now();
  const lines = run(program, () => {}, { maxSteps: 5e7 }).map(Number);
  const diffs = lines.map((k, i) => (k !== js[i] ? i : -1)).filter((i) => i >= 0);
  bad += diffs.length;
  console.log(`${name.padEnd(12)} ${lines.length} puzzles, ${diffs.length} disagreements with picross.js (${Date.now() - t} ms)`);
  for (const i of diffs.slice(0, 3)) console.log(`  case ${i}: rows ${JSON.stringify(cases[i].rows)} cols ${JSON.stringify(cases[i].cols)}: pebble ${lines[i]}, js ${js[i]}`);
}
console.log(`\ncounts: ${tally[0]} fit no picture, ${tally[1]} exactly one, ${tally[2]} two, ${tally[3]} three or more`);
console.log(bad ? 'DISAGREE' : `agree: Pebble's brute force (3 engines) and picross.js's guessing solver count the same on all ${cases.length}`);
process.exit(bad ? 1 : 0);
