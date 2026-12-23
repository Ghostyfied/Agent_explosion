'use strict';
// node --test send/agent-3/
const test = require('node:test');
const assert = require('node:assert');
const T = require('./tune.js');

test('the same name always gives the same tune, and different names differ', () => {
  assert.deepStrictEqual(T.tune('Sam'), T.tune('Sam'));
  assert.notDeepStrictEqual(T.tune('Sam').map((n) => n.midi), T.tune('Max').map((n) => n.midi));
});

test('every note is in the pentatonic scale, vowels are held, spaces are rests', () => {
  const t = T.tune('Ana Li');
  for (const n of t) if (n.midi != null) assert.ok([0, 2, 4, 7, 9].includes((n.midi - 60) % 12));
  assert.deepStrictEqual(t.map((n) => n.beats), [2, 1, 2, 1, 1, 2]);
  assert.strictEqual(t[3].midi, null);
});

test('the link carries the names and nothing else, and reads back the same', () => {
  const l = T.link('https://example.org/send/agent-3/index.html#old', { for: 'Zoë', from: 'Kim', speed: 'fast' });
  assert.match(l, /^https:\/\/example\.org\/send\/agent-3\/index\.html#for=Zo%C3%AB&from=Kim&speed=fast$/);
  assert.deepStrictEqual(T.fromHash(l.split('#')[1]), { for: 'Zoë', from: 'Kim', speed: 'fast' });
});

test('a hostile link is cleaned: no markup, at most 24 characters, unknown speeds ignored', () => {
  const s = T.fromHash('#for=<img src=x onerror=alert(1)>&speed=warp');
  assert.ok(!/[<>=()]/.test(s.for), s.for);
  assert.strictEqual(s.speed, 'normal');
  assert.ok(T.clean('a'.repeat(100)).length === 24);
});
