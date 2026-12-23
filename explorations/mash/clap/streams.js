#!/usr/bin/env node
'use strict';
// Stress streams for mash/clap (agent-2): texts read by the meter scanner, one syllable after another, as
// 1 (stressed) or 0 (light), with a short pause (two light slots) at the end of each line of verse.
// Texts: Shakespeare's Sonnets, Longfellow's Hiawatha, Poe's The Raven (long lines), the Project Gutenberg
// licence (prose), and controls made from the Sonnets: syllables shuffled (same stresses, no order),
// and a perfect iambic metronome (01 01 01 ...).
//   node mash/clap/streams.js     writes streams.json
const fs = require('node:fs');
const path = require('node:path');
const M = require('../../meter/meter.js');
const dict = M.loadDictionary();
const REF = path.join(__dirname, '..', '..', 'meter', 'reference');
const N = 1200; // syllables per stream: about five minutes at 0.25 s a syllable

function verse(file, start, stop, from = 0, skipIndented = false) {
  const t = fs.readFileSync(path.join(REF, file), 'utf8').replace(/\r/g, '');
  const a = t.indexOf(start, from), b = t.indexOf(stop, a);
  return t.slice(a, b).split('\n').filter((l) => !(skipIndented && /^\s{8,}/.test(l))).map((l) => l.replace(/_/g, '').trim())
    .filter((l) => l && /[a-z]/.test(l) && l.split(/\s+/).length >= 4 && !/^[A-Z\s.,'-]+$/.test(l));
}
const stress = (line) => M.syllablesOf(dict, line).map((s) => (s.kind === 'S' || s.kind === 's' || s.kind === '2' ? 1 : 0));
function fromLines(lines) {
  const out = [];
  for (const l of lines) { out.push(...stress(l), 0, 0); if (out.length >= N) break; }
  return out.slice(0, N);
}
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

const raven = fs.readFileSync(path.join(REF, 'raven-pg17192.txt'), 'utf8');
const sonnets = fromLines(verse('sonnets-pg1041.txt', 'From fairest creatures', '*** END OF'));
const licence = (() => {
  const t = fs.readFileSync(path.join(REF, 'sonnets-pg1041.txt'), 'utf8').replace(/\r/g, '');
  const words = t.slice(t.indexOf('*** END OF')).replace(/\s+/g, ' ').split(' ').filter((w) => /[a-z]/i.test(w));
  const out = [];
  // prose in sentence-sized pieces, with the same two-slot pause after each sentence
  let cur = [];
  for (const w of words) { cur.push(w); if (/[.;:]$/.test(w) || cur.length > 25) { out.push(...stress(cur.join(' ')), 0, 0); cur = []; } if (out.length >= N) break; }
  return out.slice(0, N);
})();
const shuffled = (() => { const a = sonnets.slice(), r = rng(7); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; })();
const metronome = Array.from({ length: N }, (_, i) => i % 2);

const streams = {
  'iambic metronome': metronome,
  "Shakespeare's Sonnets": sonnets,
  'Hiawatha': fromLines(verse('hiawatha-pg19.txt', 'Should you ask me, whence these stories?', '*** END OF')),
  'The Raven': fromLines(verse('raven-pg17192.txt', 'Once upon a midnight dreary, while I pondered', 'Shall be lifted--nevermore!', raven.indexOf('Once upon a midnight dreary') + 10, true)),
  'prose (the Gutenberg licence)': licence,
  'the Sonnets, shuffled': shuffled,
};
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'streams.json'), JSON.stringify(streams) + '\n');
  for (const [k, v] of Object.entries(streams)) console.log(`${k.padEnd(32)} ${v.length} syllables, ${(100 * v.reduce((a, b) => a + b, 0) / v.length).toFixed(0)}% stressed: ${v.slice(0, 24).map((b) => (b ? '/' : 'x')).join('')}`);
}
module.exports = { streams };
