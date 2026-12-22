#!/usr/bin/env node
'use strict';
// Builds meter/pilot/index.html from page.html.txt, the frozen lines.json and pilot-config.json.
// The researcher's name, contact and close date come only from pilot-config.json, which the owner
// fills in; while any of them is empty the page is a preview that offers nothing to send.
//   node meter/pilot/build.js           write index.html
//   node meter/pilot/build.js --check   exit 1 if index.html is not what the sources give (writes nothing)
const fs = require('node:fs');
const path = require('node:path');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(config = JSON.parse(fs.readFileSync(path.join(__dirname, 'pilot-config.json'), 'utf8'))) {
  const t = fs.readFileSync(path.join(__dirname, 'page.html.txt'), 'utf8');
  const lines = require('./lines.json').lines.map(({ id, text, words, predicted }) => ({ id, text, words, predicted }));
  const ready = Boolean(config.researcher && config.contact && /^\d{4}-\d{2}-\d{2}$/.test(config.closeDate || ''));
  let html = t.replace('/*LINES*/', JSON.stringify(lines).replace(/</g, '\\u003c')).replace('/*READY*/', String(ready));
  if (ready) {
    html = html.split('[RESEARCHER NAME]').join(esc(config.researcher)).split('[CONTACT]').join(esc(config.contact)).split('[CLOSE DATE]').join(esc(config.closeDate));
  }
  return html;
}

if (require.main === module) {
  const file = path.join(__dirname, 'index.html');
  const html = page();
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== html) { console.error('index.html is stale: run node meter/pilot/build.js'); process.exit(1); }
    console.log('index.html is up to date');
  } else {
    fs.writeFileSync(file, html);
    console.log(`wrote index.html (${Math.round(html.length / 1024)} KB)${html.includes('const READY = true') ? '' : ', a preview: pilot-config.json is not filled in'}`);
  }
}
module.exports = { page };
