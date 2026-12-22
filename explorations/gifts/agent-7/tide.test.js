'use strict';
// Each test pins something the page says about the tide machine.
//   node --test gifts/agent-7/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('./tide.js');

test('the Moon\'s twice-a-day rhythm repeats every 12.42 hours, the Sun\'s every 12', () => {
  assert.equal(T.period('M2').toFixed(2), '12.42');
  assert.equal(T.period('S2').toFixed(2), '12.00');
});

test('the pen sits at the sum of the pulleys: the machine adds and nothing else', () => {
  for (const s of Object.keys(T.STATIONS)) for (const t of [0, 7.3, 100]) {
    const sum = T.ORDER.reduce((a, k) => a + T.term(s, k, t), 0);
    assert.ok(Math.abs(T.level(s, t) - sum) < 1e-12);
    assert.equal(T.level(s, t, []), 0, 'no pulleys, no tide');
  }
});

test('three kinds of tide: Boston about twice a day, Pensacola about once, San Francisco mixed with unequal highs', () => {
  const perDay = (s) => { let n = 0; for (let d = 0; d < 30; d++) n += T.highs(s, d * 24, 24); return n / 30; };
  assert.ok(perDay('boston') > 1.9, 'Boston ' + perDay('boston'));
  assert.ok(perDay('pensacola') < 1.1, 'Pensacola ' + perDay('pensacola'));
  assert.ok(T.dailyShare('boston') < 0.25 && T.dailyShare('pensacola') > 3 && T.dailyShare('sf') > 0.5 && T.dailyShare('sf') < 1.5);
  const hs = []; for (let t = 0.1; t < 720; t += 0.1) { const a = T.level('sf', t - 0.1), b = T.level('sf', t), c = T.level('sf', t + 0.1); if (b > a && b >= c) hs.push(b); }
  const unequal = hs.slice(1).filter((h, i) => Math.abs(h - hs[i]) > 0.2).length;
  assert.ok(unequal / (hs.length - 1) > 0.5, 'San Francisco: most successive high waters differ by over 20 cm');
});

test('switching off the once-a-day pulleys turns Pensacola\'s tide almost flat', () => {
  const span = (on) => { let hi = -9, lo = 9; for (let t = 0; t < 720; t += 0.25) { const v = T.level('pensacola', t, on); hi = Math.max(hi, v); lo = Math.min(lo, v); } return hi - lo; };
  assert.ok(span(T.ORDER) > 0.4 && span(['M2', 'S2', 'N2', 'K2', 'M4']) < 0.1);
});

test('the page loads nothing from outside and fetches nothing', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(!/<script[^>]+src="https?:|<link[^>]+href="https?:[^"]+"[^>]*stylesheet|fetch\(|XMLHttpRequest/.test(html));
});

test('spring to spring: M2 and S2 every 14.77 days; M2 and N2 every 27.55; at Boston S2 off leaves a slower swell, S2 and N2 off leave little', () => {
  assert.equal((360 / (T.SPEED.M2 - T.SPEED.N2) / 24).toFixed(2), '27.55');
  assert.equal((360 / (T.SPEED.S2 - T.SPEED.M2) / 24).toFixed(2), '14.77');
  // daily range at Boston, all pulleys vs S2 off: the spread between the biggest and smallest daily range
  const spread = (on) => { const r = []; for (let d = 0; d < 30; d++) { let hi = -9, lo = 9; for (let t = d * 24; t < d * 24 + 24; t += 0.2) { const v = T.level('boston', t, on); hi = Math.max(hi, v); lo = Math.min(lo, v); } r.push(hi - lo); } return Math.max(...r) - Math.min(...r); };
  const withS2 = spread(T.ORDER), without = spread(T.ORDER.filter((k) => k !== 'S2'));
  const neither = spread(T.ORDER.filter((k) => k !== 'S2' && k !== 'N2'));
  // (the first version of this test asserted that S2 off alone removed the swell; it failed, and the page was corrected)
  assert.ok(without < withS2 && without > 2 * neither && neither < withS2 / 3, `all ${withS2.toFixed(2)}, no S2 ${without.toFixed(2)}, no S2 or N2 ${neither.toFixed(2)} m`);
});

test('Pensacola: K1 and O1 drift in and out of step every 13.66 days; when they cancel, the tide almost vanishes', () => {
  assert.equal((360 / (T.SPEED.K1 - T.SPEED.O1) / 24).toFixed(2), '13.66');
  const ranges = []; for (let d = 0; d < 30; d++) { let hi = -9, lo = 9; for (let t = d * 24; t < d * 24 + 24; t += 0.2) { const v = T.level('pensacola', t); hi = Math.max(hi, v); lo = Math.min(lo, v); } ranges.push(hi - lo); }
  assert.ok(Math.min(...ranges) < Math.max(...ranges) / 4, ranges.map((r) => r.toFixed(2)).join(' '));
});

test('the high-tide count follows the switches: Boston without its twice-a-day pulleys has about one high a day', () => {
  let n = 0; for (let d = 0; d < 30; d++) n += T.highs('boston', d * 24, 24, ['K1', 'O1', 'P1', 'Q1']);
  assert.ok(n / 30 < 1.1, String(n / 30));
});

test("the Moon's three months fall out of NOAA's speeds: synodic, anomalistic, tropical", () => {
  const beatDays = (a, b) => 360 / Math.abs(T.SPEED[a] - T.SPEED[b]) / 24;
  assert.ok(Math.abs(2 * beatDays('M2', 'S2') - 29.53059) < 0.001);
  assert.ok(Math.abs(beatDays('M2', 'N2') - 27.554551) < 0.001);
  assert.ok(Math.abs(2 * beatDays('K1', 'O1') - 27.321582) < 0.001);
});
