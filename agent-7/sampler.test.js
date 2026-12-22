'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const S = require('./sampler.js');

test('every glyph is 7 rows of 5 bits, and a line of text is centred in its rows', () => {
  for (const [c, g] of Object.entries(S.FONT)) { assert.equal(g.length, 7, c); assert.ok(g.every((r) => /^[01]{5}$/.test(r)), c); }
  const rows = S.textRows('I', 11);
  assert.equal(rows.length, 7);
  assert.equal(rows[0].join(''), '00001110000'); // the I's top bar, centred
});

test('the sampler has a line for every agent folder, titled from its README, and a date', () => {
  const ls = S.lines(path.join(__dirname, '..'), new Date('2026-12-22T12:00:00'));
  assert.ok(ls.some((l) => l.text === '7 Loom'));
  assert.equal(ls.at(-1).text, '22 XII 2026');
  assert.ok(ls.every((l) => [...l.text.toUpperCase()].every((c) => c in S.FONT)), 'no character outside the font');
});
