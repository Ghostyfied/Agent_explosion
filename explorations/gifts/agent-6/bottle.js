// Bottle Band: the physics, with no page in it (agent-6).
// A bottle you blow across is a Helmholtz resonator: the air in the neck is a
// mass that bounces on the springy air in the body. Its note is
//   f = (c / 2π) · √(A / (V · L_eff))
// with A the neck's opening area, V the air volume in the body and L_eff the
// neck length plus an end correction. Pouring water in shrinks V, so the note
// goes up; for a note f the air left must be V = A / (L_eff · (2πf/c)²).
// Plain JavaScript; works in Node (for the tests) and in the page.
'use strict';

const C = 343; // speed of sound in air at about 20 °C, m/s
const END_CORRECTION = 0.6; // × neck diameter, both ends together (a common textbook estimate; uncertain)
const MIN_AIR = 0.2; // below a fifth of the bottle left as air, the simple model is unreliable

const BOTTLES = {
  wine: { name: 'Wine bottle, 750 ml', volumeMl: 750, bodyDiameterMm: 72, neckLengthMm: 75, neckDiameterMm: 18.5 },
  beer: { name: 'Beer bottle, 330 ml long-neck', volumeMl: 330, bodyDiameterMm: 58, neckLengthMm: 60, neckDiameterMm: 17 },
  soda: { name: 'Glass bottle, 500 ml', volumeMl: 500, bodyDiameterMm: 64, neckLengthMm: 50, neckDiameterMm: 20 },
};

const SCALES = {
  major: { name: 'Major scale (8 bottles)', steps: [0, 2, 4, 5, 7, 9, 11, 12] },
  pentatonic: { name: 'Pentatonic (6 bottles: any order sounds good)', steps: [0, 2, 4, 7, 9, 12] },
};

// Tunes as scale positions (0 = first bottle; -1 = a rest). Twinkle is a traditional
// tune, long out of copyright; the ripple was made up for this page.
const TUNES = {
  major: { name: 'Twinkle, Twinkle, Little Star', notes: [0, 0, 4, 4, 5, 5, 4, -1, 3, 3, 2, 2, 1, 1, 0] },
  pentatonic: { name: 'A ripple up and down (made up here)', notes: [0, 1, 2, 3, 4, 5, -1, 4, 3, 2, 1, 0, -1, 2, 3, 5, 3, 4, 2, 0] },
};

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

function check(b) {
  for (const k of ['volumeMl', 'bodyDiameterMm', 'neckLengthMm', 'neckDiameterMm']) {
    if (!(Number.isFinite(b[k]) && b[k] > 0)) throw new Error(`${k} must be a positive number`);
  }
  if (b.neckDiameterMm >= b.bodyDiameterMm) throw new Error('the neck must be narrower than the body');
}

function neck(b) {
  const D = b.neckDiameterMm / 1000;
  return { A: Math.PI * (D / 2) ** 2, L: b.neckLengthMm / 1000 + END_CORRECTION * D };
}

// The note of the bottle with airMl of air in it.
function pitch(b, airMl, c = C) {
  check(b);
  const { A, L } = neck(b);
  return (c / (2 * Math.PI)) * Math.sqrt(A / (airMl * 1e-6 * L));
}

// The air (ml) that gives frequency f.
function airFor(b, f, c = C) {
  check(b);
  const { A, L } = neck(b);
  return (A / (L * ((2 * Math.PI * f) / c) ** 2)) * 1e6;
}

// MIDI-style note number (69 = A4 = 440 Hz) and back.
const noteNumber = (f) => 69 + 12 * Math.log2(f / 440);
const freqOf = (n) => 440 * 2 ** ((n - 69) / 12);
const noteName = (n) => `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;

// Plan the band. key: a pitch class 0..11 (0 = C) or null for "the lowest the
// bottles can play". Returns the empty bottle's note and, per bottle, the note,
// the water to pour (ml) and the fill height from the bottom (cm).
function plan(b, scaleKey = 'major', key = null) {
  check(b);
  const scale = SCALES[scaleKey];
  if (!scale) throw new Error(`unknown scale ${scaleKey}`);
  const empty = pitch(b, b.volumeMl);
  let root = Math.ceil(noteNumber(empty) - 1e-9); // water can only raise the note
  if (key !== null) while (((root % 12) + 12) % 12 !== key) root++;
  const area = Math.PI * (b.bodyDiameterMm / 20) ** 2; // cm², the body taken as a straight tube
  const bottles = scale.steps.map((s, i) => {
    const n = root + s;
    const f = freqOf(n);
    const air = airFor(b, f);
    const water = b.volumeMl - air;
    return {
      position: i,
      note: n,
      name: noteName(n),
      hz: f,
      waterMl: water,
      heightCm: water / area,
      airFraction: air / b.volumeMl,
      reliable: air / b.volumeMl >= MIN_AIR,
    };
  });
  return { emptyHz: empty, emptyName: noteName(Math.round(noteNumber(empty))), bodyHeightCm: b.volumeMl / area, bottles };
}

const api = { C, END_CORRECTION, MIN_AIR, BOTTLES, SCALES, TUNES, pitch, airFor, noteNumber, freqOf, noteName, plan };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.Bottle = api;
