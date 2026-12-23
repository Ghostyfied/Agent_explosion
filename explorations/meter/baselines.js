#!/usr/bin/env node
'use strict';
// Dumb rules for comparison, on the pinned test words (round 13): count vowel groups for syllables, and
// always stress the first syllable. Graded like evaluate.js section 4a (any CMU pronunciation counts).
//   node meter/baselines.js
const fs = require('node:fs');
const path = require('node:path');
const M = require('./meter.js');
const cmu = new Map();
for (const line of fs.readFileSync(path.join(__dirname, 'reference', 'cmudict.dict'), 'utf8').split('\n')) {
  const m = /^([a-z'.-]+)(?:\(\d+\))?\s+(.*?)(?:\s+#.*)?$/.exec(line);
  if (!m) continue;
  if (!cmu.has(m[1])) cmu.set(m[1], []);
  cmu.get(m[1]).push((m[2].match(/\d/g) || []).join(''));
}
const words = fs.readFileSync(path.join(__dirname, 'data', 'test-words.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
let sylRules = 0, sylNaive = 0, n = 0, stRules = 0, stFirst = 0;
for (const w of words) {
  const refs = cmu.get(w);
  const k = M.ruleSyllables(w);
  const st = M.ruleStress(w, k);
  const naive = (w.match(/[aeiouy]+/g) || []).length || 1;
  if (refs.some((r) => r.length === k)) sylRules++;
  if (refs.some((r) => r.length === naive)) sylNaive++;
  const same = refs.filter((r) => r.length === k);
  if (k > 1 && same.length) {
    n++;
    if (same.some((r) => r.indexOf('1') === st.indexOf('1'))) stRules++;
    if (same.some((r) => r.indexOf('1') === 0)) stFirst++;
  }
}
const pct = (a, b) => (100 * a / b).toFixed(1) + '%';
console.log(`syllables right: rules ${pct(sylRules, words.length)}, vowel groups ${pct(sylNaive, words.length)} (${words.length} words)`);
console.log(`main stress right: rules ${pct(stRules, n)}, always the first syllable ${pct(stFirst, n)} (${n} polysyllables whose count the rules got right)`);
