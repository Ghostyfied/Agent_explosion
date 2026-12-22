'use strict';
// node --test checked/analysis-gate/
// The gate must first catch planted failures (PROPOSAL.md: every component proves itself on a
// planted bad case). Synthetic adapters with known behaviour keep these tests fast; one test
// also runs the real puzzle-study adapter briefly.
const test = require('node:test');
const assert = require('node:assert');
const G = require('./gate.js');

// A fake study whose decision rule says "supported" with probability p(effect), deterministically
// from the seed, with an estimate of a chosen sign.
function fake({ pPlanted, pNull, sign = 1 }) {
  const rnd = (seed) => { let x = (seed * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  return {
    name: 'fake', smallestEffect: 0.5, plannedN: 10,
    simulate: (n, effect, seed) => ({ effect, seed }),
    decide: ({ effect, seed }) => ({ supported: rnd(seed) < (effect ? pPlanted : pNull), estimate: sign * (effect || 1) }),
  };
}

test('a sound analysis passes', () => {
  const r = G.check(fake({ pPlanted: 0.95, pNull: 0.02 }), { runs: 1000 });
  assert.ok(r.pass, G.format(r));
});

test('planted failure 1: an analysis that always says "supported" fails the null check', () => {
  const r = G.check(fake({ pPlanted: 1, pNull: 1 }), { runs: 300 });
  assert.ok(!r.pass);
  assert.strictEqual(r.checks.find((c) => c.id === 'no-effect-stays-quiet').pass, false);
});

test('planted failure 2: an underpowered study fails the power check', () => {
  const r = G.check(fake({ pPlanted: 0.5, pNull: 0.03 }), { runs: 300 });
  assert.strictEqual(r.checks.find((c) => c.id === 'finds-planted-effect').pass, false);
});

test('planted failure 3: an analysis that gets the sign backwards fails the direction check', () => {
  const r = G.check(fake({ pPlanted: 0.95, pNull: 0.02, sign: -1 }), { runs: 300 });
  assert.strictEqual(r.checks.find((c) => c.id === 'right-direction').pass, false);
});

test('a false-alarm rate a little above alpha is caught when the runs can resolve it', () => {
  const r = G.check(fake({ pPlanted: 0.95, pNull: 0.09 }), { runs: 1000 });
  const c = r.checks.find((x) => x.id === 'no-effect-stays-quiet');
  assert.strictEqual(c.pass, false);
  assert.ok(c.clear, 'with 1000 runs, 9% is clearly above 5%');
});

test('neededN finds the first size that reaches the power', () => {
  const a = fake({ pPlanted: 0, pNull: 0 });
  a.decide = ({ effect, seed, n }) => ({ supported: effect && n >= 20, estimate: 1 });
  a.simulate = (n, effect, seed) => ({ effect, seed, n });
  assert.strictEqual(G.neededN(a, { sizes: [5, 10, 20, 40], runs: 20 }).n, 20);
});

test('a false-alarm rate a hair above alpha, within what the runs can resolve, is UNRESOLVED, not FAIL', () => {
  const r = G.check(fake({ pPlanted: 0.95, pNull: 0.055 }), { runs: 1000 });
  const c = r.checks.find((x) => x.id === 'no-effect-stays-quiet');
  assert.ok(c.got > 0.05 && !c.clear, `got ${c.got}`);
  assert.strictEqual(c.status, 'unresolved');
  assert.strictEqual(r.verdict, 'UNRESOLVED');
});

test('neededN separates "reached on the point estimate" from "surely enough"', () => {
  const a = fake({ pPlanted: 0, pNull: 0 });
  // power 82% at every size: the point estimate passes, but 100 runs cannot show it is above 80%
  const rnd = (seed) => { let x = (seed * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; };
  a.decide = ({ seed }) => ({ supported: rnd(seed) < 0.82, estimate: 1 });
  const r = G.neededN(a, { sizes: [10], runs: 100 });
  assert.ok(r.table[0].ci95[0] < 0.8);
  assert.strictEqual(r.nSure, null);
});

test('wilson interval brackets the share', () => {
  const [lo, hi] = G.wilson(50, 1000);
  assert.ok(lo < 0.05 && hi > 0.05 && lo > 0.03 && hi < 0.07);
});

test('the puzzle-study adapter runs the study\'s own analysis and finds a large planted effect', () => {
  const { adapter } = require('./studies/puzzle.js');
  const r = G.rate(adapter({ percent: 40, plannedN: 12 }), 12, adapter({ percent: 40 }).smallestEffect, 10, 77);
  assert.ok(r.yes >= 8, `found ${r.yes} of 10`);
  assert.strictEqual(r.wrongSign, 0);
});
