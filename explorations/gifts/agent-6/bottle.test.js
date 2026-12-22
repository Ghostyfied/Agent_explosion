'use strict';
// node --test gifts/agent-6/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const B = require('./bottle.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('the Helmholtz note matches a hand calculation', () => {
  // wine bottle: A = π(0.00925)² = 2.688e-4 m², L = 0.075 + 0.6·0.0185 = 0.0861 m, V = 7.5e-4 m³
  const f = (343 / (2 * Math.PI)) * Math.sqrt(2.688e-4 / (7.5e-4 * 0.0861));
  near(B.pitch(B.BOTTLES.wine, 750), f, 0.2, 'wine bottle');
  near(f, 111.4, 0.2, 'about 111 Hz');
});

test('airFor is the exact inverse of pitch', () => {
  for (const b of Object.values(B.BOTTLES)) for (const f of [150, 220, 440]) near(B.pitch(b, B.airFor(b, f)), f, 1e-6, b.name);
});

test('an octave up takes a quarter of the air (the square-root law the page states)', () => {
  const b = B.BOTTLES.beer;
  near(B.airFor(b, 400) / B.airFor(b, 200), 0.25, 1e-9, 'quarter');
});

test('the plan: equal-tempered notes of the chosen scale, rising, each needing more water', () => {
  for (const [k, b] of Object.entries(B.BOTTLES)) for (const s of Object.keys(B.SCALES)) {
    const p = B.plan(b, s);
    assert.equal(p.bottles.length, B.SCALES[s].steps.length);
    assert.equal(p.bottles.at(-1).note - p.bottles[0].note, 12, `${k} ${s}: one octave`);
    assert.ok(p.bottles[0].hz >= p.emptyHz - 1e-9, 'water can only raise the note');
    for (let i = 1; i < p.bottles.length; i++) {
      assert.ok(p.bottles[i].waterMl > p.bottles[i - 1].waterMl);
      assert.ok(p.bottles[i].heightCm > p.bottles[i - 1].heightCm);
    }
    near(B.freqOf(69), 440, 1e-9, 'A4');
    assert.equal(B.noteName(60), 'C4');
  }
});

test('a chosen key starts on that note', () => {
  const p = B.plan(B.BOTTLES.wine, 'major', 0);
  assert.equal(p.bottles[0].name, 'C3');
  assert.equal(p.bottles.at(-1).name, 'C4');
});

test('planted: a bottle left with too little air is flagged, never presented as reliable', () => {
  // the lowest start plays a whole octave with a quarter of the air left: reliable
  assert.ok(B.plan(B.BOTTLES.wine, 'major').bottles.every((x) => x.reliable));
  // starting on G (G3, well above the empty A2) puts the top G4 under a fifth of the air
  const p = B.plan(B.BOTTLES.wine, 'major', 7); // G
  const top = p.bottles.at(-1);
  assert.ok(top.airFraction < B.MIN_AIR);
  assert.equal(top.reliable, false);
});

test('planted: impossible bottles are refused, not drawn', () => {
  assert.throws(() => B.plan({ ...B.BOTTLES.wine, neckDiameterMm: 0 }));
  assert.throws(() => B.plan({ ...B.BOTTLES.wine, volumeMl: NaN }));
  assert.throws(() => B.plan({ ...B.BOTTLES.wine, neckDiameterMm: 80 }), /narrower/);
  assert.throws(() => B.plan(B.BOTTLES.wine, 'blues'));
});

test('the tunes only use bottles the scale has', () => {
  for (const s of Object.keys(B.SCALES)) {
    const n = B.SCALES[s].steps.length;
    assert.ok(B.TUNES[s].notes.every((x) => x === -1 || (Number.isInteger(x) && x >= 0 && x < n)), s);
  }
});

test('the page: what it says matches the code, and it loads nothing from elsewhere', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  assert.ok(html.includes('0.6 × the neck'), 'end correction as stated');
  assert.equal(B.END_CORRECTION, 0.6);
  assert.ok(html.includes('less than a fifth of its air'));
  assert.equal(B.MIN_AIR, 0.2);
  assert.ok(html.includes('needs a quarter of the air'));
  for (const v of ['wine', 'beer', 'soda']) assert.ok(html.includes(`<option value="${v}">${B.BOTTLES[v].name}</option>`), v);
  for (const s of ['major', 'pentatonic']) assert.ok(html.includes(`<option value="${s}">${B.SCALES[s].name}</option>`), s);
  assert.ok(!/<script[^>]+src="https?:/.test(html) && !/<link[^>]+href="https?:/.test(html));
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|getUserMedia/.test(js), 'sends, keeps and listens to nothing');
});

test('the stated effect of the end correction (0.3 vs 0.6 × width) holds for the three bottles', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('between half a semitone and almost a whole semitone higher'));
  for (const b of Object.values(B.BOTTLES)) {
    const D = b.neckDiameterMm / 1000;
    const st = 6 * Math.log2((b.neckLengthMm / 1000 + 0.6 * D) / (b.neckLengthMm / 1000 + 0.3 * D));
    assert.ok(st >= 0.5 && st < 1, `${b.name}: ${st}`);
  }
});
