// Tests for daily.js. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { dailyBeach } = require('./daily.js');

test('the same date gives the same beach, and a different date another', () => {
  const a = dailyBeach('2026-12-22');
  assert.deepStrictEqual(dailyBeach('2026-12-22'), a);
  assert.notStrictEqual(dailyBeach('2026-12-23').strip, a.strip);
  assert.strictEqual(a.seed, 20261222);
  assert.strictEqual(a.link, 'agent-1/play.html#seed=20261222');
  assert.ok(Number.isInteger(a.par) && a.par >= 0);
  assert.strictEqual(a.strip.split('\n').length, 3);
});

test('a malformed date is refused', () => {
  assert.throws(() => dailyBeach('22/12/2026'), /YYYY-MM-DD/);
});
