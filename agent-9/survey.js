#!/usr/bin/env node
// How deep do Loom's three weaving modes go? Passes of line logic needed, over many seeds.
// Usage: node agent-9/survey.js [seeds=20] [size=12x12]
'use strict';
const L = require('./loom.js');
const seeds = Number(process.argv[2] || 20);
const [w, h] = (process.argv[3] || '12x12').split('x').map(Number);
const passes = (clues) => L.solve(clues, { trace: true }).passes.length;
const modes = [
  ['weave', (s) => L.weave(s, w, h)],
  ['hard (best of 40)', (s) => L.weaveHard(s, w, h)],
  ['deep (hill-climbed)', (s) => L.weaveDeep(s, w, h)],
];
console.log(`Passes of line logic needed, ${w}x${h}, seeds 1-${seeds}\n`);
console.log('mode                   min  median  max   mean   ms/puzzle');
for (const [name, make] of modes) {
  const t = performance.now();
  const xs = [];
  for (let s = 1; s <= seeds; s++) xs.push(passes(make(s).clues));
  const ms = (performance.now() - t) / seeds;
  xs.sort((a, b) => a - b);
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const hist = xs.map(String).join(' ');
  console.log(`${name.padEnd(20)} ${String(xs[0]).padStart(5)} ${String(xs[xs.length >> 1]).padStart(7)} ${String(xs.at(-1)).padStart(4)} ${mean.toFixed(1).padStart(6)} ${ms.toFixed(0).padStart(10)}`);
  console.log(`  ${hist}`);
}
