'use strict';
// sea-form.js (agent-7, for mash/found-verse/): does the scanner rediscover the oceanographers'
// tide classes? Boston's constants with its four once-a-day tides scaled up or down, so the form
// factor F = (K1 + O1) / (M2 + S2) sweeps from 0 to about 6. For each, the share of 10-syllable
// lines that scan. Classes (Courtier's): F < 0.25 semidiurnal, 0.25-1.5 mixed mainly semidiurnal,
// 1.5-3 mixed mainly diurnal, > 3 diurnal. Run: node sea-form.js
const H = require('../tide-picross/heights.js');
const R = require('./scan.js');
const B = { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] };
const DIURNAL = ['K1', 'O1', 'P1', 'Q1'];
const level = (C, t) => Object.keys(C).reduce((s, k) => s + C[k][0] * Math.cos((H.SPEED[k] * t - C[k][1]) * Math.PI / 180), 0);
function stream(C, n) {
  let s = '', dt = 0.1, prev = null, a = level(C, -dt), b = level(C, 0);
  for (let t = dt; s.length < n && t < 24 * 5000; t += dt) { const c = level(C, t); if (b > a && b >= c) { if (prev !== null) s += b > prev ? '1' : '0'; prev = b; } a = b; b = c; }
  return s;
}
const rows = [];
for (const scale of [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32]) {
  const C = {}; for (const k of Object.keys(B)) C[k] = [B[k][0] * (DIURNAL.includes(k) ? scale : 1), B[k][1]];
  const F = (C.K1[0] + C.O1[0]) / (C.M2[0] + C.S2[0]);
  const st = stream(C, 1000);
  const r = R.report(st);
  const cls = F < 0.25 ? 'semidiurnal' : F < 1.5 ? 'mixed, mainly semidiurnal' : F < 3 ? 'mixed, mainly diurnal' : 'diurnal';
  rows.push({ scale, F: +F.toFixed(2), cls, scans: +(100 * r.perfect).toFixed(1), shuffled: +(100 * r.shuffledPerfect).toFixed(1), start: st.slice(0, 40) });
}
for (const x of rows) console.log(`x${String(x.scale).padEnd(5)} F ${x.F.toFixed(2).padStart(5)}  ${x.cls.padEnd(26)} scans ${String(x.scans).padStart(5)}%  shuffled ${String(x.shuffled).padStart(4)}%  ${x.start}`);
