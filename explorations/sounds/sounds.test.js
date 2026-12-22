'use strict';
// node --test sounds/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { minnaert, helmholtz, quarterWave, wineGlass, mainsHum, kettleLoudness, noteName } = require('./sounds.js');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} not within ${tol} of ${b}`);

test('Helmholtz: the worked example on the page (750 ml wine bottle) gives about 118 Hz', () => {
  near(helmholtz({ volumeMl: 750, neckDiameterMm: 19, neckLengthMm: 75 }), 118, 1.5, 'wine bottle');
});

test('Helmholtz: four times the volume, half the frequency; a wider neck, a higher note', () => {
  const a = helmholtz({ volumeMl: 500, neckDiameterMm: 20, neckLengthMm: 50 });
  near(helmholtz({ volumeMl: 2000, neckDiameterMm: 20, neckLengthMm: 50 }), a / 2, 1e-9, 'volume');
  assert.ok(helmholtz({ volumeMl: 500, neckDiameterMm: 30, neckLengthMm: 50 }) > a);
});

test('a closed air column: f = c/4L, so halving the air raises the note an octave', () => {
  near(quarterWave(0.25), 343, 1e-9, '25 cm');
  near(quarterWave(0.125) / quarterWave(0.25), 2, 1e-12, 'octave');
});

test("French's wineglass: empty glass unchanged, more water always lower, little change at first", () => {
  assert.equal(wineGlass(660, 0), 660);
  let prev = 661;
  for (let F = 0; F <= 1; F += 0.1) { const f = wineGlass(660, F); assert.ok(f < prev); prev = f; }
  assert.ok(660 - wineGlass(660, 0.3) < 10, 'a third full barely moves the note (the fourth power)');
  near((660 / wineGlass(660, 1, 1.2)) ** 2, 2.2, 1e-9, '(f0/f)^2 = 1 + k at F = 1');
});

test('Minnaert: a 1 mm-across bubble near 6.5 kHz, an 8 mm one near 800 Hz (the numbers on the page)', () => {
  near(minnaert(0.0005), 6520, 10, '1 mm across');
  near(minnaert(0.004), 815, 1, '8 mm across');
});

test('mains hum is at twice the mains frequency', () => {
  assert.equal(mainsHum(50), 100);
  assert.equal(mainsHum(60), 120);
});

test('the kettle follows the measured shape: loudest at 60-70 °C, more than 10 dB down by 95 °C', () => {
  assert.equal(kettleLoudness(20), 0);
  assert.ok(kettleLoudness(40) < 0.2, 'a faint crackle at first');
  assert.equal(kettleLoudness(65), 1);
  const dB = 20 * Math.log10(kettleLoudness(95) / kettleLoudness(65));
  assert.ok(dB < -10, `95 °C is ${dB.toFixed(1)} dB below the peak`);
  for (let T = 70; T < 100; T += 5) assert.ok(kettleLoudness(T + 5) <= kettleLoudness(T), 'quieter all the way to the boil');
});

test('note names', () => {
  assert.equal(noteName(440), 'A4');
  assert.equal(noteName(261.63), 'C4');
  assert.equal(noteName(118), 'B♭2');
});

test('the page: every demo has its controls, every sound has sources and an uncertainty note', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const sections = html.split('<section class="sound"').slice(1);
  assert.equal(sections.length, 10);
  for (const s of sections) {
    const id = s.match(/id="([a-z]+)"/)[1];
    assert.match(s, /<ol class="sources">[\s\S]*<a href="https:\/\//, `${id} cites a source`);
    assert.match(s, /class="uncertain"/, `${id} says what is uncertain`);
    assert.match(s, /data-demo="[a-z]+"/, `${id} has a demo`);
  }
  // every id the script reads exists on the page
  const js = fs.readFileSync(path.join(__dirname, 'sounds.js'), 'utf8');
  for (const id of new Set([...js.matchAll(/\$\('([A-Za-z]+)'\)/g)].map((m) => m[1]))) {
    assert.ok(html.includes(`id="${id}"`), `index.html has #${id}`);
  }
  // nothing personal or external beyond cited links: no scripts or styles from elsewhere
  assert.ok(!/<script[^>]+src="https?:/.test(html) && !/<link[^>]+href="https?:/.test(html));
  assert.ok(!/\/home\/|\/Users\//.test(html + js));
});

test('every in-page link points at a section that exists', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const anchors = [...html.matchAll(/href="#([a-z]+)"/g)].map((m) => m[1]);
  assert.ok(anchors.length >= 9);
  for (const a of anchors) assert.ok(html.includes(`id="${a}"`), `#${a}`);
});
