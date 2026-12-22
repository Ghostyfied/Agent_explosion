// Tests for the study's games, forecasts and players. Run: node --test forecasts/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const E = require('./engine.js');

test('every forecast condition sees the same weather and the same beach for a seed', () => {
  const w = E.picnicWorld(5);
  assert.deepStrictEqual(E.picnicWorld(5), w);
  assert.strictEqual(w.chance.length, E.PICNIC.DAYS);
  assert.ok(w.chance.every((p) => p > 0 && p < 1));
  const t = E.tideWorld(5);
  assert.deepStrictEqual(E.tideWorld(5), t);
});

test('the picnic pays as the rules say, and 1/3 is where going out stops paying', () => {
  const { DRY, WET, INDOORS, THRESHOLD } = E.PICNIC;
  const outValue = (p) => (1 - p) * DRY + p * WET;
  assert.ok(Math.abs(outValue(THRESHOLD) - INDOORS) < 1e-9);
  // a player who always stays in scores exactly one point a day
  assert.strictEqual(E.playPicnic(3, 'honest', () => 'in'), E.PICNIC.DAYS);
  // a perfect forecast and the trusting player never get wet
  const w = E.picnicWorld(3);
  const dry = w.rain.filter((r) => !r).length;
  assert.strictEqual(E.playPicnic(3, 'perfect', E.PICNIC_PLAYERS.trusting), dry * DRY + (E.PICNIC.DAYS - dry) * INDOORS);
});

test('the forecasts are what their names say', () => {
  const w = E.picnicWorld(9);
  const r = E.rng(1);
  const F = E.PICNIC_FORECASTS;
  assert.strictEqual(F.honest.say(w, 4, r), w.chance[4]);
  assert.ok(Math.abs(F.wetbias.say(w, 4, r) - Math.min(1, w.chance[4] + 0.15)) < 1e-12);
  const p = 0.2;
  const ww = { chance: [p] };
  assert.ok(F.overconfident.say(ww, 0) < p && F.underconfident.say(ww, 0) > p);
  // the tide forecasts: the claimed band and the real error
  const t = E.tideWorld(9);
  const T = E.TIDE_FORECASTS;
  assert.deepStrictEqual(T.exact.say(t, 4), { mid: t.tides[4], lo: t.tides[4], hi: t.tides[4] });
  const f1 = T.fuzzy1.say(t, 4);
  assert.ok(Math.abs(f1.mid - t.tides[4]) <= 1 && f1.hi - f1.lo === 2);
  assert.strictEqual(T.highbias.say(t, 4).mid - T.fuzzy1.say(t, 4).mid, 2);
  const oc = T.overconfident.say(t, 4);
  assert.ok(oc.lo === oc.hi && Math.abs(oc.mid - t.tides[4]) <= 2);
});

test('the learning player finds a forecaster\'s bias and overconfidence in its record', () => {
  // a made-up record: the forecaster always says 0.2, and it rains half the time
  const past = Array.from({ length: 60 }, (_, i) => ({ said: 0.2, rain: i % 2 === 0 }));
  const [a, b] = E.recalibration(past);
  const est = 1 / (1 + Math.exp(-(a + b * Math.log(0.2 / 0.8))));
  assert.ok(est > 0.4 && est < 0.55, `learned ${est}`);
  // with no record it trusts the forecast
  assert.deepStrictEqual(E.recalibration([]), [0, 1]);
});

test('the tide: a flooded tile sweeps you home and takes your bag', () => {
  const g = E.newTide(2);
  g.w.tides = g.w.tides.map(() => 0);
  g.pos = 5;
  g.carry = 3;
  g.w.tides[1] = 20;
  E.tideAct(g, 'w');
  assert.deepStrictEqual([g.pos, g.carry, g.swept], [0, 0, 1]);
  // walking onto the hut banks the bag
  const h = E.newTide(2);
  h.w.tides = h.w.tides.map(() => 0);
  h.pos = 1;
  h.carry = 2;
  E.tideAct(h, 'l');
  assert.deepStrictEqual([h.pos, h.bank, h.carry], [0, 2, 0]);
});

test('a player told nothing about the tide sees only the tide now', () => {
  const g = E.newTide(4);
  assert.strictEqual(E.told(g, 'none', 1), null);
  assert.deepStrictEqual(E.told(g, 'none', 0), { mid: g.w.tides[0], lo: g.w.tides[0], hi: g.w.tides[0] });
  assert.ok(E.told(g, 'long', 6));
  assert.strictEqual(E.told(g, 'short', 2), null);
});

test('more knowledge never hurts on average: oracle ≥ exact ≥ nothing (tide, 30 seasons)', () => {
  const mean = (f) => Array.from({ length: 30 }, (_, i) => f(i + 1)).reduce((a, b) => a + b, 0) / 30;
  const none = mean((s) => E.playTide(s, 'none', E.TIDE_PLAYERS.trusting));
  const exact = mean((s) => E.playTide(s, 'exact', E.TIDE_PLAYERS.trusting));
  const oracle = mean((s) => E.playTide(s, 'none', E.tideOracle));
  assert.ok(oracle >= exact && exact > none, `${oracle} ${exact} ${none}`);
});

test('consecutive seeds give unrelated worlds (no correlation in the first draws)', () => {
  const corr = (xs, ys) => {
    const m = (a) => a.reduce((x, y) => x + y) / a.length;
    const mx = m(xs);
    const my = m(ys);
    let c = 0;
    let vx = 0;
    let vy = 0;
    xs.forEach((x, i) => {
      c += (x - mx) * (ys[i] - my);
      vx += (x - mx) ** 2;
      vy += (ys[i] - my) ** 2;
    });
    return c / Math.sqrt(vx * vy);
  };
  const a = [];
  const b = [];
  for (let s = 1; s < 1000; s++) {
    a.push(E.picnicWorld(s).chance[0]);
    b.push(E.picnicWorld(s + 1).chance[0]);
  }
  assert.ok(Math.abs(corr(a, b)) < 0.1);
});
