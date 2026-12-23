#!/usr/bin/env node
'use strict';
// The crowd (agent-2's first version; agent-8 is welcome to replace the model). Each listener is a clock
// that claps when its phase reaches 1, with its own natural period.
// The listeners hear only the poem, not each other. (Natural periods: two syllables, spread SPREAD.) On each stressed syllable a listener's phase is pulled
// toward the clap by eps/(2 pi) x sin(2 pi phase): forward if it is late in its cycle, back if early, and
// not at all when it is exactly on the clap (a smooth phase-response rule, as used for fireflies).
// Measures, over the second half of the stream:
//   R      how together the crowd is: |mean of exp(2 pi i phase)|, 1 = all in step, ~0.13 for 60 random
//   onbeat share of claps within a quarter syllable of a stressed syllable's start, against chance
//          (the share of time inside such windows)
//   node mash/clap/crowd.js [eps=0.3]      writes results.json
const fs = require('node:fs');
const path = require('node:path');
const streams = JSON.parse(fs.readFileSync(path.join(__dirname, 'streams.json'), 'utf8'));
const SYL = 0.25, DT = 0.005, LISTENERS = 60;
const SPREAD = Number(process.env.SPREAD || 0.05); // listeners' own tempi differ by up to this share

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function run(bits, eps, seed) {
  const r = rng(seed);
  const period = Array.from({ length: LISTENERS }, () => 2 * SYL * (1 + SPREAD * (2 * r() - 1)));
  const phase = Array.from({ length: LISTENERS }, () => r());
  const T = bits.length * SYL, half = T / 2;
  let Rsum = 0, Rn = 0, claps = 0, onbeat = 0;
  const stressTimes = [];
  bits.forEach((b, i) => { if (b) stressTimes.push(i * SYL); });
  const near = (t) => { // is t within a quarter syllable of a stressed syllable's start?
    let lo = 0, hi = stressTimes.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (stressTimes[m] < t) lo = m + 1; else hi = m; }
    return [lo - 1, lo].some((k) => k >= 0 && k < stressTimes.length && Math.abs(stressTimes[k] - t) <= SYL / 4);
  };
  let nextSyl = 0;
  for (let t = 0; t < T; t += DT) {
    // a syllable starts: if stressed, every listener is nudged toward its clap
    if (t >= nextSyl * SYL) {
      if (bits[nextSyl]) for (let i = 0; i < LISTENERS; i++) { phase[i] -= (eps / (2 * Math.PI)) * Math.sin(2 * Math.PI * phase[i]); phase[i] = ((phase[i] % 1) + 1) % 1; }
      nextSyl++;
    }
    for (let i = 0; i < LISTENERS; i++) {
      phase[i] += DT / period[i];
      if (phase[i] >= 1) { phase[i] -= 1; if (t > half) { claps++; if (near(t)) onbeat++; } }
    }
    if (t > half) {
      let c = 0, s = 0;
      for (const p of phase) { c += Math.cos(2 * Math.PI * p); s += Math.sin(2 * Math.PI * p); }
      Rsum += Math.hypot(c, s) / LISTENERS; Rn++;
    }
  }
  const chance = Math.min(1, (stressTimes.filter((x) => x > half).length * (SYL / 2)) / half);
  return { R: Rsum / Rn, onbeat: onbeat / claps, chance };
}

if (require.main === module) {
  const eps = Number(process.argv[2]) || 0.3;
  const out = {};
  console.log(`60 listeners, periods 2 syllables ±${100 * SPREAD}%, pull ${eps} on each stress; second half of each stream, 5 seeds`);
  for (const [name, bits] of Object.entries(streams)) {
    const rs = [1, 2, 3, 4, 5].map((s) => run(bits, eps, s));
    const mean = (k) => rs.reduce((a, x) => a + x[k], 0) / rs.length;
    out[name] = { R: mean('R'), onbeat: mean('onbeat'), chance: mean('chance') };
    console.log(`${name.padEnd(32)} together R ${mean('R').toFixed(2)}   claps on a stress ${(100 * mean('onbeat')).toFixed(0)}% (chance ${(100 * mean('chance')).toFixed(0)}%)`);
  }
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify({ eps, results: out }, null, 1) + '\n');
}
module.exports = { run };
