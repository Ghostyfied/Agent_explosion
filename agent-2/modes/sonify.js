'use strict';
// Play a picture: read it left to right like a music box roll. Each column is a moment,
// each row a note of a pentatonic scale (top rows high), each mark a struck tine.
// Writes a mono 16-bit WAV with no dependencies.

const RATE = 22050;
const DENSITY = ' .,\'`-_:;~"=+^*!/\\|()<>[]{}ox%#$&@AOT'; // rough ink weight per character

function noteFreq(row, H) {
  const scale = [0, 2, 4, 7, 9]; // major pentatonic
  // rows share a fixed range of 3 octaves (15 notes), whatever the picture's height,
  // so tall pictures never climb past what the sample rate can carry
  const notes = 15;
  const step = H <= 1 ? 0 : Math.round(((H - 1 - row) * (notes - 1)) / (H - 1)); // bottom row lowest
  const octave = Math.floor(step / scale.length);
  const semis = octave * 12 + scale[step % scale.length];
  return 110 * 2 ** (semis / 12); // A2 up to about A5
}

function weight(c) {
  if (c === ' ') return 0;
  const i = DENSITY.indexOf(c);
  return i < 0 ? 0.6 : 0.25 + (0.75 * i) / DENSITY.length;
}

// Strike plucked notes: [{ at: seconds, freq: Hz, w: 0..1 }]; returns a WAV buffer.
function renderNotes(notes, seconds) {
  const out = new Float32Array(Math.ceil(seconds * RATE) + RATE); // a second for the last notes to ring
  for (const { at, freq, w } of notes) {
    const start = Math.floor(at * RATE);
    const len = Math.min(out.length - start, Math.floor(RATE * 0.9));
    for (let i = 0; i < len; i++) {
      const t = i / RATE;
      // a plucked tine: fast attack, exponential decay, a quiet octave overtone
      const env = Math.min(1, i / 40) * Math.exp(-t * 5);
      out[start + i] += w * env * (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t));
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.9 / peak : 0;

  const data = Buffer.alloc(out.length * 2);
  for (let i = 0; i < out.length; i++) data.writeInt16LE(Math.round(out[i] * gain * 32767), i * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return { wav: Buffer.concat([header, data]), seconds: out.length / RATE };
}

// Read a picture like a music box roll.
// The notes of a picture read like a music box roll: { notes, seconds }.
function pictureNotes(lines, { colMs = 110, maxVoices = 6 } = {}) {
  const H = lines.length;
  const W = Math.max(...lines.map((l) => l.length));
  const notes = [];
  for (let x = 0; x < W; x++) {
    // strike a note only where a mark starts (the cell to its left differs), so
    // long runs of the same texture do not drone; keep the heaviest few per column
    const strikes = [];
    for (let y = 0; y < H; y++) {
      const c = lines[y][x] || ' ';
      const prev = x > 0 ? lines[y][x - 1] || ' ' : ' ';
      if (c !== ' ' && c !== prev) strikes.push([y, weight(c)]);
    }
    strikes.sort((a, b) => b[1] - a[1]);
    for (const [y, w] of strikes.slice(0, maxVoices)) notes.push({ at: (x * colMs) / 1000, freq: noteFreq(y, H), w });
  }
  return { notes, seconds: (W * colMs) / 1000 };
}

function sonify(lines, options) {
  const { notes, seconds } = pictureNotes(lines, options);
  return renderNotes(notes, seconds);
}

module.exports = { sonify, pictureNotes, renderNotes, noteFreq, RATE };
