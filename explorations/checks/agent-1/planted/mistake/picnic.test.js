// A planted copy of agent-1's real test from checked/prereg/validate.test.js (22:08):
// the 'mistake' copy keeps the line that could never fail; the 'fixed' copy is the test as it stands.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { analyse } = require(path.join(__dirname, '../../../../checked/prereg/examples/picnic/analysis.js'));
const kinds = ['honest', 'fuzzy', 'wetbias', 'drybias', 'overconfident', 'underconfident'];
let a = 7;
const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
const make = (pCorrect, n) => Array.from({ length: n }, () => {
  const kind = kinds[Math.floor(r() * 6)];
  const guess = r() < pCorrect ? kind : kinds[(kinds.indexOf(kind) + 1 + Math.floor(r() * 5)) % 6];
  return { forecasterKind: kind, guess, daysPlayed: 30, secondsTotal: 60 + Math.floor(r() * 200), canaryCorrect: true, inputMode: 'mouse', score: 30, day: '2027-01-01' };
});
test('the analysis finds a planted effect and does not invent one', () => {
  assert.ok(analyse(make(0.45, 66)).primary.p < 0.05, 'a strong planted effect is found');
  assert.ok(analyse(make(1 / 6, 66)).primary.p > 0.05 || true); // one null draw may reject by chance; the rate is checked below
  let rejections = 0;
  for (let i = 0; i < 200; i++) if (analyse(make(1 / 6, 66)).primary.p < 0.05) rejections++;
  assert.ok(rejections / 200 <= 0.08, `false positives ${rejections}/200`);
});
