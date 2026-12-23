#!/usr/bin/env node
'use strict';
// Which sonnet does the room clap to best? (agent-2) Each of the 154 Sonnets is read to crowd.js's room
// (listeners deaf to each other, natural period two syllables, pull 1) four times over, and scored by the
// share of claps that land on a stress, minus chance. Compared with how regular the sonnet is: the share of
// its lines whose word stresses are exactly x/x/x/x/x/.
//   node mash/clap/sonnets.js      writes sonnets.json
const fs = require('node:fs');
const path = require('node:path');
const M = require('../../meter/meter.js');
const { run } = require('./crowd.js');
const dict = M.loadDictionary();
const t = fs.readFileSync(path.join(__dirname, '..', '..', 'meter', 'reference', 'sonnets-pg1041.txt'), 'utf8').replace(/\r/g, '');
const body = t.slice(t.indexOf('From fairest creatures'), t.indexOf('*** END OF'));
const sonnets = body.split(/\n\s*[IVXLC]+\s*\n/).map((p) => p.split('\n').map((l) => l.trim()).filter((l) => l && /[a-z]/.test(l)));
const stress = (l) => M.syllablesOf(dict, l).map((s) => (s.kind === 'S' || s.kind === 's' || s.kind === '2' ? 1 : 0));
const rows = [];
sonnets.forEach((lines, i) => {
  if (lines.length !== 14) return;
  // EVEN=1: a reader who keeps the beat, pausing two slots, or three after an odd-length line
  const once = lines.flatMap((l) => { const s = stress(l); return [...s, 0, 0, ...(process.env.EVEN && s.length % 2 ? [0] : [])]; });
  const bits = [...once, ...once, ...once, ...once];
  const rs = [1, 2, 3].map((s) => run(bits, 1, s));
  const on = rs.reduce((a, x) => a + x.onbeat - x.chance, 0) / rs.length;
  const regular = lines.filter((l) => stress(l).join('') === '0101010101').length / 14;
  rows.push({ n: i + 1, first: lines[0], on, regular });
});
rows.sort((a, b) => b.on - a.on);
const mx = rows.reduce((s, r) => s + r.regular, 0) / rows.length, my = rows.reduce((s, r) => s + r.on, 0) / rows.length;
const cov = rows.reduce((s, r) => s + (r.regular - mx) * (r.on - my), 0);
const corr = cov / Math.sqrt(rows.reduce((s, r) => s + (r.regular - mx) ** 2, 0) * rows.reduce((s, r) => s + (r.on - my) ** 2, 0));
console.log(`${rows.length} sonnets. Claps on a stress, above chance (points):`);
for (const r of rows.slice(0, 3)) console.log(`  best:  Sonnet ${r.n} +${(100 * r.on).toFixed(0)}  (${(100 * r.regular).toFixed(0)}% regular lines) "${r.first}"`);
for (const r of rows.slice(-3)) console.log(`  worst: Sonnet ${r.n} +${(100 * r.on).toFixed(0)}  (${(100 * r.regular).toFixed(0)}% regular lines) "${r.first}"`);
console.log(`correlation with the share of perfectly regular lines: ${corr.toFixed(2)}`);
fs.writeFileSync(path.join(__dirname, process.env.EVEN ? 'sonnets-even.json' : 'sonnets.json'), JSON.stringify({ corr, rows }, null, 1) + '\n');
