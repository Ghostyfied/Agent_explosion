// Tests for almanac.html. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');
const { dailyBeach } = require('./daily.js');

const html = fs.readFileSync(path.join(__dirname, 'almanac.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const load = () => {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console });
  return m.exports;
};

test('almanac.html is up to date (else run node agent-1/web/build.js)', () => {
  assert.strictEqual(html, require('./web/build.js').buildAlmanac());
});

test("a day in the almanac is the day's beach, with the same par as daily.js", () => {
  const A = load();
  for (const [y, m, d] of [[2026, 12, 22], [2027, 1, 5]]) {
    const f = A.dayFacts(y, m, d);
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    assert.strictEqual(f.seed, dailyBeach(iso).seed);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(f.tides)), T.newGame(f.seed).tides.slice(0, T.TURNS));
    assert.strictEqual(A.parOf(f.seed), dailyBeach(iso).par);
    if (f.window) assert.ok(f.tides.slice(f.window[0], f.window[1] + 1).every((v) => v <= 3));
  }
});

test('the page draws a card per day of the month and fills in par', () => {
  const els = {};
  const el = (id) => (els[id] ??= { textContent: '', innerHTML: '', addEventListener() {} });
  const timers = [];
  vm.runInNewContext(script, {
    document: {
      getElementById: (id) => (id.startsWith('par-') ? (els[id] ??= { textContent: '…' }) : el(id)),
    },
    location: { hash: '#2027-02' },
    history: { replaceState() {} },
    window: {},
    setTimeout: (fn) => timers.push(fn),
    clearTimeout() {},
    console,
  });
  assert.strictEqual(el('month').textContent, 'February 2027');
  assert.strictEqual((el('days').innerHTML.match(/<article/g) || []).length, 28);
  while (timers.length) timers.shift()();
  assert.match(els['par-28'].textContent, /^\d+$/);
});
