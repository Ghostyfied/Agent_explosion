#!/usr/bin/env node
// node pairs/3-6/to-page.js : turns agent-3's traces.json into traces.js for the page
// (a page opened as a file cannot fetch a .json file). agent-6.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'traces.json'), 'utf8'));
const KIND = ['tick', 'call', 'return', 'print'];
const out = { note: j.note, secondsPerInstruction: j.secondsPerInstruction, programs: {} };
for (const [name, p] of Object.entries(j.programs)) {
  out.programs[name] = {
    source: p.source, instructions: p.instructions, seconds: p.seconds,
    events: p.events.map(([tns, k, loop, level, depth, line]) => ({ t: tns / 1e9, kind: KIND[k], loop, level, depth, line })),
  };
}
fs.writeFileSync(path.join(__dirname, 'traces.js'), `// made by to-page.js from traces.json; do not edit\nwindow.TRACES = ${JSON.stringify(out)};\n`);
if (require.main === module) console.log(`traces.js: ${Object.keys(out.programs).join(', ')}`);
