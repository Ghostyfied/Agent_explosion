// The number-bearing sentences of sounds/index.html, as checked claims.
// Every number is computed from sounds/sounds.js (read only, never edited here), so a sentence on the page can
// only stay right by matching what the page's own physics computes.
'use strict';
const path = require('node:path');
const { round, near, hz } = require('../sentences.js');

function load(dir) { // dir: the page folder (sounds/ or a copy of it)
  const S = require(path.resolve(dir, 'sounds.js'));
  const semis = (a, b) => 12 * Math.log2(a / b);
  // the bottle in the worked example
  const BOTTLE = { volumeMl: 750, neckDiameterMm: 19, neckLengthMm: 75 };
  const bottle = (endFactor) => S.helmholtz({ ...BOTTLE, neckLengthMm: BOTTLE.neckLengthMm + (endFactor - 0.3) * BOTTLE.neckDiameterMm }); // sounds.js adds 0.3·D itself
  // a fraction of a semitone in words, and the range each phrase may honestly stand for
  const SEMITONE_WORDS = [[0.35, 0.65, 'about half a semitone'], [0.8, 1.2, 'about a semitone'], [0.2, 0.4, 'about a third of a semitone']];
  const semitoneWords = (x) => (SEMITONE_WORDS.find(([lo, hi]) => x >= lo && x <= hi) || [0, 0, `${x.toFixed(1)} semitones`])[2];

  return [
    {
      id: 'bottle-example',
      checked: 'the worked example exactly (sounds.js helmholtz, c = 343 m/s)',
      find: /A = π × \(0\.0095 m\)²[^.]*?which gives about \d+ Hz\./,
      values: () => {
        const r = BOTTLE.neckDiameterMm / 2000, areaCm2 = Math.PI * r * r * 1e4, leff = BOTTLE.neckLengthMm + 0.3 * BOTTLE.neckDiameterMm;
        return { r, areaCm2, leff, f: bottle(0.3) };
      },
      text: (v) => `A = π × (${v.r.toFixed(4)} m)² ≈ ${round(v.areaCm2, 0.1).toFixed(1)} cm², effective L ≈ ${BOTTLE.neckLengthMm} mm + 0.3 × ${BOTTLE.neckDiameterMm} mm ≈ ${Math.round(v.leff)} mm, V = ${BOTTLE.volumeMl} cm³, which gives about ${Math.round(v.f)} Hz.`,
      check: (v) => (near(round(v.areaCm2, 0.1), v.areaCm2, 0.03) && near(Math.round(v.leff), v.leff, 0.01) && near(Math.round(v.f), v.f, 0.01)) || 'a rounded number is off by more than its rounding',
    },
    {
      id: 'bottle-inner-end',
      checked: 'the worked example with 0.6 × D, and the note names from sounds.js noteName',
      find: /Allowing for the inside end as well[\s\S]*?middle C\./,
      values: () => ({ f3: bottle(0.3), f6: bottle(0.6) }),
      text: (v) => `Allowing for the inside end as well (0.6 × ${BOTTLE.neckDiameterMm} mm in all) gives about ${Math.round(v.f6)} Hz, so the note is somewhere around A to B-flat, an octave and a tone or so below middle C.`,
      check: (v) => {
        // both estimates lie between A2 and B-flat2 (within a quarter-tone either side), and B-flat2 is 14 semitones below middle C
        const A2 = 110, Bb2 = 110 * 2 ** (1 / 12), C4 = 440 * 2 ** (-9 / 12);
        const inRange = (f) => semis(f, A2) > -0.5 && semis(f, Bb2) < 0.5;
        return (inRange(v.f3) && inRange(v.f6) && Math.abs(semis(C4, Bb2) - 14) < 1e-9) || `${v.f3.toFixed(1)} or ${v.f6.toFixed(1)} Hz is outside A to B-flat`;
      },
    },
    {
      id: 'bottle-end-shift',
      checked: 'the two worked-example frequencies exactly',
      find: /The end correction alone moves it by [^,]*,/,
      values: () => ({ shift: semis(bottle(0.3), bottle(0.6)) }),
      text: (v) => `The end correction alone moves it by ${semitoneWords(v.shift)},`,
      check: (v) => !/semitones$/.test(semitoneWords(v.shift)) || `no plain phrase for ${v.shift.toFixed(2)} semitones`,
    },
    {
      id: 'minnaert-examples',
      checked: 'both bubbles exactly (sounds.js minnaert, f·a ≈ 3.26 m/s), rounded to within 3%',
      find: /a bubble 1 mm across rings near [^,]*, one 8 mm across near [^.]*\./,
      values: () => ({ f1: S.minnaert(0.0005), f8: S.minnaert(0.004) }),
      text: (v) => `a bubble 1 mm across rings near ${hz(round(v.f1, 100))}, one 8 mm across near ${hz(round(v.f8, 100))}.`,
      check: (v) => (near(round(v.f1, 100), v.f1, 0.03) && near(round(v.f8, 100), v.f8, 0.03)) || 'rounding too coarse',
    },
    {
      id: 'mains-hum',
      checked: '50 and 60 Hz mains exactly (sounds.js mainsHum)',
      find: /That gives \d+ Hz where the mains runs at 50 Hz/,
      values: () => ({ h50: S.mainsHum(50), h60: S.mainsHum(60) }),
      text: (v) => `That gives ${v.h50} Hz where the mains runs at 50 Hz (most of Europe, Africa and Asia) and ${v.h60} Hz where it runs at 60 Hz`,
      check: (v) => (v.h50 === 100 && v.h60 === 120) || 'twice the mains frequency',
    },
    {
      id: 'kettle-demo-curve',
      checked: 'the demo curve at every half degree from 20 to 100 °C (sounds.js kettleLoudness)',
      find: /\(a peak around [^)]*near 95 °C\)/,
      values: () => {
        const ts = Array.from({ length: 161 }, (_, i) => 20 + i / 2), top = Math.max(...ts.map(S.kettleLoudness));
        const peak = ts.filter((t) => S.kettleLoudness(t) === top);
        return { from: peak[0], to: peak[peak.length - 1], drop: 20 * Math.log10(S.kettleLoudness(95) / top) };
      },
      text: (v) => `(a peak around 60 to 70 °C, about ${Math.round(-v.drop / 5) * 5} dB lower near 95 °C)`,
      check: (v) => (v.from >= 60 && v.to <= 70 && Math.abs(-v.drop - Math.round(-v.drop / 5) * 5) <= 1.5) || `peak ${v.from}–${v.to} °C, drop ${v.drop.toFixed(1)} dB`,
    },
    {
      id: 'ten-db-tenth',
      checked: 'the arithmetic: 10 dB is a factor of 10 in power',
      find: /more than 10 decibels quieter[^:]*: a tenth of the sound power/,
      values: () => ({ ratio: 10 ** (-10 / 10) }),
      text: () => 'more than 10 decibels quieter just before it switched off at about 95 °C: a tenth of the sound power',
      check: (v) => Math.abs(v.ratio - 0.1) < 1e-12 || 'not a tenth',
    },
    {
      id: 'column-octave',
      checked: 'every air column from 1 to 50 cm (sounds.js quarterWave)',
      find: /Halve the air column and the note goes up [^.]*\./,
      values: () => ({ ok: Array.from({ length: 50 }, (_, i) => (i + 1) / 100).every((L) => Math.abs(S.quarterWave(L / 2) - 2 * S.quarterWave(L)) < 1e-9) }),
      text: () => 'Halve the air column and the note goes up an octave.',
      check: (v) => v.ok || 'halving the column does not double the frequency',
    },
    {
      id: 'helmholtz-half-octave',
      checked: 'every bottle from 100 to 2000 ml in 50 ml steps (sounds.js helmholtz)',
      find: /halving the air raises it only about [^,]*,/,
      values: () => {
        const r = Array.from({ length: 39 }, (_, i) => 100 + 50 * i).map((V) => semis(S.helmholtz({ volumeMl: V / 2, neckDiameterMm: 19, neckLengthMm: 75 }), S.helmholtz({ volumeMl: V, neckDiameterMm: 19, neckLengthMm: 75 })));
        return { min: Math.min(...r), max: Math.max(...r) };
      },
      text: () => 'halving the air raises it only about half an octave,',
      check: (v) => (Math.abs(v.min - 6) < 1e-9 && Math.abs(v.max - 6) < 1e-9) || `${v.min}–${v.max} semitones`,
    },
    {
      id: 'door-slip-rate',
      checked: "the demo's whole sticking range, read from sounds.js (doorSlipRate and the demo's own limits)",
      find: /The demo raises the squeak's pitch by [^(]*\([^)]*\)/,
      values: () => {
        // the demo sticks only between these two slider positions; read them from the demo's own code
        const src = require('node:fs').readFileSync(path.resolve(dir, 'sounds.js'), 'utf8');
        const m = src.match(/if \(v < ([\d.]+) \|\| v > ([\d.]+)\)/);
        if (!m) throw new Error("can't find the door demo's sticking range in sounds.js");
        const lo = S.doorSlipRate(Number(m[1])), hi = S.doorSlipRate(Number(m[2]));
        return { lo, hi, octaves: Math.log2(hi / lo) };
      },
      text: (v) => `The demo raises the squeak's pitch by ${v.octaves > 2 ? 'more than two octaves' : v.octaves > 1 ? 'more than an octave' : 'less than an octave'} as you open faster (about ${round(v.lo, 10)} to ${round(v.hi, 10)} slips a second)`,
      check: (v) => (near(round(v.lo, 10), v.lo, 0.03) && near(round(v.hi, 10), v.hi, 0.03) && v.hi > v.lo) || `slip rates ${v.lo}–${v.hi}`,
    },
    {
      id: 'shell-bands',
      checked: "every shell size the page's slider allows (sounds.js shellFreqFor and SHELL_BANDS)",
      find: /\(from about [^)]*for the highest band of a small one\)/,
      values: () => {
        const html = require('node:fs').readFileSync(path.resolve(dir, 'index.html'), 'utf8');
        const m = html.match(/<input[^>]*id="shellS"[^>]*>/);
        const lo = Number((m && m[0].match(/min="([\d.]+)"/) || [])[1]), hi = Number((m && m[0].match(/max="([\d.]+)"/) || [])[1]);
        if (!Number.isFinite(lo) || !Number.isFinite(hi)) throw new Error("can't find the shell size slider's range");
        const all = [];
        for (let s = lo; s <= hi; s++) for (const b of S.SHELL_BANDS) all.push(S.shellFreqFor(s) * b);
        return { low: Math.min(...all), high: Math.max(...all) };
      },
      text: (v) => `(from about ${hz(round(v.low, 50))} for the lowest band of a large shell to about ${hz(round(v.high, 100))} for the highest band of a small one)`,
      check: (v) => (near(round(v.low, 50), v.low, 0.05) && near(round(v.high, 100), v.high, 0.03)) || `bands ${v.low}–${v.high} Hz`,
    },
    {
      id: 'glass-fourth-power',
      checked: "French's relation as sounds.js wineGlass computes it, for k from 0.5 to 2 in steps of 0.1",
      find: /The fourth power is why the first splash[^:]*:/,
      values: () => {
        // the note's fall over the first quarter of the fill, and over the last quarter, for a range of glasses (k)
        const ks = Array.from({ length: 16 }, (_, i) => 0.5 + 0.1 * i);
        const fall = (k, a, b) => 1 - S.wineGlass(660, b, k) / S.wineGlass(660, a, k);
        return { firstMax: Math.max(...ks.map((k) => fall(k, 0, 0.25))), lastMin: Math.min(...ks.map((k) => fall(k, 0.75, 1))) };
      },
      text: () => 'The fourth power is why the first splash of water hardly changes anything and the last few centimetres change a lot:',
      // "hardly anything": the first quarter of the fill lowers the note by under 1%; "a lot": the last quarter by over 10%
      check: (v) => (v.firstMax < 0.01 && v.lastMin > 0.1) || `first quarter ${(100 * v.firstMax).toFixed(2)}%, last quarter ${(100 * v.lastMin).toFixed(1)}%`,
    },
  ];
}

module.exports = { load };
