#!/usr/bin/env node
'use strict';
// node meter/poem-direction.js   (round 12 follow-up: is direction a property of the line or of the poem?)
// Two-step scanner: the syllable count picks the candidate lengths, the stresses pick only the direction.
// For each line: candidates = (iambic, k) and (trochaic, k') whose usual lengths include the count
// (iambic 2k or 2k+1, trochaic 2k or 2k-1); choose the candidate with the lower fit cost per syllable.
const path = require('node:path');
const fs = require('node:fs');
const DIR = process.argv[2] || __dirname;
const M = require(path.join(DIR, 'meter.js'));
const dict = M.loadDictionary();
const REF = path.join(DIR, 'reference');
function poemLines(file, start, stop, { from = 0, skipIndented = false } = {}) {
  const t = fs.readFileSync(path.join(REF, file), 'utf8');
  const a = t.indexOf(start, from), b = t.indexOf(stop, a);
  return t.slice(a, b).split('\n').filter((l) => !(skipIndented && /^\s{8,}/.test(l))).map((l) => l.replace(/_/g, '').trim()).filter((l) => l && /[a-z]/.test(l) && !/^[IVXLC]+\.?$/.test(l) && l.split(/\s+/).length >= 4 && !/^[A-Z\s.,'-]+$/.test(l));
}
const raven = fs.readFileSync(path.join(REF, 'raven-pg17192.txt'), 'utf8');
const poems = [
  ['Sonnets (dev)', poemLines('sonnets-pg1041.txt', 'From fairest creatures', '*** END OF'), 'iambic', 5],
  ['Hiawatha (dev)', poemLines('hiawatha-pg19.txt', 'Should you ask me, whence these stories?', '*** END OF'), 'trochaic', 4],
  ['Paradise Lost I (test)', poemLines('paradise-lost-pg20.txt', 'Of Mans First Disobedience', 'BOOK II.'), 'iambic', 5],
  ['The Raven, long lines (test)', poemLines('raven-pg17192.txt', 'Once upon a midnight dreary, while I pondered', 'Shall be lifted--nevermore!', { from: raven.indexOf('Once upon a midnight dreary') + 10, skipIndented: true }), 'trochaic', 8],
];
for (const [label, lines, metre, feet] of poems) {
  let scanner = 0, two = 0, direction = 0;
  for (const l of lines) {
    const r = M.scan(dict, l);
    if (r.best && r.best.metre === metre && r.best.feet === feet) scanner++;
    const n = r.syllables;
    const cands = [];
    for (let k = 1; k <= 8; k++) {
      if (n === 2 * k || n === 2 * k + 1) cands.push(['iambic', k]);
      if (n === 2 * k || n === 2 * k - 1) cands.push(['trochaic', k]);
    }
    let best = null;
    for (const [m, k] of cands) { const c = M.fitLine(dict, l, m, k) / n; if (!best || c < best.c) best = { m, k, c }; }
    if (best && best.m === metre && best.k === feet) two++;
    if (best && best.m === metre) direction++;
  }
  const p = (x) => (100 * x / lines.length).toFixed(1) + '%';
  console.log(`${label}: ${lines.length} lines; full scanner ${p(scanner)}; two-step ${p(two)} (direction right ${p(direction)})`);
}

// Step 3: direction is a property of the poem, not the line. Let the scanner vote on each line's
// direction, take the poem's majority, then name each line by its syllable count in that direction.
console.log('-- poem-level direction, then count per line --');
for (const [label, lines, metre, feet] of poems) {
  let iamb = 0, troch = 0;
  for (const l of lines) { const r = M.scan(dict, l); if (r.best && r.best.metre === 'iambic') iamb++; if (r.best && r.best.metre === 'trochaic') troch++; }
  const dir = iamb >= troch ? 'iambic' : 'trochaic';
  let right = 0;
  for (const l of lines) {
    const n = M.scan(dict, l).syllables;
    let k = null;
    for (let j = 1; j <= 8; j++) if (dir === 'iambic' ? (n === 2 * j || n === 2 * j + 1) : (n === 2 * j || n === 2 * j - 1)) { k = j; break; }
    if (dir === metre && k === feet) right++;
  }
  console.log(`${label}: majority vote says ${dir} (${iamb} iambic vs ${troch} trochaic lines); then by count: ${(100 * right / lines.length).toFixed(1)}%`);
}
