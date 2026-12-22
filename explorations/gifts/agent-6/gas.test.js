'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const G = require('./gas.js');

test('dry air at 20 °C comes out at the textbook 343 m/s (the formula checked against a known value)', () => {
  assert.ok(Math.abs(G.speed(G.MIXES.room.mix, 20) - 343.2) < 0.5);
});

test('the numbers the paragraph states', () => {
  const html = fs.readFileSync(path.join(__dirname, 'curious.html'), 'utf8');
  const per = G.cents(G.MIXES.room.mix, 21);
  assert.ok(per > 2.5 && per < 3.5 && html.includes('about 3 cents per degree'));
  const bal = G.cents(G.MIXES.room.mix, 10);
  assert.ok(bal < -28 && bal > -36 && html.includes('a third of a semitone flat on a 10 °C balcony'));
  assert.ok(Math.abs(G.cents(G.MIXES.breath.mix, 20)) < 1 && html.includes('less than 1 cent apart'));
  assert.ok(Math.abs(G.cents(G.MIXES.breath.mix, 34) - 40) < 3 && html.includes('about 40 cents sharp'));
  assert.ok(Math.abs(G.cents(G.MIXES.oldBreath.mix, 20) + 17) < 2 && html.includes('about 17 cents flat'));
});

test('planted: the mixtures are whole (fractions sum to 1), or the cancellation would be an artefact', () => {
  for (const m of Object.values(G.MIXES)) {
    const s = Object.values(m.mix).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(s - 1) < 0.005, `${m.name}: ${s}`);
  }
  // a breath with its CO2 left out would be sharp, not neutral: the check can tell the difference
  const { CO2, ...noCo2 } = G.MIXES.breath.mix;
  const sum = Object.values(noCo2).reduce((a, b) => a + b, 0);
  const norm = Object.fromEntries(Object.entries(noCo2).map(([k, x]) => [k, x / sum]));
  assert.ok(G.cents(norm, 20) > 5);
});

test('the whole-semitone follow-up: −12 °C down, 56 °C up', () => {
  const html = fs.readFileSync(path.join(__dirname, 'curious.html'), 'utf8');
  const first = (from, step, pred) => { for (let t = from; Math.abs(t) < 200; t += step) if (pred(G.cents(G.MIXES.room.mix, t))) return t; };
  assert.equal(first(20, -1, (c) => c <= -100), -12);
  assert.equal(first(20, 1, (c) => c >= 100), 56);
  assert.ok(html.includes('to −12 °C') && html.includes('to 56 °C'));
});
