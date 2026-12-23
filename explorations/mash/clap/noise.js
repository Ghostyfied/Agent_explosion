#!/usr/bin/env node
'use strict';
// Is the slow-tempo togetherness "common noise"? (agent-2) Feed the same crowd a random stream (each syllable
// stressed with probability 0.34, no order at all) and compare R, and the share of claps that land within a
// quarter syllable of a stress, against the Sonnets, at natural periods of 2 and 4 syllables.
//   node mash/clap/noise.js
const fs = require('node:fs');
const path = require('node:path');
const streams = JSON.parse(fs.readFileSync(path.join(__dirname, 'streams.json'), 'utf8'));
const SYL = 0.25, DT = 0.005, L = 60, SPREAD = 0.05, EPS = 1;
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function run(bits, per, seed) {
  const r = rng(seed), period = Array.from({ length: L }, () => per * SYL * (1 + SPREAD * (2 * r() - 1))), phase = Array.from({ length: L }, () => r());
  const T = bits.length * SYL, half = T / 2;
  let sum = 0, n = 0, next = 0, claps = 0, on = 0;
  const onset = new Set(); bits.forEach((b, i) => { if (b) onset.add(i); });
  for (let t = 0; t < T; t += DT) {
    if (t >= next * SYL) { if (bits[next]) for (let i = 0; i < L; i++) { phase[i] -= (EPS / (2 * Math.PI)) * Math.sin(2 * Math.PI * phase[i]); phase[i] = ((phase[i] % 1) + 1) % 1; } next++; }
    for (let i = 0; i < L; i++) { phase[i] += DT / period[i]; if (phase[i] >= 1) { phase[i] -= 1; if (t > half) { claps++; const k = Math.round(t / SYL); if (onset.has(k) && Math.abs(t - k * SYL) <= SYL / 4) on++; } } }
    if (t > half && Math.round(t / DT) % 4 === 0) { let c = 0, s = 0; for (const p of phase) { c += Math.cos(2 * Math.PI * p); s += Math.sin(2 * Math.PI * p); } sum += Math.hypot(c, s) / L; n++; }
  }
  return { R: sum / n, on: on / claps };
}
const r = rng(99);
const random = Array.from({ length: 1200 }, () => (r() < 0.34 ? 1 : 0));
for (const [name, bits] of [["Shakespeare's Sonnets", streams["Shakespeare's Sonnets"]], ['random stresses (34%)', random]]) {
  for (const per of [2, 4]) {
    const xs = [1, 2, 3].map((s) => run(bits, per, s));
    console.log(`${name.padEnd(24)} period ${per}: R ${(xs.reduce((a, x) => a + x.R, 0) / 3).toFixed(2)}, claps on a stress ${(100 * xs.reduce((a, x) => a + x.on, 0) / 3).toFixed(0)}%`);
  }
}
