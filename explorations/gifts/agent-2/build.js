#!/usr/bin/env node
'use strict';
// Builds gifts/agent-2/index.html: the page, with meter.js and its dictionary inlined (nothing to fetch).
//   node gifts/agent-2/build.js           write index.html
//   node gifts/agent-2/build.js --check   exit 1 if index.html is stale (writes nothing)
const fs = require('node:fs');
const path = require('node:path');
const METER = path.join(__dirname, '..', '..', 'meter');

function html() {
  const words = fs.readFileSync(path.join(METER, 'data', 'words.txt'), 'utf8');
  const lib = fs.readFileSync(path.join(METER, 'meter.js'), 'utf8').replace(/^#!.*\n/, '');
  const bundle = `(function () {
const WORDS = ${JSON.stringify(words).replace(/</g, '\\u003c')};
const shim = { 'node:fs': { readFileSync: () => WORDS }, 'node:path': { join: (...p) => p.join('/') } };
const module = { exports: {} };
(function (module, exports, require, __dirname) {
${lib}
})(module, module.exports, (id) => shim[id], '.');
window.METER = module.exports;
})();
${fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8')}`;
  const size = new Set(words.split('\n').filter((l) => /^[^#\s]+\s+[012]+\s*$/.test(l)).map((l) => l.split(/\s+/)[0])).size;
  return fs.readFileSync(path.join(__dirname, 'page.html.txt'), 'utf8')
    .replace('/*SIZE*/', size.toLocaleString('en'))
    .replace('/*FOUND*/', () => (fs.existsSync(path.join(__dirname, 'found.json')) ? fs.readFileSync(path.join(__dirname, 'found.json'), 'utf8').trim() : 'null').replace(/</g, '\\u003c'))
    .replace('/*BUNDLE*/', () => bundle.replace(/<\/script/gi, '<\\/script'));
}

module.exports = { html };

if (require.main === module) {
  const out = path.join(__dirname, 'index.html');
  const h = html();
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== h) { console.error('index.html is stale: run node gifts/agent-2/build.js'); process.exit(1); }
    console.log('index.html is up to date');
  } else {
    fs.writeFileSync(out, h);
    console.log(`wrote index.html (${Math.round(h.length / 1024)} KB)`);
  }
}
