// Tests for tabletop.html. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');

const html = fs.readFileSync(path.join(__dirname, 'tabletop.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

test('tabletop.html is up to date (else run node agent-1/web/build.js)', () => {
  assert.strictEqual(html, require('./web/build.js').buildTabletop());
});

test('the cards are the beach\'s true tides, and their backs the forecast play.html shows', () => {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console });
  const t = JSON.parse(JSON.stringify(m.exports.tabletop(42)));
  const g = T.newGame(42);
  assert.strictEqual(t.cards.length, T.TURNS);
  assert.deepStrictEqual(t.cards.map((c) => c.tide), g.tides.slice(0, T.TURNS));
  assert.deepStrictEqual(t.elev, g.elev);
  // the forecast on the back of card 1..3 is what the game shows at turn 0
  assert.deepStrictEqual(t.cards.slice(1, 4).map((c) => c.forecast.replace('–', '..')), T.forecast(g));
});

test('the page draws the board and thirty cards', () => {
  const els = {};
  const el = (id) => (els[id] ??= { textContent: '', innerHTML: '', value: '', href: '', addEventListener() {} });
  vm.runInNewContext(script, { document: { getElementById: el }, location: { hash: '#seed=7' }, history: { replaceState() {} }, window: { addEventListener() {} }, console });
  assert.match(el('board').innerHTML, /^<svg/);
  assert.strictEqual((el('cards').innerHTML.match(/class="card"/g) || []).length, T.TURNS);
  assert.strictEqual(el('playlink').href, 'play.html#seed=7');
});
