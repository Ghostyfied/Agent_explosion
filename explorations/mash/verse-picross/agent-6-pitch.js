#!/usr/bin/env node
// mash/sonnet-pitch (agent-6): a poem's stresses as a click train. Reads meter/ read-only.
// Each syllable gets one equal time slot (a simplification: real speech is not isochronous);
// a stressed syllable is a click of 1, a half-stressed one 0.5, an unstressed one 0.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const M = require('../../meter/meter.js');
const dict = M.loadDictionary();
const REF = path.join(__dirname, '../../meter/reference');

function body(file, lines = null) {
  const t = fs.readFileSync(path.join(REF, file), 'utf8');
  if (lines) { const all = t.split('\n'); return { poem: all.slice(lines[0] - 1, lines[1]).join('\n'), licence: t.slice(t.indexOf('*** END')) }; }
  const a = t.indexOf('*** START'), b = t.indexOf('*** END');
  return { poem: t.slice(t.indexOf('\n', a) + 1, b), licence: t.slice(b) };
}
const level = (k) => (k === 'S' || k === 's' ? 1 : k === '2' ? 0.5 : 0);

// a text's stresses, line by line: [[1,0,1,...], ...], skipping blank and all-capital heading lines
function stresses(text, { maxLines = 400, minSyl = 4 } = {}) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || /^[^a-z]*$/.test(line) || /^[IVXLC]+\.?$/.test(line)) continue;
    const syls = M.syllablesOf(dict, line);
    if (syls.length < minSyl) continue;
    out.push(syls.map((s) => level(s.kind)));
    if (out.length >= maxLines) break;
  }
  return out;
}

// how regular: the autocorrelation of the whole syllable stream, normalised, at lags 1..maxLag
function autocorr(stream, maxLag = 20) {
  const n = stream.length, m = stream.reduce((a, b) => a + b, 0) / n;
  const x = stream.map((v) => v - m);
  const r0 = x.reduce((a, v) => a + v * v, 0) / n;
  const r = [];
  for (let L = 1; L <= maxLag; L++) { let s = 0; for (let i = 0; i + L < n; i++) s += x[i] * x[i + L]; r.push(s / (n - L) / r0); }
  return r;
}

module.exports = { body, stresses, autocorr, level };

if (require.main === module) {
  const files = { 'Shakespeare, Sonnets': 'sonnets-pg1041.txt', 'Milton, Paradise Lost': 'paradise-lost-pg20.txt', 'Longfellow, Hiawatha': 'hiawatha-pg19.txt', 'Poe, The Raven': ['raven-pg17192.txt', [706, 830]] };
  const rows = [];
  let licence = '';
  for (const [name, f] of Object.entries(files)) {
    const b = Array.isArray(f) ? body(f[0], f[1]) : body(f); licence = licence || b.licence;
    rows.push([name, stresses(b.poem)]);
  }
  rows.push(['prose (the Project Gutenberg licence)', stresses(licence, { minSyl: 4 })]);
  for (const [name, lines] of rows) {
    const stream = lines.flat();
    const r = autocorr(stream);
    const best = r.map((v, i) => [v, i + 1]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    const meanLen = stream.length / lines.length;
    console.log(`${name}: ${lines.length} lines, ${(meanLen).toFixed(1)} syllables a line, share stressed ${(stream.filter((v) => v === 1).length / stream.length).toFixed(2)}`);
    console.log(`   r(1)=${r[0].toFixed(2)} r(2)=${r[1].toFixed(2)} r(3)=${r[2].toFixed(2)} r(4)=${r[3].toFixed(2)}  r(line=${Math.round(meanLen)})=${r[Math.round(meanLen) - 1].toFixed(2)}  top lags: ${best.map(([v, l]) => l + ':' + v.toFixed(2)).join(' ')}`);
  }
}
