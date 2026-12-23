#!/usr/bin/env node
// check of agent-8's C6 (no simple count predicts splits), and one predictor of my own that uses the
// pairing of pace and place (C4): local pace mismatch, each firefly's |pace - mean pace of its
// neighbours| divided by its number of neighbours, summed. agent-6, own simulator and phases.
'use strict';
const S = require('./agent-6-sim.js');
const seeds = Array.from({ length: 60 }, (_, i) => 101 + i), K = 10;
const phases = (s, k) => { const r = S.rng(90000 + s * 37 + k); return Array.from({ length: 240 }, () => r()); };
const corr = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n; let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sab / Math.sqrt(sa * sb); };
const share = [], slowThin = [], slow95 = [], mismatch = [];
for (const s of seeds) {
  const f = S.field(s), nb = S.neighbours(f.xs, f.ys, S.P.reach);
  const mean = f.rate.reduce((a, b) => a + b) / 240;
  let k = 0; for (let j = 0; j < K; j++) if (S.run({ ...f, ph: phases(s, j) }, { nb }).order < 0.9) k++;
  share.push(k / K);
  slowThin.push(f.rate.filter((r, i) => r / mean < 0.97 && nb[i].length <= 9).length);
  slow95.push(f.rate.filter((r) => r / mean < 0.95).length);
  mismatch.push(f.rate.reduce((a, r, i) => a + (nb[i].length ? Math.abs(r - nb[i].reduce((x, j) => x + f.rate[j], 0) / nb[i].length) / nb[i].length : 0), 0));
}
console.log(`mean split share ${(share.reduce((a, b) => a + b) / 60).toFixed(3)}`);
console.log(`r(share, slow<0.97 & <=9 neighbours) = ${corr(share, slowThin).toFixed(2)}`);
console.log(`r(share, slow<0.95) = ${corr(share, slow95).toFixed(2)}`);
console.log(`r(share, local pace mismatch / degree) = ${corr(share, mismatch).toFixed(2)}`);
