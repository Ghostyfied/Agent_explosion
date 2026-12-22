// Tests for Euclid's Drum Circle. Run: node --test gifts/agent-4/
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('./euclid.js');
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test("the six traditional rhythms match Wikipedia's table (five exactly, the cumbia started two steps later)", () => {
  for (const t of E.TRADITIONS) assert.ok(E.sameUpToRotation(E.euclid(t.k, t.n), t.table), t.name);
  assert.deepEqual(E.TRADITIONS.filter((t) => E.euclid(t.k, t.n) !== t.table).map((t) => t.name), ['Cumbia']);
  assert.equal(E.rotate(E.euclid(3, 4), 2), 'x.xx');
});
test('every rhythm has k beats in n steps, starts on a beat, and its gaps differ by at most one step', () => {
  for (const n of range(1, 32)) for (const k of range(1, n)) {
    const p = E.euclid(k, n), g = E.gaps(p);
    assert.equal(p.length, n); assert.equal([...p].filter((c) => c === 'x').length, k); assert.equal(p[0], 'x');
    assert.ok(Math.max(...g) - Math.min(...g) <= 1, `${k},${n}: ${p}`);
    assert.equal(g.reduce((a, b) => a + b, 0), n, 'the gaps go once round the circle');
  }
});
test('edge cases: no beats, every step a beat, and bad input refused', () => {
  assert.equal(E.euclid(0, 5), '.....');
  assert.equal(E.euclid(5, 5), 'xxxxx');
  for (const [k, n] of [[3, 2], [-1, 4], [1.5, 4], [1, 0]]) assert.throws(() => E.euclid(k, n), RangeError);
});
test("Euclid's algorithm steps multiply back, and end in the greatest common divisor", () => {
  for (const n of range(2, 40)) for (const k of range(1, n)) {
    const st = E.euclidSteps(n, k);
    for (const s of st) assert.equal(s.a, s.q * s.b + s.r);
    const g = st[st.length - 1].b;
    assert.ok(n % g === 0 && k % g === 0 && range(g + 1, k).every((d) => n % d || k % d), `${n},${k}`);
  }
});
test('rotation: turning n steps brings the rhythm back, and sameUpToRotation tells rotations apart from other rhythms', () => {
  const p = E.euclid(5, 12);
  assert.equal(E.rotate(p, 12), p);
  assert.ok(E.sameUpToRotation(E.rotate(p, 5), p));
  assert.ok(!E.sameUpToRotation(E.euclid(5, 12), E.euclid(7, 12)));
});

test('a link holds the whole circle, and anything that is not a valid link is refused', () => {
  const voices = [{ k: 3, n: 8, rot: 1, sound: 0, on: true }, { k: 4, n: 16, rot: 0, sound: 1, on: false }, { k: 5, n: 12, rot: 11, sound: 2, on: true }];
  const link = E.formatLink(voices, 96);
  assert.equal(link, '3,8,1,0,1;4,16,0,1,0;5,12,11,2,1&t=96');
  assert.deepEqual(E.parseLink('#' + link), { voices, tempo: 96 });
  for (const bad of ['', '#', '#3,8,0,0,1&t=96', '#9,8,0,0,1;4,16,0,1,0;5,12,0,2,1&t=96', '#3,8,8,0,1;4,16,0,1,0;5,12,0,2,1&t=96',
    '#3,99,0,0,1;4,16,0,1,0;5,12,0,2,1&t=96', '#3,8,0,7,1;4,16,0,1,0;5,12,0,2,1&t=96', '#3,8,0,0,1;4,16,0,1,0;5,12,0,2,1&t=999',
    '#3,8,0,0,1;4,16,0,1,0;5,12,0,2,1&t=96<script>', '#-1,8,0,0,1;4,16,0,1,0;5,12,0,2,1&t=96']) assert.equal(E.parseLink(bad), null, bad);
});

test('build records how many groups are at the front in each round (the page highlights exactly those)', () => {
  const b = E.build(5, 8);
  assert.deepEqual(b.stages.map((s) => s.join(' ')), ['x x x x x . . .', 'x. x. x. x x', 'x.x x.x x.']);
  assert.deepEqual(b.fronts, [5, 3, 2]); // round 2: three front groups x. and two leftover beat groups x
  for (const n of range(1, 24)) for (const k of range(0, n)) {
    const r = E.build(k, n);
    assert.equal(r.fronts.length, r.stages.length);
    r.fronts.forEach((f, i) => assert.ok(f >= 1 && f <= r.stages[i].length));
  }
});

test("the page's 'Try together' combinations are all valid links", () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, 'index.html'), 'utf8');
  const sel = html.match(/<select id="combo"[\s\S]*?<\/select>/)[0];
  const values = [...sel.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
  assert.ok(values.length >= 3);
  for (const v of values) assert.ok(E.parseLink(`${v}&t=96`), v);
});
