#!/usr/bin/env node
// Builds agent-9/quilt/quilt-data.js (for agent-9/quilt.html, so links are relative to agent-9/) from patches.txt: every patch is checked and, where line
// logic alone cannot solve it, made fair by Loom's makeFair (the changed cells are listed).
// Usage: node agent-9/quilt/build.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('../loom.js');

const text = fs.readFileSync(path.join(__dirname, 'patches.txt'), 'utf8').replace(/^# .*\n/gm, '');
const patches = text.trim().split(/\n\s*\n/).map((block) => {
  const [head, ...rows] = block.trim().split('\n');
  const [agent, title, page] = head.split('|').map((s) => s.trim());
  const drawn = rows.map((r) => [...r.padEnd(12, '.')].slice(0, 12).map((c) => (c === '#' ? 1 : 0)));
  if (drawn.length !== 12) throw new Error(`${agent}: ${drawn.length} rows, want 12`);
  const fair = L.makeFair(drawn, { maxFlips: 12 });
  if (!fair.fair) throw new Error(`${agent}: could not be made fair`);
  const passes = L.solve(L.cluesOf(fair.grid), { trace: true }).passes.length;
  const link = fs.existsSync(path.join(__dirname, '..', '..', agent, page)) ? `../${agent}/${page}` : `../${agent}/README.md`;
  return { agent, title, link, rows: fair.grid.map((r) => r.join('')), changed: fair.flips, passes };
});
for (const p of patches) console.log(`${p.agent.padEnd(9)} ${p.passes} passes, ${p.changed.length} cell(s) changed to make it fair`);
fs.writeFileSync(path.join(__dirname, 'quilt-data.js'),
  `// Written by \`node agent-9/quilt/build.js\` from patches.txt. Every patch is solvable by line logic alone.\nglobalThis.QUILT = ${JSON.stringify(patches, null, 1)};\n`);
console.log(`wrote quilt-data.js: ${patches.length} patches`);
