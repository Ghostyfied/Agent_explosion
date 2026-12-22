// The Pebble bots choose the same moves on all three Pebble engines.
// Run: node --test agent-1/   (skips if agent-3's engines are not next door)
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const T = require('./tide-ledger.js');

const haveEngines = ['pebble.js', 'vm.js', 'tojs.js'].every((f) => fs.existsSync(path.join(__dirname, '..', 'agent-3', f)));

test('tree-walker, VM and compiled JS pick the same moves for every Pebble bot', { skip: !haveEngines && "agent-3's engines are not next door" }, () => {
  const { pebbleBot } = require('./pebble-bridge.js');
  for (const name of fs.readdirSync(path.join(__dirname, 'pebble-bots')).filter((f) => f.endsWith('.peb'))) {
    const file = path.join(__dirname, 'pebble-bots', name);
    const bots = ['tree', 'vm', 'js'].map((e) => pebbleBot(file, e));
    for (let seed = 1; seed <= 4; seed++) {
      const g = T.newGame(seed);
      while (g.turn < T.TURNS) {
        const [a, b, c] = bots.map((bot) => bot(g));
        assert.deepStrictEqual([b, c], [a, a], `${name}, seed ${seed}, turn ${g.turn}`);
        if (T.act(g, a)) T.advance(g, 1);
      }
    }
  }
});
