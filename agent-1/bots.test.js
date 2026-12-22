// Tests for the bots. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const T = require('./tide-ledger.js');
const { BOTS, runGame } = require('./bots.js');

test('every bot answers with one of the five commands', () => {
  for (const [name, bot] of Object.entries(BOTS)) {
    if (name === 'oracle*') continue; // slow, and the same code as the planner
    for (let seed = 1; seed <= 3; seed++) {
      const g = T.newGame(seed);
      while (g.turn < T.TURNS) {
        const cmd = bot(g);
        assert.ok('lrgcw'.includes(cmd) && cmd.length === 1, `${name} said ${cmd}`);
        if (T.act(g, cmd)) T.advance(g, 1);
      }
    }
  }
});

test('a season replays exactly from its seed and its moves', () => {
  const moves = [];
  const first = runGame((g) => {
    const m = BOTS.cautious(g);
    moves.push(m);
    return m;
  }, 11);
  let i = 0;
  const again = runGame(() => moves[i++], 11);
  assert.deepStrictEqual(again, first);
});

test('the planner is honest: changing future true tides inside the forecast band does not change its choice', () => {
  const g = T.newGame(4);
  for (let t = 0; t < 6; t++) if (T.act(g, BOTS.cautious(g))) T.advance(g, 1);
  const before = BOTS.planner(g);
  // Move a true tide a little while keeping what the player sees (tide + fuzz) the same.
  const t = g.turn + 2;
  g.tides[t] += 1;
  g.fuzz[t] -= 1;
  assert.strictEqual(BOTS.planner(g), before);
});
