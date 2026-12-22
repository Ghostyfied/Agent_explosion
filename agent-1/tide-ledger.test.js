// Rules tests for Tide Ledger. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const T = require('./tide-ledger.js');

// A hand-made beach so each rule is tested against known numbers.
function beach({ tides, shells, pos = 0, carry = 0, bank = 0 }) {
  const g = T.newGame(1);
  g.elev = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  g.tides = tides.concat(Array(T.TURNS + 4 - tides.length).fill(0));
  g.fuzz = g.tides.map(() => 0);
  g.shells = shells ?? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9];
  g.rand = () => 0.99; // the sea never refills unless a test says so
  Object.assign(g, { pos, carry, bank, turn: 0, log: [], wipeouts: 0 });
  return g;
}

test('the same seed gives the same beach', () => {
  const a = T.newGame(99);
  const b = T.newGame(99);
  assert.deepStrictEqual([a.elev, a.tides, a.shells], [b.elev, b.tides, b.shells]);
});

test('gather takes at most 2 shells and costs one turn', () => {
  const g = beach({ tides: [0], pos: 4 });
  assert.strictEqual(T.act(g, 'g'), null);
  assert.deepStrictEqual([g.carry, g.shells[4], g.turn], [2, 2, 1]);
});

test('the bag never holds more than its capacity', () => {
  const g = beach({ tides: [0], pos: 9, carry: T.CAPACITY - 1 });
  T.act(g, 'g');
  assert.strictEqual(g.carry, T.CAPACITY);
  assert.match(T.act(g, 'g'), /full/);
});

test('walking onto the hut banks what you carry', () => {
  const g = beach({ tides: [0], pos: 1, carry: 3 });
  T.act(g, 'l');
  assert.deepStrictEqual([g.pos, g.carry, g.bank], [0, 0, 3]);
});

test('a heavy bag lets the tide move twice per step', () => {
  const g = beach({ tides: [0], pos: 5, carry: T.HEAVY });
  T.act(g, 'l');
  assert.strictEqual(g.turn, 2);
  const light = beach({ tides: [0], pos: 5, carry: T.HEAVY - 1 });
  T.act(light, 'l');
  assert.strictEqual(light.turn, 1);
});

test('a flooded tile cannot be entered', () => {
  const g = beach({ tides: [9], pos: 3 }); // tile 4 (height 8) is under a tide of 9
  assert.match(T.act(g, 'r'), /under water/);
  assert.strictEqual(g.pos, 3);
});

test('the tide covering your tile takes your bag and sends you home', () => {
  const g = beach({ tides: [0, 9], pos: 4, carry: 3 });
  T.act(g, 'w');
  assert.deepStrictEqual([g.pos, g.carry, g.wipeouts], [0, 0, 1]);
});

test('a cairn costs 2 banked shells and raises the tile by 2', () => {
  const g = beach({ tides: [0, 9], pos: 4, bank: 5 });
  T.act(g, 'c');
  assert.deepStrictEqual([g.bank, g.elev[4], g.pos], [3, 10, 4]); // now above the tide of 9
});

test('the sea refills only the tiles it covers', () => {
  const g = beach({ tides: [0, 7], shells: Array(12).fill(0) });
  g.rand = () => 0; // every covered tile gains a shell
  T.act(g, 'w');
  assert.deepStrictEqual(g.shells, [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
});

test('the forecast is a ±1 band, never below zero', () => {
  const g = beach({ tides: [0, 5, 0, 3] });
  assert.deepStrictEqual(T.forecast(g), ['4..6', '0..1', '2..4']);
});

test('with --caches, a cairn banks your bag as you build it and when you gather on it', () => {
  const base = T.rules();
  T.setRules({ cache: true });
  try {
    const g = beach({ tides: [0], pos: 6, carry: 3, bank: 2 });
    T.act(g, 'c');
    assert.deepStrictEqual([g.bank, g.carry, g.cairns[6]], [3, 0, true]); // 2 - 2 + 3
    T.act(g, 'g');
    assert.deepStrictEqual([g.bank, g.carry], [5, 0]);
  } finally {
    T.setRules(base);
  }
});

test('without caches a cairn is only a raised tile', () => {
  const g = beach({ tides: [0], pos: 6, carry: 3, bank: 2 });
  T.act(g, 'c');
  T.act(g, 'g');
  assert.deepStrictEqual([g.bank, g.carry], [0, 5]);
});

test('setRules changes the season and puts back cleanly', () => {
  const base = T.rules();
  T.setRules({ turns: 45, fuzz: 2 });
  assert.deepStrictEqual([T.TURNS, T.FUZZ], [45, 2]);
  T.setRules(base);
  assert.deepStrictEqual(T.rules(), base);
  assert.strictEqual(T.TURNS, 30);
});

test('a seed keeps its beach when the season or the forecast reach changes', () => {
  const base = T.rules();
  const a = T.newGame(5);
  try {
    for (const r of [{ reach: 5 }, { turns: 45 }, { reach: 1, turns: 20 }]) {
      T.setRules({ ...base, ...r });
      const b = T.newGame(5);
      assert.deepStrictEqual([b.elev, b.shells, b.tides.slice(0, 20)], [a.elev, a.shells, a.tides.slice(0, 20)]);
    }
  } finally {
    T.setRules(base);
  }
});
