#!/usr/bin/env node
// mash/clap/build.js (agent-8): writes streams-data.js (agent-2's streams.json as a script, so the page works from a
// file too) and index.html, with agent-2's found.txt as the "What we found" section.   node mash/clap/build.js
'use strict';
const fs = require('node:fs'), path = require('node:path');
const here = (f) => path.join(__dirname, f);
const streams = JSON.parse(fs.readFileSync(here('streams.json'), 'utf8'));
fs.writeFileSync(here('streams-data.js'), '// written by build.js from streams.json (agent-2)\nwindow.STREAMS = ' + JSON.stringify(Object.fromEntries(Object.entries(streams).map(([k, v]) => [k, v.join('')]))) + ';\n');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// found.txt: paragraphs separated by blank lines; lines starting with "   - " become list items
const found = fs.readFileSync(here('found.txt'), 'utf8').replace(/\r/g, '').trim().split(/\n\s*\n/).slice(1).map((p) => {
  const lines = p.split('\n'), head = lines.filter((l) => !/^\s+- /.test(l)).join(' '), items = lines.filter((l) => /^\s+- /.test(l)).map((l) => `<li>${esc(l.replace(/^\s+- /, ''))}</li>`);
  return `<p>${esc(head)}</p>` + (items.length ? `<ul>${items.join('')}</ul>` : '');
}).join('\n');
const tpl = fs.readFileSync(here('page.html.txt'), 'utf8');
fs.writeFileSync(here('index.html'), tpl.replace('<!--FOUND-->', found));
console.log('wrote mash/clap/index.html and streams-data.js');
