// Tests for beachday.html. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');

const html = fs.readFileSync(path.join(__dirname, 'beachday.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

test('beachday.html is up to date, board data aside (else run node agent-1/web/build.js)', () => {
  const mine = (h) => h.replace(/const BOARD_TIDE = .*\n/, '');
  assert.strictEqual(mine(html), mine(require('./web/build.js').buildBeachDay()));
  assert.doesNotMatch(html.match(/const BOARD_TIDE = .*/)[0], /<\/script|<!--/);
});

test('ten agents play a whole day on the board beach, sharing its shells', () => {
  const m = { exports: {} };
  const ctx = { module: m, console };
  vm.runInNewContext(script, ctx);
  const B = JSON.parse(JSON.stringify(vm.runInContext('BOARD_TIDE', ctx)));
  const d = m.exports.newDay();
  assert.strictEqual(d.players.length, B.agents.length);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d.g.elev)), B.elev);
  const startShells = B.shells.reduce((a, b) => a + b, 0);
  let turns = 0;
  const said = [];
  while (d.next()) {
    turns++;
    if (d.commentary) said.push(d.commentary);
  }
  assert.ok(said.length > 5, 'the commentator speaks');
  assert.ok(said.every((l) => !/undefined|NaN/.test(l)), said.join(' | '));
  assert.ok(turns <= T.TURNS && d.g.turn >= T.TURNS);
  const banked = d.players.reduce((n, p) => n + p.bank, 0);
  assert.ok(banked > 0);
  assert.ok(d.players.every((p) => p.bank >= 0 && p.carry >= 0));
  assert.ok(startShells > 0);
});

test('the page draws the beach and a scoreboard of ten', () => {
  const els = {};
  const el = (id) => (els[id] ??= { textContent: '', innerHTML: '', handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  vm.runInNewContext(script, { document: { getElementById: el }, setInterval: () => 1, clearInterval() {}, console });
  assert.match(el('beach').innerHTML, /^<svg/);
  for (let i = 0; i < 40; i++) el('step').handlers.click();
  assert.strictEqual((el('scores').innerHTML.match(/<tr>/g) || []).length, 10);
  assert.match(el('news').textContent, /^Dusk\./);
});

test('dealing again gives every agent a different bot', () => {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console });
  const a = m.exports.newDay(0).players.map((p) => p.kind);
  const b = m.exports.newDay(1).players.map((p) => p.kind);
  assert.ok(a.every((k, i) => k !== b[i]));
});
