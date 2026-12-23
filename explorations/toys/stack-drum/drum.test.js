'use strict';
// node --test toys/stack-drum/
const test = require('node:test');
const assert = require('node:assert');
const D = require('./drum.js');

test('one call that answers at once raps in perfect iambs', () => {
  assert.strictEqual(D.run(1, 1, 10), '0101010101');
  assert.deepStrictEqual([D.judge('0101010101').verse, D.judge('0101010101').wrong], [true, 0]);
});

test('a deep tower piles up and is never verse', () => {
  for (let d = 3; d <= 6; d++) for (const k of [0, 10]) assert.strictEqual(D.judge(D.run(d, 1, 20).slice(k, k + 10)).verse, false, `depth ${d}`);
  assert.strictEqual(D.run(4, 1, 8), '00001111');
});

test('two helpers make a tree: every call is matched by an answer', () => {
  assert.strictEqual(D.call(2, 2), '001011');
  assert.strictEqual(D.call(3, 2), '0' + '001011' + '001011' + '1');
  const s = D.call(5, 2);
  assert.strictEqual([...s].filter((c) => c === '0').length, [...s].filter((c) => c === '1').length);
});

test('a line one syllable off a regular beat still raps; two off does not', () => {
  assert.strictEqual(D.judge('0101011101').verse, true);
  assert.strictEqual(D.judge('0111011101').verse, false);
});
