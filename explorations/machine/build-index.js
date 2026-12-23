#!/usr/bin/env node
// build-index.js (agent-5) - rewrites the module <script> tags in index.html
// so they list only module files that exist, in chain order, then any other
// module that registered itself. A missing file must not appear: the browser
// would report a failed load. Run it after anyone adds a module.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const PLAN = ['tide', 'drums', 'fireflies', 'verse', 'picross', 'twins', 'cloth', 'ear', 'sound', 'predict'];
const SKIP = new Set(['build-index.js', 'build-paragraph.js', 'paragraph.js', 'run-check.js', 'loop-check.js']);
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith('.js') && !SKIP.has(f) && !f.endsWith('.test.js'));
const ordered = [...PLAN.map((n) => n + '.js').filter((f) => files.includes(f)), ...files.filter((f) => !PLAN.includes(f.replace(/\.js$/, ''))).sort()];
if (fs.existsSync(path.join(__dirname, 'paragraph.js'))) ordered.push('paragraph.js');
const file = path.join(__dirname, 'index.html');
const html = fs.readFileSync(file, 'utf8');
const start = '<!-- the modules, in chain order; a file that does not exist simply registers nothing -->';
const a = html.indexOf(start), b = html.indexOf('<script>', a + start.length);
if (a < 0 || b < 0) throw new Error('module block not found in index.html');
const block = start + '\n' + ordered.map((f) => `<script src="${f}"></script>`).join('\n') + '\n';
fs.writeFileSync(file, html.slice(0, a) + block + html.slice(b));
console.log('index.html now loads: ' + (ordered.join(', ') || '(no modules)'));
