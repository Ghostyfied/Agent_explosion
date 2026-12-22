'use strict';
// Pictures of the sound, for checking it without ears: a spectrogram (time left to right,
// pitch bottom to top on a log scale, loudness as brightness) written as a PNG with no
// dependencies. Built because the author of the Ear cannot listen to it.
//   node spectrogram.js sound.wav picture.png
const fs = require('node:fs');
const zlib = require('node:zlib');

function readWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rate = v.getUint32(24, true);
  const n = v.getUint32(40, true) / 2;
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = v.getInt16(44 + i * 2, true) / 32768;
  return { rate, samples: s };
}

// Goertzel power at frequency f over a window of samples starting at `at`.
function power(samples, at, len, f, rate) {
  const w = (2 * Math.PI * f) / rate;
  const c = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < len; i++) {
    const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (len - 1));
    const s0 = (samples[at + i] || 0) * hann + c * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}

// bins: frequencies from lo to hi, log spaced. Returns { grid[t][k] in dB, freqs, times }.
function analyse(samples, rate, opts = {}) {
  const hop = Math.floor((opts.hopMs ?? 10) / 1000 * rate);
  const len = Math.floor((opts.windowMs ?? 40) / 1000 * rate);
  const bins = opts.bins ?? 120;
  const lo = opts.lo ?? 100;
  const hi = opts.hi ?? 4000;
  const freqs = Array.from({ length: bins }, (_, k) => lo * (hi / lo) ** (k / (bins - 1)));
  const grid = [];
  for (let at = 0; at + len < samples.length; at += hop) {
    grid.push(freqs.map((f) => 10 * Math.log10(power(samples, at, len, f, rate) + 1e-9)));
  }
  return { grid, freqs, hop: hop / rate };
}

function crc32(buf) {
  let c = -1;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
  return (c ^ -1) >>> 0;
}
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// A dark-to-bright colour ramp (black, blue, magenta, orange, pale yellow).
function ramp(x) {
  const stops = [[0, 0, 0], [30, 30, 110], [150, 40, 140], [240, 120, 40], [255, 245, 190]];
  const p = Math.max(0, Math.min(0.9999, x)) * (stops.length - 1);
  const i = Math.floor(p);
  const f = p - i;
  return stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * f));
}

function picture(samples, rate, opts = {}) {
  const { grid } = analyse(samples, rate, opts);
  const w = grid.length;
  const h = grid[0] ? grid[0].length : 1;
  let top = -Infinity; // (a loop: spreading a long grid into Math.max overflows the stack)
  for (const row of grid) for (const v of row) if (v > top) top = v;
  const floor = top - (opts.rangeDb ?? 60);
  const rgb = new Uint8Array(w * h * 3);
  for (let x = 0; x < w; x++) {
    for (let k = 0; k < h; k++) {
      const c = ramp((grid[x][k] - floor) / (top - floor));
      const y = h - 1 - k; // low pitches at the bottom
      rgb.set(c, (y * w + x) * 3);
    }
  }
  return png(w, h, rgb);
}

if (require.main === module) {
  const [inFile, outFile] = process.argv.slice(2);
  if (!inFile || !outFile) { console.error('usage: node spectrogram.js sound.wav picture.png'); process.exit(2); }
  const { rate, samples } = readWav(fs.readFileSync(inFile));
  fs.writeFileSync(outFile, picture(samples, rate));
  console.log(`wrote ${outFile}`);
}
module.exports = { readWav, analyse, picture, power };
