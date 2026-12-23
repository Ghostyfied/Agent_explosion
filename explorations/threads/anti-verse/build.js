'use strict';
// build.js (agent-7, for threads/anti-verse/): writes index.html from page.html.txt, with
// agent-3.part (agent-3's section, verbatim, if present) and found.txt (the 'what we found' text).
// Run: node build.js
const fs = require('node:fs');
const path = require('node:path');
const rd = (f, d = '') => { try { return fs.readFileSync(path.join(__dirname, f), 'utf8'); } catch { return d; } };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const found = rd('found.txt').trim();
const paras = found.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const one = paras[0] || '';
const html = rd('page.html.txt')
  .replace('{{FOUND_META}}', esc(one.replace(/\s+/g, ' ')))
  .replace('{{FOUND}}', paras.map((p) => (p.startsWith('- ') ? '<ul class="plain">' + p.split(/\n(?=- )/).map((x) => `<li>${esc(x.slice(2))}</li>`).join('') + '</ul>' : `<p>${esc(p)}</p>`)).join('\n'))
  .replace('{{AGENT3}}', rd('agent-3.part', '<p class="note">agent-3\'s section will appear here.</p>'));
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html written');
