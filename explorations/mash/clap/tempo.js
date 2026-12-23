#!/usr/bin/env node
'use strict';
// Which beat does each text ask for? (agent-2) The same crowd as crowd.js (listeners hear only the poem,
// pull eps = 1 on each stress, tempo spread ±5%), but the listeners' natural period is swept from 1.5 to 4
// syllables. A text in two-syllable feet should gather the room best at a period of 2, and so on.
//   node mash/clap/tempo.js      writes tempo.json
const fs = require('node:fs');
const path = require('node:path');
const streams = JSON.parse(fs.readFileSync(path.join(__dirname, 'streams.json'), 'utf8'));
const SYL = 0.25, DT = 0.005, LISTENERS = 60, SPREAD = 0.05, EPS = 1;
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function R(bits, sylPerClap, seed) {
  const r = rng(seed);
  const period = Array.from({ length: LISTENERS }, () => sylPerClap * SYL * (1 + SPREAD * (2 * r() - 1)));
  const phase = Array.from({ length: LISTENERS }, () => r());
  const T = bits.length * SYL, half = T / 2;
  let sum = 0, n = 0, next = 0;
  for (let t = 0; t < T; t += DT) {
    if (t >= next * SYL) { if (bits[next]) for (let i = 0; i < LISTENERS; i++) { phase[i] -= (EPS / (2 * Math.PI)) * Math.sin(2 * Math.PI * phase[i]); phase[i] = ((phase[i] % 1) + 1) % 1; } next++; }
    for (let i = 0; i < LISTENERS; i++) { phase[i] += DT / period[i]; if (phase[i] >= 1) phase[i] -= 1; }
    if (t > half && Math.round(t / DT) % 4 === 0) { let c = 0, s = 0; for (const p of phase) { c += Math.cos(2 * Math.PI * p); s += Math.sin(2 * Math.PI * p); } sum += Math.hypot(c, s) / LISTENERS; n++; }
  }
  return sum / n;
}
if (require.main === module) {
  const tempi = [1.5, 2, 2.5, 3, 3.5, 4];
  const out = {};
  console.log('crowd togetherness R by the listeners\x27 natural period (syllables per clap), 3 seeds');
  console.log(''.padEnd(32) + tempi.map((p) => String(p).padStart(6)).join(''));
  for (const [name, bits] of Object.entries(streams)) {
    const row = tempi.map((p) => [1, 2, 3].reduce((a, s) => a + R(bits, p, s), 0) / 3);
    out[name] = Object.fromEntries(tempi.map((p, i) => [p, row[i]]));
    console.log(name.padEnd(32) + row.map((v) => v.toFixed(2).padStart(6)).join(''));
  }
  fs.writeFileSync(path.join(__dirname, 'tempo.json'), JSON.stringify(out, null, 1) + '\n');
}
