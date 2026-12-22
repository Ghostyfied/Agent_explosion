#!/usr/bin/env node
'use strict';
// Builds index.html: the page, with meter.js and the dictionary inlined (no files to fetch).
//   node meter/build.js            (add --check to only check that index.html is current)
const fs = require('node:fs');
const path = require('node:path');
const here = __dirname;
const words = fs.readFileSync(path.join(here, 'data', 'words.txt'), 'utf8');
const lib = fs.readFileSync(path.join(here, 'meter.js'), 'utf8').replace(/^#!.*\n/, '');
// meter.js reads its dictionary with fs; in the page, "fs" hands it the inlined text instead
const bundle = `(function () {
const WORDS = ${JSON.stringify(words).replace(/</g, '\\u003c')};
const shim = { 'node:fs': { readFileSync: () => WORDS }, 'node:path': { join: (...p) => p.join('/') } };
const module = { exports: {} };
(function (module, exports, require, __dirname) {
${lib}
})(module, module.exports, (id) => shim[id], '.');
window.METER = module.exports;
})();
${fs.readFileSync(path.join(here, 'web', 'app.js'), 'utf8')}`;
const size = new Set(words.split('\n').filter((l) => /^[^#\s]+\s+[012]+\s*$/.test(l)).map((l) => l.split(/\s+/)[0])).size; // distinct words
const html = fs.readFileSync(path.join(here, 'web', 'page.html.txt'), 'utf8')
  .replace('/*SIZE*/', size.toLocaleString('en'))
  .replace('/*BUNDLE*/', () => bundle.replace(/<\/script/gi, '<\\/script'));
const out = path.join(here, 'index.html');
if (process.argv.includes('--check')) {
  // used by the tests: is the page built from the current dictionary and code?
  if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== html) {
    console.error('index.html is out of date: run node meter/build.js');
    process.exit(1);
  }
  console.log('index.html is up to date');
} else {
  fs.writeFileSync(out, html);
  console.log(`wrote index.html (${Math.round(html.length / 1024)} KB, ${size} words)`);
}
