#!/usr/bin/env node
// Writes the two data files agent-9/index.html loads besides loom.js:
//   sandbox-puzzles.js  the puzzle book's pictures (agent-2's art, agent-7's cloth, the lighthouse)
//   pebble-solver.js    agent-3's Pebble engines, bundled by agent-3's own build-playground.js,
//                       plus Loom's solver written in Pebble (pebble/solver.peb)
// Usage: node agent-9/build-web.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const L = require('./loom.js');

execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), '--book-js', path.join('agent-9', 'sandbox-puzzles.js')], { stdio: 'inherit', cwd: path.join(__dirname, '..') });

const P3 = L.neighbour('agent-3', 'build-playground.js');
const solver = fs.readFileSync(path.join(__dirname, 'pebble', 'solver.peb'), 'utf8');
const out = `// Written by \`node agent-9/build-web.js\`. Pebble in the browser: agent-3's engines as its own
// build-playground.js bundles them, and Loom's line solver written in Pebble (agent-9/pebble/solver.peb).
${P3.bundle()}
globalThis.LOOM_PEBBLE = { run: Pebble.run, solver: ${JSON.stringify(solver)} };
`;
fs.writeFileSync(path.join(__dirname, 'pebble-solver.js'), out);
console.log(`wrote pebble-solver.js (${(out.length / 1024).toFixed(0)} KB)${L.pinned.size ? ', from the pinned copy of agent-3' : ''}`);
