'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('./agent-6-necklace.js');

test('turning a pattern on a loop leaves its spectrum unchanged (why a loop hears necklaces)', () => {
  const b = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0];
  for (let r = 1; r < b.length; r++) { const t = [...b.slice(r), ...b.slice(0, r)]; for (let j = 0; j < 12; j++) assert.ok(Math.abs(N.F(b, j) - N.F(t, j)) < 1e-9); }
});

test('exhaustive up to n = 12: Euclid alone makes line k loudest, a run alone makes line 1 loudest', () => {
  const rows = N.check(12);
  assert.equal(rows.length, 66);
  assert.ok(rows.every((r) => r.euclidOnly), 'Euclid unique at line k');
  assert.ok(rows.every((r) => r.runOnly), 'run unique at line 1');
});

test('planted: a near-even pattern with gaps of 2 and 3 only (al-Jamairi, 11 in 30) is NOT at the maximum', () => {
  const b = new Array(30).fill(0); [2, 5, 8, 10, 13, 16, 18, 21, 24, 26, 29].forEach((y) => (b[y - 1] = 1));
  assert.ok(N.F(b, 11) < N.F(N.euclid(11, 30), 11) - 0.3);
  const heb = new Array(19).fill(0); [3, 6, 8, 11, 14, 17, 19].forEach((y) => (heb[y - 1] = 1));
  assert.equal(N.canonical(heb), N.canonical(N.euclid(7, 19)));
});

test('the Gregorian 400-year cycle is loud at line 100 (a 4-year beat), nearly silent at line 97', () => {
  const g = Array.from({ length: 400 }, (_, y) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 1 : 0));
  assert.equal(g.reduce((a, b) => a + b), 97);
  assert.ok(Math.abs(N.F(g, 100) - 97) < 1e-6);
  assert.ok(N.F(g, 97) < 1.01);
  assert.ok(N.F(N.euclid(97, 400), 97) > 87);
});

test('the evenest spread is a run with its positions multiplied by the inverse of k (every coprime case up to n = 40)', () => {
  const U = require('./agent-6-units.js');
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let c = 0;
  for (let n = 2; n <= 40; n++) for (let k = 1; k < n; k++) {
    if (gcd(k, n) !== 1) continue; c++;
    let inv = 1; while ((inv * k) % n !== 1 % n) inv++;
    assert.equal(N.canonical(U.scaled(k, n, inv)), N.canonical(N.euclid(k, n)), `${k}/${n}`);
    // so line k of the evenest spread is line 1 of the run
    assert.ok(Math.abs(N.F(N.euclid(k, n), k) - N.F(N.run(k, n), 1)) < 1e-9);
  }
  assert.equal(c, 489);
});
