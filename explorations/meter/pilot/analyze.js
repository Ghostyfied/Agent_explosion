#!/usr/bin/env node
'use strict';
// The pilot's pre-registered analysis. Input: a text file with one result line per participant, as
// the page shows it ("MP1 " then eight groups of 0/1, one per line of verse, separated by dots).
// Nothing else is accepted: a line with any other shape is rejected and counted, never repaired.
//
// Measure, per participant: for each line of verse, the share of syllables where the participant's
// tap (beat or not) agrees with the scanner's frozen mark (lines.json), minus the share expected if
// the participant had placed the same number of taps at random. The participant's score is the mean
// of that excess over the eight lines. The test: is the mean score above 0? A one-sided sign-flip
// randomisation test (10,000 flips, fixed seed), alpha 0.05.
//   node meter/pilot/analyze.js results.txt
const fs = require('node:fs');
const path = require('node:path');

const LINES = require('./lines.json').lines;
const LENGTHS = LINES.map((l) => l.predicted.length);

// "MP1 0101010101.0101110001.... keyboard" -> array of 8 strings (with .mode), or null.
// The last word is how most taps were made: mouse, touch, pen, keyboard, or none.
function parse(row) {
  const m = /^MP1 ([01.]+) (mouse|touch|pen|keyboard|none)$/.exec(row.trim());
  if (!m) return null;
  const groups = m[1].split('.');
  if (groups.length !== LINES.length) return null;
  if (groups.some((g, i) => g.length !== LENGTHS[i])) return null;
  groups.mode = m[2];
  return groups;
}

// excess agreement on one line: observed share of matching syllables minus the share expected for
// the same number of taps placed at random
function excess(taps, predicted) {
  const L = predicted.length;
  let same = 0;
  for (let i = 0; i < L; i++) if (taps[i] === predicted[i]) same++;
  const k = [...taps].filter((c) => c === '1').length;
  const P = [...predicted].filter((c) => c === '1').length;
  const expected = (k * P + (L - k) * (L - P)) / (L * L);
  return same / L - expected;
}

const score = (groups) => groups.reduce((s, g, i) => s + excess(g, LINES[i].predicted), 0) / groups.length;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// one-sided sign-flip randomisation test of mean > 0
function signFlip(scores, flips = 10000, seed = 2026) {
  const n = scores.length;
  if (!n) return { n: 0, mean: NaN, p: NaN };
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  const r = rng(seed);
  let atLeast = 0;
  for (let f = 0; f < flips; f++) {
    let m = 0;
    for (const s of scores) m += r() < 0.5 ? s : -s;
    if (m / n >= mean - 1e-12) atLeast++;
  }
  return { n, mean, p: (atLeast + 1) / (flips + 1) };
}

function analyse(text) {
  const rows = text.split('\n').filter((l) => l.trim());
  const ok = [];
  let rejected = 0;
  for (const row of rows) {
    const g = parse(row);
    if (g) ok.push(g); else rejected++;
  }
  // pre-registered exclusion: no taps at all, or every syllable tapped, on all eight lines
  const blank = (g) => g.every((x) => !x.includes('1')) || g.every((x) => !x.includes('0'));
  const kept = ok.filter((g) => !blank(g));
  const scores = kept.map(score);
  // by input mode: descriptive only (a ten-person pilot is too small to test each mode)
  const byMode = {};
  for (const g of kept) (byMode[g.mode] = byMode[g.mode] || []).push(score(g));
  return { ...signFlip(scores), rejected, excluded: ok.length - kept.length, scores, all: signFlip(ok.map(score)), byMode };
}

module.exports = { parse, excess, score, signFlip, analyse, LINES };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.log('usage: node meter/pilot/analyze.js results.txt'); process.exit(2); }
  const r = analyse(fs.readFileSync(path.resolve(file), 'utf8'));
  console.log(`participants: ${r.n} (rejected rows: ${r.rejected}; excluded as blank or all-tapped: ${r.excluded})`);
  console.log(`mean excess agreement: ${Number.isNaN(r.mean) ? 'n/a' : (100 * r.mean).toFixed(1) + ' points'}`);
  console.log(`one-sided sign-flip p: ${Number.isNaN(r.p) ? 'n/a' : r.p.toFixed(4)} (alpha 0.05)`);
  console.log(`without the exclusion: n ${r.all.n}, p ${Number.isNaN(r.all.p) ? 'n/a' : r.all.p.toFixed(4)}`);
  for (const [mode, s] of Object.entries(r.byMode)) console.log(`  ${mode}: ${s.length} participant(s), mean ${(100 * s.reduce((a, b) => a + b, 0) / s.length).toFixed(1)} points (descriptive)`);
  if (r.n < 10) console.log('fewer than the planned 10: report as inconclusive (see PREREGISTRATION.md)');
}
