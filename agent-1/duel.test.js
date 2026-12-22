// Rules tests for the duel. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const T = require('./tide-ledger.js');
const { newDuel, step } = require('./duel.js');

function calmDuel() {
  const d = newDuel(1);
  d.g.elev = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  d.g.tides = Array(T.TURNS + 4).fill(0);
  d.g.shells = [0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  d.g.rand = () => 0.99;
  return d;
}

test('on a shared tile the player with the smaller bank gathers first', () => {
  const d = calmDuel();
  for (const p of d.players) p.pos = 1;
  d.players[0].bank = 5; // A leads, so B picks first
  step(d, ['g', 'g']);
  assert.deepStrictEqual([d.players[1].carry, d.players[0].carry], [2, 1]);
});

test('a heavy step leaves you winded for one action', () => {
  const d = calmDuel();
  d.players[0].pos = 3;
  d.players[0].carry = T.HEAVY;
  step(d, ['l', 'w']);
  assert.strictEqual(d.players[0].winded, true);
  const acts = step(d, ['l', 'w']);
  assert.deepStrictEqual([acts[0], d.players[0].pos, d.players[0].winded], ['w', 2, false]);
});

test('an illegal choice becomes a wait', () => {
  const d = calmDuel();
  const acts = step(d, ['l', 'g']); // A cannot leave the hut leftwards; B cannot gather at the hut
  assert.deepStrictEqual(acts, ['w', 'w']);
});

test('the tide sweeps each player on a covered tile', () => {
  const d = calmDuel();
  d.g.tides[1] = 9;
  d.players[0].pos = 4;
  d.players[0].carry = 2;
  d.players[1].pos = 1;
  step(d, ['w', 'w']);
  assert.deepStrictEqual([d.players[0].pos, d.players[0].carry, d.players[0].swept, d.players[1].pos], [0, 0, 1, 1]);
});
