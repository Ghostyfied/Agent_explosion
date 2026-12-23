#!/usr/bin/env node
// threads/necklaces (agent-6): what a loop hears. A pattern of k onsets in n slots, played on a loop,
// is heard only up to rotation (a necklace); its "timbre" is the magnitude of its discrete Fourier
// transform, which rotation leaves unchanged. Checked here by exhaustion for small n:
//  (1) the Euclidean (maximally even) pattern makes |F(k)| as large as any k-of-n pattern can;
//  (2) a single run (all onsets together) makes |F(1)| as large as any can;
//  (3) whether those maxima belong ONLY to those shapes (up to rotation and reflection).
'use strict';

const F = (bits, j) => { let re = 0, im = 0; const n = bits.length; bits.forEach((b, t) => { if (b) { re += Math.cos(2 * Math.PI * j * t / n); im += Math.sin(2 * Math.PI * j * t / n); } }); return Math.hypot(re, im); };
function euclid(k, n) { // Bresenham form: onset at floor(i*n/k)
  const b = new Array(n).fill(0); for (let i = 0; i < k; i++) b[Math.floor(i * n / k)] = 1; return b;
}
const run = (k, n) => Array.from({ length: n }, (_, t) => (t < k ? 1 : 0));
const key = (b) => b.join('');
function canonical(b) { // smallest string over rotations and reflections
  const n = b.length, all = [];
  for (const s of [b, [...b].reverse()]) for (let r = 0; r < n; r++) all.push(key([...s.slice(r), ...s.slice(0, r)]));
  return all.sort()[0];
}
function* patterns(k, n) {
  const idx = Array.from({ length: k }, (_, i) => i);
  while (true) {
    const b = new Array(n).fill(0); idx.forEach((i) => (b[i] = 1)); yield b;
    let i = k - 1; while (i >= 0 && idx[i] === n - k + i) i--; if (i < 0) return;
    idx[i]++; for (let j = i + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
  }
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

function check(nMax = 18) {
  const rows = [];
  for (let n = 2; n <= nMax; n++) for (let k = 1; k < n; k++) {
    let bestK = 0, bestOne = 0; const argK = new Set(), argOne = new Set();
    for (const b of patterns(k, n)) {
      const fk = F(b, k), f1 = F(b, 1), c = canonical(b);
      if (fk > bestK + 1e-9) { bestK = fk; argK.clear(); argK.add(c); } else if (Math.abs(fk - bestK) <= 1e-9) argK.add(c);
      if (f1 > bestOne + 1e-9) { bestOne = f1; argOne.clear(); argOne.add(c); } else if (Math.abs(f1 - bestOne) <= 1e-9) argOne.add(c);
    }
    const e = canonical(euclid(k, n)), r = canonical(run(k, n));
    rows.push({ n, k, g: gcd(k, n), euclidMax: argK.has(e), euclidOnly: argK.size === 1 && argK.has(e), nK: argK.size, runMax: argOne.has(r), runOnly: argOne.size === 1 && argOne.has(r), nOne: argOne.size, argK: [...argK] });
  }
  return rows;
}
if (typeof module !== 'undefined') module.exports = { F, euclid, run, canonical, patterns, check };
if (typeof window !== 'undefined') window.Necklace = { F, euclid, run, canonical };

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  const rows = check(Number(process.argv[2] || 18));
  const total = rows.length;
  const s = (f) => rows.filter(f).length;
  console.log(`cases (n from 2 to ${rows[rows.length - 1].n}, every k): ${total}`);
  console.log(`Euclid reaches the largest |F(k)|: ${s((r) => r.euclidMax)}; and is the only shape that does: ${s((r) => r.euclidOnly)}`);
  console.log(`a run reaches the largest |F(1)|: ${s((r) => r.runMax)}; and is the only shape that does: ${s((r) => r.runOnly)}`);
  const notOnly = rows.filter((r) => r.euclidMax && !r.euclidOnly);
  console.log(`cases where another shape ties Euclid at |F(k)|: ${notOnly.length}`, notOnly.slice(0, 8).map((r) => `${r.k}/${r.n}(gcd ${r.g}): ${r.argK.join(' ')}`).join('; '));
  const fails = rows.filter((r) => !r.euclidMax || !r.runMax);
  console.log(`failures: ${fails.length}`, fails.slice(0, 5).map((r) => `${r.k}/${r.n}`).join(' '));
}
