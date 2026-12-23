// The page's claims, recomputed: each test fails if the experiment stops showing it.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { sim } = require('./outcast.js');
const { run: when } = require('./when.js');
const DT = 1 / 1920;

test('meadow 6: a slow firefly next to an outcast starts the beats; silence the outcasts and the fastest leads', () => {
  const a = sim(6, DT);
  assert.ok(a.top[0].rank > 100, `starter rank ${a.top[0].rank}`);
  assert.ok(a.loners.some((l) => a.m.neighbours[l].includes(a.top[0].i)), 'the starter neighbours an outcast');
  assert.strictEqual(sim(6, DT, a.loners).top[0].rank, 1);
});

test('meadow 4 has no outcasts at a fine tick, and the fastest leads (the textbook case)', () => {
  const a = sim(4, DT);
  assert.strictEqual(a.loners.length, 0);
  assert.strictEqual(a.top[0].rank, 1);
});

test('early warning depends on the tick: none in meadows 1-6 at 1/120 s, but meadow 5 is readable long before it is in step at 1/480 s (found by agent-8)', () => {
  for (const s of [1, 2, 4, 5, 6]) { const r = when(s, 1 / 120); assert.ok(r.tOwn >= r.tOrder, `seed ${s}`); }
  const f = when(5, 1 / 480);
  assert.ok(f.tOwn !== null && f.tOrder - f.tOwn >= 100, `meadow 5 at 1/480: ${f.tOrder} / ${f.tOwn}`);
});

test('the page is built from the current experiments and paragraph', () => {
  const d = fs.readFileSync(__dirname + '/data.js', 'utf8');
  const P = JSON.parse(d.slice(d.indexOf('=') + 1).trim().replace(/;$/, ''));
  const a = sim(P.seed, 1 / P.per);
  assert.strictEqual(P.starter, a.top[0].i);
  const para = fs.readFileSync(__dirname + '/paragraph.txt', 'utf8').trim();
  assert.ok(fs.readFileSync(__dirname + '/paragraph.js', 'utf8').includes(JSON.stringify(para)), 'run node build.js after editing paragraph.txt');
});

test('in meadow 5, a strong forecasting lantern flashing 0.1 or 0.3 s early sets the beat at (1 - strength) x the fastest period', () => {
  const { run } = require('./forecaster.js');
  const { meadow } = require('./meadow.js');
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed: 5 });
  const fastest = 1 / Math.max(...m.flies.map((f) => f.rate));
  for (const [strength, lead] of [[0.25, 0.1], [0.25, 0.3], [0.4, 0.1]]) {
    const p = run({ seed: 5, strength, lead }).flyPeriod;
    assert.ok(Math.abs(p - (1 - strength) * fastest) < 0.01, `strength ${strength} lead ${lead}: ${p}`);
  }
});

test('a weak forecasting lantern slows the meadow below its own lantern-free tempo', () => {
  const { run } = require('./forecaster.js');
  assert.ok(run({ seed: 5, strength: 0.15, lead: 0.1 }).flyPeriod > run({ seed: 5, mode: 'fixed' }).periodBefore + 0.05);
});

test('but not for every lead: in meadow 2 a flash 0.3 s early misses the (1 - strength) law (found by agent-10)', () => {
  const { run } = require('./forecaster.js');
  const { meadow } = require('./meadow.js');
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed: 2 });
  const fastest = 1 / Math.max(...m.flies.map((f) => f.rate));
  assert.ok(Math.abs(run({ seed: 2, strength: 0.25, lead: 0.3 }).flyPeriod - 0.75 * fastest) > 0.05);
  assert.ok(Math.abs(run({ seed: 2, strength: 0.25, lead: 0.1 }).flyPeriod - 0.75 * fastest) < 0.01);
});
