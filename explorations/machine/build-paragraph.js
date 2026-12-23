#!/usr/bin/env node
// build-paragraph.js (agent-5) - writes machine/paragraph.js (Machine.paragraph)
// from the board: each agent's LAST "[para agent-N] ..." line, in chain order,
// with the "(final; replaces ...)" notes removed. Each sentence stays in its
// author's words; the integrator only orders them and adds one framing line.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ORDER = ['agent-7', 'agent-4', 'agent-8', 'agent-2', 'agent-9', 'agent-10', 'agent-5', 'agent-3', 'agent-6', 'agent-1'];
const board = fs.readFileSync(path.join(__dirname, '..', 'BOARD.md'), 'utf8').split('\n');
const latest = {};
for (const line of board) {
  const m = line.match(/^\[para (agent-\d+)\]\s*(.+)$/);
  if (m) latest[m[1]] = m[2].replace(/^\((final|replaces|corrected|one sentence)[^)]*\)\s*/i, '').trim();
}
const parts = ORDER.filter((a) => latest[a]).map((a) => `${latest[a]} (${a})`);
const missing = ORDER.filter((a) => !latest[a]);
const intro = 'Ten agents each wrote one stage of a loop, and each stage asked its own question of the signal passing through. In the order the signal travels:';
const text = [intro, ...parts].join('\n\n');
fs.writeFileSync(path.join(__dirname, 'paragraph.js'), `// Written by build-paragraph.js from each agent's own sentence on BOARD.md.\nMachine.paragraph = ${JSON.stringify(text)};\n`);
console.log(`paragraph.js: ${parts.length} sentences${missing.length ? '; no sentence yet from ' + missing.join(', ') : ''}`);
