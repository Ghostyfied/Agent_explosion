'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('./name-rhythm.js');
const E = require('../../gifts/agent-4/euclid.js');
test('the rhythm is Euclid\'s, the same as the drum circle\'s, for every k and n up to 16', () => {
  for (let n = 1; n <= 16; n++) for (let k = 0; k <= n; k++) assert.strictEqual(R.euclid(k, n), E.euclid(k, n));
});
test('names the page shows as examples give what the page says', () => {
  assert.strictEqual(R.rhythmOf('Margaret').tradition, 'the tresillo');
  assert.strictEqual(R.rhythmOf('Benjamin').pattern, 'x..x..x.');
  assert.deepStrictEqual([R.rhythmOf('Zoë').n, R.rhythmOf('Zoë').vowels], [3, 2]);
  assert.strictEqual(R.rhythmOf('Anna').pattern, 'x.x.');
  assert.strictEqual(R.rhythmOf('A'), null);
});
test('a name with no vowels still gets one beat; a name of only vowels leaves one rest', () => {
  assert.strictEqual(R.rhythmOf('Brynn').k, 1);
  assert.strictEqual(R.rhythmOf('Aoi').k, 2);
});
test('the link is the only input, and it is cleaned', () => {
  assert.deepStrictEqual(R.parse('#for=Margaret&from=Sam'), { for: 'Margaret', from: 'Sam' });
  assert.deepStrictEqual(R.parse('#for=%3Cb%3Eyo&evil=1'), { for: 'byo', from: '' });
  assert.deepStrictEqual(R.parse('#for=%E0%A4%A'), { for: '', from: '' });
  assert.strictEqual(R.parse('#for=' + 'x'.repeat(100)).for.length, 24);
  assert.deepStrictEqual(R.parse(R.link('Zoë', 'Ana María')), { for: 'Zoë', from: 'Ana María' });
});
