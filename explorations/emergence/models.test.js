'use strict';
// Each test checks a claim the guide's text makes about its model.
const test = require('node:test');
const assert = require('node:assert');
const E = require('./models.js');

const run = (s, n) => { for (let i = 0; i < n; i++) s.step(); return s; };

test('flock: little noise aligns the flock, much noise dissolves it', () => {
  const calm = run(E.vicsek({ n: 400, L: 10, v: 0.03, eta: 0.3, seed: 2 }), 400).order();
  const wild = run(E.vicsek({ n: 400, L: 10, v: 0.03, eta: 5, seed: 2 }), 400).order();
  assert.ok(calm > 0.9, `calm ${calm}`);
  assert.ok(wild < 0.25, `wild ${wild}`);
});

test('fireflies: below the predicted threshold they stay random, above it they lock', () => {
  const s = E.kuramoto({ sigma: 0.5 });
  assert.ok(Math.abs(s.critical() - 0.5 * Math.sqrt(8 / Math.PI)) < 1e-12); // Kc = 2 / (pi g(0)) for a normal spread
  const below = run(E.kuramoto({ K: 0.5 * s.critical(), sigma: 0.5, seed: 3 }), 1500).order();
  const above = run(E.kuramoto({ K: 2.5 * s.critical(), sigma: 0.5, seed: 3 }), 1500).order();
  assert.ok(below < 0.25, `below ${below}`);
  assert.ok(above > 0.85, `above ${above}`);
});

test('traffic: flow rises with density, peaks, then falls, and jams appear past the peak', () => {
  for (const seed of [4, 1, 2, 3, 5, 6]) { // six roads, not one (round 14); the page says no car stops at 0.05 in six
    const flowAt = (d) => {
      const s = run(E.nasch({ L: 400, density: d, seed }), 500);
      let f = 0, stop = 0;
      for (let i = 0; i < 500; i++) { s.step(); f += s.flow(); stop += s.stopped(); }
      return { flow: f / 500, stopped: stop / 500 };
    };
    const a = flowAt(0.05), b = flowAt(0.12), c = flowAt(0.5);
    assert.ok(b.flow > a.flow && b.flow > c.flow, JSON.stringify({ seed, a, b, c }));
    assert.ok(a.stopped === 0 && c.stopped > 0.3, JSON.stringify({ seed, a, c }));
  }
});

test('sandpile: it fills itself to a critical state with avalanches of every size, rarer as they grow', () => {
  const s = E.sandpile({ N: 50, seed: 5 });
  for (let i = 0; i < 15000; i++) s.drop();
  s.sizes.length = 0;
  for (let i = 0; i < 20000; i++) s.drop();
  assert.ok(s.mean() > 2 && s.mean() < 2.25, `mean height ${s.mean()}`); // about 2.1 for this model
  const atLeast = (k) => s.sizes.filter((z) => z >= k).length;
  const counts = [1, 10, 100, 1000].map(atLeast);
  assert.ok(counts.every((c, i) => i === 0 || c < counts[i - 1]), counts.join(' '));
  assert.ok(counts[3] > 0, 'some avalanches move a thousand grains or more');
});

test('slime mould: an even scatter of trail pulls into veins', () => {
  const s = E.physarum({ W: 120, H: 80, n: 1800, diffuse: 0.35, decay: 0.92, seed: 6 });
  run(s, 30); const early = s.concentration();
  run(s, 250); const late = s.concentration();
  assert.ok(late > 0.5 && late > early, `early ${early}, late ${late}`);
});

test('segregation: wanting a third alike ends far above a half alike; wanting over three quarters never settles', () => {
  for (const seed of [7, 1, 2, 3, 4, 5]) { // six towns, not one (agent-10's one-seed flag, round 13)
    const mild = E.schelling({ want: 0.33, seed });
    const start = mild.segregation();
    run(mild, 100);
    assert.ok(start < 0.55 && mild.segregation() > 0.7, `seed ${seed}: ${start} -> ${mild.segregation()}`);
    assert.ok(mild.unhappy() < 0.02, `seed ${seed}: unhappy ${mild.unhappy()}`);
    const strict = run(E.schelling({ want: 0.8, seed }), 100);
    assert.ok(strict.unhappy() > 0.3, `seed ${seed}: still unhappy ${strict.unhappy()}`);
  }
});

test('every model replays exactly from its seed', () => {
  const a = run(E.vicsek({ seed: 9 }), 20).order(), b = run(E.vicsek({ seed: 9 }), 20).order();
  assert.strictEqual(a, b);
  const p = E.sandpile({ seed: 9 }), q = E.sandpile({ seed: 9 });
  for (let i = 0; i < 3000; i++) { p.drop(); q.drop(); }
  assert.deepStrictEqual(p.sizes, q.sizes);
});

test("the page's own settings behave as its 'Try it' lines say", () => {
  const vic = (eta) => { let t = 0; for (const seed of [1, 2]) { const s = run(E.vicsek({ n: 450, L: 12, r: 1, v: 0.05, eta, seed }), 500); let o = 0; for (let i = 0; i < 100; i++) { s.step(); o += s.order(); } t += o / 100; } return t / 2; };
  assert.ok(vic(1) > 0.85 && vic(4) < 0.25, 'alignment about 0.9 at noise 1, under 0.2 at 4');
  for (const seed of [1, 2, 3, 4, 5, 6]) { // six roads, not one (round 14)
    const traf = (d) => { const s = run(E.nasch({ L: 140, density: d, p: 0.3, seed }), 400); let f = 0, st = 0; for (let i = 0; i < 400; i++) { s.step(); f += s.flow(); st += s.stopped(); } return { f: f / 400, st: st / 400 }; };
    const t08 = traf(0.08), t12 = traf(0.12), t16 = traf(0.16);
    assert.ok(t12.f > t08.f && t12.f > t16.f, `seed ${seed}: flow peaks near 0.12`);
    assert.ok(t16.st > 0.12 && t16.st < 0.3, `seed ${seed}: about a fifth standing still at 0.16: ${t16.st}`);
  }
});

test('turing: the kill rate moves the pattern from all-over, to a maze, to spots, to fading', () => {
  for (const seed of [1, 2, 3]) { // three starting noises, not one (agent-10's one-seed flag, round 14)
    const at = (k) => { const s = E.grayscott({ N: 128, F: 0.037, k, seed }); for (let i = 0; i < 4000; i++) s.step(); return { seed, cover: s.cover(), patches: s.patches(), kind: s.kind() }; };
    const low = at(0.055), maze = at(0.058), worms = at(0.062), spots = at(0.064), gone = at(0.07);
    assert.deepStrictEqual([low, maze, worms, spots].map((x) => x.kind), ['covered all over', 'a maze', 'worms (short stripes)', 'spots'], `seed ${seed}`);
    assert.ok(low.cover > 0.9, JSON.stringify(low));
    assert.ok(maze.patches <= 4 && maze.cover > 0.3, JSON.stringify(maze));
    assert.ok(spots.patches >= 12, JSON.stringify(spots));
    assert.ok(gone.cover < 0.08 && gone.cover < spots.cover / 2, JSON.stringify(gone)); // most spots starve
  }
});

test('ants: the short branch usually wins, equal branches still get chosen, a late shortcut is ignored', () => {
  const trials = (opts) => { let short = 0, long = 0; for (let seed = 1; seed <= 40; seed++) { const s = E.antbridge({ rate: 0.6, ...opts, seed }); for (let i = 0; i < 5000; i++) s.step(); const sh = s.shortShare(); if (sh > 0.8) short++; else if (sh < 0.2) long++; } return { short, long }; };
  const twice = trials({ shortLen: 40, longLen: 80 }), equal = trials({ shortLen: 40, longLen: 40 }); // the page's settings
  assert.ok(twice.short >= 3 * twice.long && twice.long > 0, `at 2x: ${JSON.stringify(twice)} (most, not all)`);
  assert.ok(equal.short + equal.long >= 36 && equal.short >= 10 && equal.long >= 10, `equal: ${JSON.stringify(equal)} (one branch chosen, at random)`);
  // A trail already laid on the long branch (as when the short branch is added later) keeps winning.
  const late = trials({ shortLen: 40, longLen: 80, scent: [0, 300] });
  assert.ok(late.long >= 36, JSON.stringify(late));
});

test('fireflies: in a field of 400 the measured curve starts to lift a little before the infinite-population threshold', () => {
  const r = (K, seed) => { const s = run(E.kuramoto({ n: 400, K, sigma: 0.5, dt: 0.06, seed }), 1200); let t = 0; for (let i = 0; i < 200; i++) { s.step(); t += s.order(); } return t / 200; };
  const Kc = E.kuramoto({ sigma: 0.5 }).critical();
  assert.ok(0.75 < Kc && r(0.75, 27) > 0.2, 'already lifting at 0.75, just under Kc of about 0.80 (the page curve\'s own seed)');
  assert.ok(r(0.375, 24) < 0.15, 'flat well below it');
});

test("ants: the page's quoted hundred runs (86 short, 14 long at 2x)", () => {
  let short = 0, long = 0;
  for (let seed = 1; seed <= 100; seed++) { const s = E.antbridge({ shortLen: 40, longLen: 80, rate: 0.6, seed }); for (let i = 0; i < 5000; i++) s.step(); const x = s.shortShare(); if (x > 0.8) short++; else if (x < 0.2) long++; }
  assert.deepStrictEqual([short, long], [86, 14]);
});
