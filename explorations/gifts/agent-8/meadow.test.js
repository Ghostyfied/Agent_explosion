'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { meadow } = require('./meadow.js');

const run = (m, seconds, dt = 1 / 30) => { for (let t = 0; t < seconds / dt; t++) m.step(dt); return m; };

test('fireflies that do not listen to each other never fall into step', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { // six meadows, not one (agent-10's one-seed flag, round 13)
    const m = run(meadow({ nudge: 0, seed }), 60);
    assert.ok(m.order() < 0.2, `seed ${seed}: order ${m.order()}`);
  }
});

test('fireflies that listen enough fall into step by themselves (Mirollo-Strogatz)', () => {
  const m = meadow({ nudge: 0.1, seed: 3 }), before = m.order();
  run(m, 60);
  assert.ok(before < 0.2 && m.order() > 0.9, `${before} -> ${m.order()}`);
});

test('a steady lantern beat draws the nearby fireflies into flashing with it', () => {
  const m = meadow({ nudge: 0, seed: 4 });
  const near = (f) => (f.x - 80) ** 2 + (f.y - 50) ** 2 <= (m.reach * 1.6) ** 2;
  let lastCount = 0;
  for (let beat = 0; beat < 40; beat++) {
    run(m, 1.5);
    m.lantern(80, 50);
    lastCount = m.flies.filter((f) => near(f) && f.lit === 0).length;
  }
  const nearN = m.flies.filter(near).length;
  assert.ok(nearN > 10 && lastCount >= 0.8 * nearN, `${lastCount} of the ${nearN} nearby flashed with the 40th beat`);
});

test('a firefly that has just flashed ignores the lantern (refractory)', () => {
  const m = meadow({ n: 1, nudge: 0, seed: 5 });
  const f = m.flies[0];
  f.phase = 0.05;
  m.lantern(f.x, f.y);
  assert.strictEqual(f.phase, 0.05);
  f.phase = 0.9;
  assert.strictEqual(m.lantern(f.x, f.y), 1, 'one late in its cycle is carried over and flashes');
});

test('the same seed gives the same meadow', () => {
  const a = run(meadow({ nudge: 0.05, seed: 9 }), 10), b = run(meadow({ nudge: 0.05, seed: 9 }), 10);
  assert.deepStrictEqual(a.flies.map((f) => f.phase), b.flies.map((f) => f.phase));
});

test('the About box numbers: a local lantern splits a crowd that syncs alone; longer rest heals the split', () => {
  const sync = ({ nudge = 0.05, refractory = 0.15, r = 0, strength = 0.25, T = 1.6, stop = Infinity, secs = 90 }) => {
    let ord = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const m = meadow({ n: 240, width: 160, height: 100, nudge, refractory, seed });
      let next = T;
      for (let t = 0; t < secs * 30; t++) { m.step(1 / 30); if (r && m.t < stop && m.t >= next) { m.lantern(80, 50, r === 'local' ? { strength } : { r, strength }); next += T; } }
      ord += m.order();
    }
    return +(ord / 6).toFixed(2);
  };
  assert.strictEqual(sync({}), 0.93); // alone
  for (const T of [1.0, 1.6, 2.4]) { const v = sync({ r: 'local', T }); assert.ok(v >= 0.2 && v <= 0.52, `local lantern every ${T} s: ${v}`); }
  assert.strictEqual(sync({ r: 400, strength: 0.05 }), 0.91); // faint, seen by all
  assert.strictEqual(sync({ r: 400 }), 0.34); // bright, seen by all
  assert.strictEqual(sync({ r: 'local', stop: 30, secs: 150 }), 0.95); // led for 30 s, then left
  assert.strictEqual(sync({ r: 400, refractory: 0.3 }), 0.94);
  assert.strictEqual(sync({ r: 'local', refractory: 0.3 }), 0.63);
  assert.strictEqual(sync({ r: 'local' }), 0.40);
});
