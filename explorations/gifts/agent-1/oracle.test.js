'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const O = require('./oracle.js');

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const coin = (n) => Array.from({ length: n }, () => (rnd() < 0.5 ? 1 : 0));

test('exact fair-coin arithmetic agrees with brute force for small n', () => {
  for (const n of [1, 4, 8, 12]) {
    for (let L = 1; L <= n; L++) {
      let count = 0;
      for (let m = 0; m < 2 ** n; m++) {
        const bits = Array.from({ length: n }, (_, i) => (m >> i) & 1);
        if (O.longestRun(bits) <= L) count++;
      }
      assert.ok(Math.abs(O.longestRunAtMost(n, L) - count / 2 ** n) < 1e-12, `n=${n} L=${L}`);
    }
  }
  assert.strictEqual(O.upperTail(0, 10), 1);
  assert.ok(Math.abs(O.upperTail(10, 10) - 1 / 1024) < 1e-15);
  assert.ok(Math.abs(O.upperTail(8, 10) - 56 / 1024) < 1e-15);
});

test('a fair coin of 100 usually has a run of 5 or more (the fact the page leans on)', () => {
  const p = 1 - O.longestRunAtMost(100, 4);
  assert.ok(p > 0.95 && p < 0.99, `P(longest >= 5) = ${p}`);
});

test('against real randomness the predictor scores about 50%, no better', () => {
  let hits = 0, n = 0;
  for (let i = 0; i < 400; i++) { hits += O.score(coin(100)); n += 100; }
  const share = hits / n;
  assert.ok(share > 0.48 && share < 0.52, `share ${share}`);
});

test('against a typical human (switches 65% of the time) it scores well above 50%', () => {
  let hits = 0;
  for (let i = 0; i < 200; i++) {
    const bits = [1];
    for (let j = 1; j < 100; j++) bits.push(rnd() < 0.65 ? 1 - bits[j - 1] : bits[j - 1]);
    hits += O.score(bits);
  }
  assert.ok(hits / 20000 > 0.6, `share ${hits / 20000}`);
});

test('it learns a repeated habit, and it commits before seeing the press', () => {
  const pattern = [];
  for (let i = 0; i < 100; i++) pattern.push([0, 0, 1][i % 3]);
  assert.ok(O.score(pattern) >= 90);
  const p = O.createPredictor();
  const g = p.predict();
  p.observe(1 - g);
  assert.deepStrictEqual(p.history, [1 - g]);
});

test('the report on a too-alternating sequence flags the switches and the short runs', () => {
  const bits = Array.from({ length: 100 }, (_, i) => i % 2);
  const r = O.report(bits);
  assert.strictEqual(r.longest, 1);
  assert.strictEqual(r.switches, 99);
  assert.ok(r.pSwitchesAtLeast < 1e-20 && r.pLongestAtMost < 1e-20);
  assert.ok(r.hits >= 95);
});

test('the page links only to files that exist and loads nothing from elsewhere', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, m[1])), m[1]);
  assert.doesNotMatch(html, /(?:src|href)="(?:https?:)?\/\//);
});

test('the fair-coin numbers the page states are right', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const runAtLeast5 = 1 - O.longestRunAtMost(100, 4);
  assert.match(html, /happens about 97 times in 100/);
  assert.strictEqual(Math.round(100 * runAtLeast5), 97);
  const between = (n, a, b) => O.upperTail(a, n) - O.upperTail(b + 1, n);
  assert.match(app, /usually 40 to 59/);
  assert.ok(between(99, 40, 59) > 0.95); // switches
  assert.match(app, /usually 40 to 60/);
  assert.ok(between(100, 40, 60) > 0.95); // presses on the right
  assert.match(app, /usually 5 to 9/);
  assert.ok(O.longestRunAtMost(100, 9) - O.longestRunAtMost(100, 4) > 0.85); // longest run
});

test('each expert keeps its own score, so the page can say which one read you', () => {
  const p = O.createPredictor();
  for (let i = 0; i < 100; i++) { p.predict(); p.observe(i % 2); }
  const eh = p.expertHits;
  assert.strictEqual(eh.length, O.MAX_K + 1);
  assert.strictEqual(eh[0], 99, 'the switch expert calls every press of a pure alternation after the first');
});

test('the perfect opponent: it beats the predictor every time, and the curiosity numbers hold', () => {
  const a = O.antiSequence(1000);
  assert.strictEqual(O.score(a), 0);
  assert.ok(O.score(a, 1) < 400 && O.score(a, 12) === 0);
  const r = O.report(a.slice(0, 100));
  assert.ok(r.pSwitchesAtLeast > 0.05 && r.pSwitchesAtMost > 0.05 && r.pLongestAtMost > 0.05, 'passes the three tells at 100');
  const zlib = require('node:zlib');
  const pack = (b) => { const y = Buffer.alloc(b.length / 8); b.forEach((x, i) => { y[i >> 3] |= x << (i & 7); }); return zlib.deflateRawSync(y, { level: 9 }).length; };
  const saved = 1 - pack(O.antiSequence(80000)) / 10000;
  assert.ok(saved > 0.2 && saved < 0.24, `deflate saves ${saved}`);
});
