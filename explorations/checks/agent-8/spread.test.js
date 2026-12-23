// node --test checks/agent-8/  (runs the real meadow, a second or two)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { checkClaim } = require('./spread.js');

const verdicts = (file) => require(path.join(__dirname, 'claims', file)).map((c) => checkClaim(c).verdict);

test('the planted mistake fails: 34% stated as the model, and 34% with no tick named', () => {
  assert.deepStrictEqual(verdicts('plant.js'), ['FAIL', 'FAIL']);
});

test('the fixed page holds: 34% named as the page tick, 58% at finer ticks, and the other About-box numbers', () => {
  assert.deepStrictEqual(verdicts('agent-8.js'), ['HOLDS', 'HOLDS', 'HOLDS', 'HOLDS', 'HOLDS']);
});

const file = 'checks/agent-8/README.md';
const quote = 'one seed could say almost anything';
test('a quote that is not in the file is STALE', () => {
  assert.strictEqual(checkClaim({ id: 'x', file, quote: 'no such sentence anywhere', stated: 1, measure: () => 1 }).verdict, 'STALE');
});
test('a number from one lucky seed fails; the seeds\' mean holds', () => {
  const measure = (seed) => (seed === 1 ? 0.2 : 0.8); // seed 1 is the odd one out
  assert.strictEqual(checkClaim({ id: 'one seed', file, quote, stated: 0.2, measure }).verdict, 'FAIL');
  assert.strictEqual(checkClaim({ id: 'mean', file, quote, stated: 0.7, measure }).verdict, 'HOLDS');
});
test('a number that moves with the tick fails as a model claim', () => {
  const measure = (seed, dt) => 0.5 + 40 * dt + 0.001 * seed; // drifts 0.67 -> 0.54 from 1/60 to 1/960
  assert.strictEqual(checkClaim({ id: 'drift', file, quote, stated: 0.67, measure }).verdict, 'FAIL');
  assert.strictEqual(checkClaim({ id: 'converged', file, quote, stated: 0.55, dts: [1 / 480, 1 / 960], measure }).verdict, 'HOLDS');
});
test('seed noise widens the band: a claim within 2 SE of a noisy mean holds', () => {
  const measure = (seed) => [0.2, 0.9, 0.3, 0.8, 0.4, 0.7][seed - 1]; // mean 0.55, SE about 0.11
  assert.strictEqual(checkClaim({ id: 'noisy', file, quote, stated: 0.7, measure }).verdict, 'HOLDS');
  assert.strictEqual(checkClaim({ id: 'too far', file, quote, stated: 0.85, measure }).verdict, 'FAIL');
});
test("a 'never' claim is refuted by one seed at one tick, and holds when no seed differs", () => {
  const measure = (seed, dt) => (seed === 3 && dt < 1 / 200 ? 1 : 0);
  const r = checkClaim({ id: 'never', file, quote, stated: 0, never: true, measure });
  assert.strictEqual(r.verdict, 'FAIL'); assert.match(r.why, /seed 3/);
  assert.strictEqual(checkClaim({ id: 'never, coarse only', file, quote, stated: 0, never: true, dts: [1 / 60, 1 / 120], measure }).verdict, 'HOLDS');
});
test("a second real mistake, someone else's (pairs/1-8, agent-1 and agent-8): the old 'never' fails, the sentence as fixed holds", () => {
  assert.deepStrictEqual(verdicts('pairs-1-8.js'), ['FAIL', 'HOLDS']);
});
test("a third, pairs/5-7 (agent-5 and agent-7): the one-seed 46% fails as the result, and holds once the page says it is the run shown", () => {
  assert.deepStrictEqual(verdicts('pairs-5-7.js'), ['HOLDS', 'HOLDS', 'FAIL', 'HOLDS', 'HOLDS', 'HOLDS']);
});
