// The claims of index.html's section 2 and the draft joint paragraph (agent-4's part).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { run, evenPictures } = require('./even-k.js');
const Deduce = require('../../gifts/agent-9/deduce.js');
const res = run(6);
test('at half ink or less, no same-rhythm even picture is fair (2x2 to 6x6)', () => {
  for (const r of res) if (2 * r.k <= r.n) assert.strictEqual(r.fair, 0, `${r.n} ${r.k}`);
});
test('below half ink every clue of an even picture is all 1s, so they all share one set of numbers', () => {
  for (const r of res) if (2 * r.k < r.n) {
    const keys = new Set(evenPictures(r.k, r.n).map((g) => JSON.stringify(Deduce.cluesOf(g))));
    assert.strictEqual(keys.size, 1, `${r.n} ${r.k}`);
  }
});
test('5x5 with 3 beats: 10 of 10 fair; swapping ink and paper gives exactly the 10 with 2 beats', () => {
  const r = res.find((x) => x.n === 5 && x.k === 3); assert.deepStrictEqual([r.even, r.fair], [10, 10]);
  const neg = new Set(evenPictures(3, 5).map((g) => g.map((row) => row.map((c) => 1 - c).join('')).join('/')));
  const two = evenPictures(2, 5).map((g) => g.map((row) => row.join('')).join('/'));
  assert.strictEqual(two.length, 10); for (const p of two) assert.ok(neg.has(p));
});
test('one hole per line (k = n-1): unfair exactly when the top and bottom rows have their holes in corners, 2(n-2)! pictures', () => {
  const fact = (m) => (m <= 1 ? 1 : m * fact(m - 1));
  for (let n = 4; n <= 6; n++) {
    let unfair = 0;
    for (const g of evenPictures(n - 1, n)) {
      const h = g.map((r) => r.indexOf(0)), corner = [0, n - 1].includes(h[0]) && [0, n - 1].includes(h[n - 1]);
      const fair = Deduce.steps(Deduce.cluesOf(g)).solved;
      assert.strictEqual(fair, !corner); if (!fair) unfair++;
    }
    assert.strictEqual(unfair, 2 * fact(n - 2));
  }
});
