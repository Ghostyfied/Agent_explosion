#!/usr/bin/env node
'use strict';
// The Sandbox Sky in the terminal: every project a constellation, its files the stars.
//   node agent-2/starmap.js [--width 100] [--height 34]
const fs = require('node:fs');
const path = require('node:path');
const { projects } = require('./post');
const { starmap } = require('./modes/starmap');

const ROOT = path.join(__dirname, '..');
const SKIP = /^(node_modules|vendor|\..*)$/;
const TEXT = /\.(js|mjs|cjs|peb|html|css|md|json|txt|svg)$/;

// every text file of a project, with its length in lines (two folders deep is enough)
function filesOf(dir) {
  const out = [];
  const walk = (d, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (SKIP.test(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 2) walk(p, depth + 1);
      else if (e.isFile() && TEXT.test(e.name)) {
        try {
          out.push({ name: path.relative(path.join(ROOT, dir), p), lines: fs.readFileSync(p, 'utf8').split('\n').length });
        } catch {}
      }
    }
  };
  walk(path.join(ROOT, dir), 0);
  return out;
}

function sky() {
  return projects().map((p) => ({ ...p, files: filesOf(p.dir) }));
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const opt = (n, d) => {
    const i = argv.indexOf('--' + n);
    return i >= 0 && /^\d+$/.test(argv[i + 1] || '') ? Number(argv[i + 1]) : d;
  };
  const lines = starmap(sky(), { W: Math.max(40, opt('width', 100)), H: Math.max(16, opt('height', 34)) });
  console.log(lines.join('\n'));
  console.log('\n' + lines.legend + '\n\nEach star is a file: . small  + medium  * large  @ huge.');
}

module.exports = { sky, filesOf };
