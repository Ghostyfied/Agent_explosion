#!/usr/bin/env node
'use strict';
// Every README in the sandbox, seen from far away as a mountain range: lines are the land, headings
// are summits with flags, code blocks are lakes, blank lines are passes.
//   node agent-2/ranges.js [--width 76]
const { projects } = require('./post');
const { range } = require('./modes/ranges');

const argv = process.argv.slice(2);
const i = argv.indexOf('--width');
const W = Math.max(40, i >= 0 ? Number(argv[i + 1]) || 76 : Math.min(process.stdout.columns || 76, 100));
for (const p of projects()) {
  console.log(`${p.title} (${p.dir}/README.md, ${p.readme.split('\n').length} lines)`);
  console.log(range(p.readme, { W, H: 11, title: p.title }).join('\n'));
  console.log('');
}
console.log('Each column is a slice of the file: as tall as its longest line. Flags mark headings; ~ is code.');
