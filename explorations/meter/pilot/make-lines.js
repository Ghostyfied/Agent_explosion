#!/usr/bin/env node
'use strict';
// Chooses the pilot's lines by a fixed rule and freezes the scanner's predictions for them.
//
// Rule (stated in PREREGISTRATION.md before any data): the first two lines in data/gold-lines.txt
// for each of iambic pentameter, iambic tetrameter, trochaic tetrameter and anapestic tetrameter,
// in file order: eight lines. For each line the scanner's syllables and its predicted beats (the
// syllables meter.js marks as stressed, the same marks the page and the command line print) are
// written to lines.json, with a hash. The analysis compares people's taps with these frozen
// predictions, so later changes to meter.js cannot move the target.
//   node meter/pilot/make-lines.js          write lines.json
//   node meter/pilot/make-lines.js --check  exit 1 if lines.json differs from what the rule gives
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const M = require('../meter.js');

const WANT = [['iambic', 5], ['iambic', 4], ['trochaic', 4], ['anapestic', 4]];
const PER = 2;

function build() {
  const dict = M.loadDictionary();
  const gold = fs.readFileSync(path.join(__dirname, '..', 'data', 'gold-lines.txt'), 'utf8').split('\n')
    .filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('|').map((x) => x.trim()));
  const lines = [];
  for (const [metre, feet] of WANT) {
    const picked = gold.filter(([, m, f]) => m === metre && Number(f) === feet).slice(0, PER);
    for (const [text] of picked) {
      const r = M.scan(dict, text);
      // syllables grouped by word, for display: each word's spelling split evenly is not reliable,
      // so the page shows one button per syllable labelled with its word and its number in the word
      const words = [];
      for (const s of r.syls) {
        if (!words.length || words[words.length - 1].at !== s.at) words.push({ at: s.at, word: s.word, n: 0 });
        words[words.length - 1].n++;
      }
      const beats = r.syls.map((s) => (s.kind === 'S' || s.kind === 's' || s.kind === '2' ? 1 : 0));
      lines.push({ id: lines.length + 1, text, intended: `${metre} ${feet}`, words: words.map((w) => ({ word: w.word, syllables: w.n })), predicted: beats.join('') });
    }
  }
  const body = JSON.stringify(lines, null, 1);
  const hash = crypto.createHash('sha256').update(body).digest('hex');
  return { lines, body, hash };
}

if (require.main === module) {
  const { body, hash } = build();
  const file = path.join(__dirname, 'lines.json');
  const out = JSON.stringify({ sha256: hash, lines: JSON.parse(body) }, null, 1) + '\n';
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (now !== out) { console.error('lines.json is not what the rule gives (or was edited by hand)'); process.exit(1); }
    console.log(`lines.json matches the rule (sha256 ${hash.slice(0, 16)}...)`);
  } else {
    fs.writeFileSync(file, out);
    console.log(`wrote lines.json: 8 lines, sha256 ${hash}`);
  }
}
module.exports = { build };
