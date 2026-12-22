// Tests for The Long Week. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const T = require('./tide-ledger.js');
const { botWeek, rent, GEAR } = require('./campaign.js');

test('rent rises by one shell a day, from 2 to 8', () => {
  assert.deepStrictEqual([1, 2, 3, 4, 5, 6, 7].map(rent), [2, 3, 4, 5, 6, 7, 8]);
});

test('a bot that never gathers goes broke, and the rules are put back afterwards', async () => {
  const base = T.rules();
  const week = await botWeek(1, () => 'w', [], null);
  assert.strictEqual(week.broke, true);
  assert.strictEqual(week.day, 2); // 3 put by pays day 1 (2), not day 2 (3)
  assert.deepStrictEqual(T.rules(), base);
});

test('gear is bought in order, only while half of tomorrow\'s rent stays in hand', async () => {
  const banked = [9, 9, 9, 9, 9, 9, 9];
  let day = 0;
  // A fake player whose bank is simply set to 9 every day.
  const week = await botWeek(
    2,
    (g) => {
      if (g.turn === 0) day++;
      g.bank = banked[day - 1];
      return 'w';
    },
    ['trowel', 'almanac'],
    null,
  );
  assert.deepStrictEqual(week.gear, ['trowel', 'almanac']);
  assert.strictEqual(week.broke, undefined);
  assert.ok(GEAR.trowel.cost < GEAR.almanac.cost);
});
