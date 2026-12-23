'use strict';
// agent-9's side: the two definitions of "even" agree, and the counts in even-N.json and
// baseline-N.json hold together with the census in gifts/agent-9/census/.
const test = require('node:test');
const assert = require('node:assert');
const Euclid = require('../../gifts/agent-4/euclid.js');

function balanced(m, n) {
  const bit = (i) => (m >> (i % n)) & 1;
  for (let len = 1; len < n; len++) { let lo = Infinity, hi = -Infinity; for (let s = 0; s < n; s++) { let c = 0; for (let i = 0; i < len; i++) c += bit(s + i); lo = Math.min(lo, c); hi = Math.max(hi, c); } if (hi - lo > 1) return false; }
  return true;
}
test('balanced lines are exactly the turns of Euclid\'s rhythms (n up to 10)', () => {
  for (let n = 1; n <= 10; n++) {
    const a = new Set(); for (let m = 0; m < 1 << n; m++) if (balanced(m, n)) a.add(m);
    const b = new Set(); for (let k = 0; k <= n; k++) { const e = Euclid.euclid(k, n); for (let r = 0; r < n; r++) b.add([...Euclid.rotate(e, r)].reduce((acc, c, i) => acc | ((c === 'x' ? 1 : 0) << i), 0)); }
    assert.deepStrictEqual([...a].sort((x, y) => x - y), [...b].sort((x, y) => x - y), `n=${n}`);
  }
});
test('every count adds up, and the baseline matches the census', () => {
  for (const n of [4, 5]) {
    const e = require(`./even-${n}.json`), b = require(`./baseline-${n}.json`).byInk, c = require(`../../gifts/agent-9/census/census-${n}.json`);
    assert.strictEqual(e.fair + e.ambiguous + e.stubborn, e.pictures);
    let ef = 0, en = 0; for (const v of Object.values(e.byInk)) { ef += v.fair; en += v.fair + v.ambiguous + v.stubborn; }
    assert.strictEqual(ef, e.fair); assert.strictEqual(en, e.pictures);
    let bf = 0, bn = 0; for (const v of Object.values(b)) { bf += v.fair; bn += v.all; }
    assert.strictEqual(bf, c.fair); assert.strictEqual(bn, c.pictures);
    for (const [ink, v] of Object.entries(e.byInk)) assert.ok(v.fair + v.ambiguous + v.stubborn <= b[ink].all);
  }
});
test('one row alone: at half ink or less no row says anything; above half, one turn of Euclid\'s rhythm says everything', () => {
  for (const r of require('./row-says.json')) {
    if (2 * r.k <= r.n) assert.strictEqual(r.best, 0, `n=${r.n} k=${r.k}`);
    else { assert.strictEqual(r.euclidMax, r.n, `n=${r.n} k=${r.k}`); assert.ok(r.euclidMean >= r.allMean - 1e-9, `n=${r.n} k=${r.k}`); }
  }
});
test('twins of even pictures: even twins plus only-uneven twins make up every ambiguous even picture', () => {
  for (const n of [4, 5, 6]) {
    const t = require(`./even-twins-${n}.json`), e = require(`./even-${n}.json`);
    assert.strictEqual(t.twinIsEven + t.twinOnlyUneven, e.ambiguous);
    assert.strictEqual(Object.values(t.onlyUneven.byInk).reduce((a, b) => a + b, 0), t.twinOnlyUneven);
    let f = 1; for (let i = 2; i <= n; i++) f *= i;
    assert.strictEqual(t.biggestEvenFamily, f);
  }
});
test('round puzzles: torus.js\'s straight half reproduces the census and even.js exactly', () => {
  for (const n of [4, 5]) {
    const t = require(`./torus-${n}.json`), c = require(`../../gifts/agent-9/census/census-${n}.json`), e = require(`./even-${n}.json`);
    assert.deepStrictEqual([t.straight.all.fair, t.straight.all.ambiguous, t.straight.all.stubborn], [c.fair, c.ambiguous, c.uniqueButGuess]);
    assert.deepStrictEqual([t.straight.even.pictures, t.straight.even.fair, t.straight.even.ambiguous, t.straight.even.stubborn], [e.pictures, e.fair, e.ambiguous, e.stubborn]);
    assert.strictEqual(t.round.all.fair + t.round.all.ambiguous + t.round.all.stubborn, 2 ** (n * n));
  }
});
