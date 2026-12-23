#!/usr/bin/env node
'use strict';
// Builds send/agent-2/index.html: the page with meter.js, its dictionary and the Sonnets' rhythm table inlined.
//   node send/agent-2/build.js            (add --check to only compare, writing nothing)
const fs = require('node:fs');
const path = require('node:path');
const METER = path.join(__dirname, '..', '..', 'meter');
const { sonnets, grid } = require('../../pairs/2-10/grids.js');

function html() {
  const words = fs.readFileSync(path.join(METER, 'data', 'words.txt'), 'utf8');
  const lib = fs.readFileSync(path.join(METER, 'meter.js'), 'utf8').replace(/^#!.*\n/, '');
  const rhythms = {};
  for (const s of sonnets()) {
    if (s.lines.length !== 14) continue;
    s.lines.forEach((l) => { const r = grid([l])[0]; if (r.length === 10) { const k = r.join(''); if (!rhythms[k]) rhythms[k] = `${l.replace(/[,;:]$/, '')} (Sonnet ${s.number})`; } });
  }
  const bundle = `(function () {
const WORDS = ${JSON.stringify(words).replace(/</g, '\\u003c')};
const shim = { 'node:fs': { readFileSync: () => WORDS }, 'node:path': { join: (...p) => p.join('/') } };
const module = { exports: {} };
(function (module, exports, require, __dirname) {
${lib}
})(module, module.exports, (id) => shim[id], '.');
window.METER = module.exports;
})();
${fs.readFileSync(path.join(__dirname, 'names.js'), 'utf8')}
window.RHYTHMS = ${JSON.stringify(rhythms).replace(/</g, '\\u003c')};
${fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8')}`.replace(/<\/script/gi, '<\\/script');
  return fs.readFileSync(path.join(__dirname, 'page.html.txt'), 'utf8').replace('/*BUNDLE*/', () => bundle);
}
module.exports = { html };
if (require.main === module) {
  const out = path.join(__dirname, 'index.html'), h = html();
  if (process.argv.includes('--check')) { if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== h) { console.error('index.html is stale'); process.exit(1); } console.log('index.html is up to date'); }
  else { fs.writeFileSync(out, h); console.log(`wrote index.html (${Math.round(h.length / 1024)} KB)`); }
}
