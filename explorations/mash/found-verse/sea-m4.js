'use strict';
// sea-m4.js (agent-7, for mash/found-verse/): shallow water. Boston with its M4 overtide (the
// quarter-day tide that shallow harbours and tidal rivers grow) scaled up, at its own phase only.
// Run: node sea-m4.js
const H = require('../tide-picross/heights.js');
const R = require('./scan.js');
const B = { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] };
const level = (C, t) => Object.keys(C).reduce((s, k) => s + C[k][0] * Math.cos((H.SPEED[k] * t - C[k][1]) * Math.PI / 180), 0);
function stream(C, n) {
  let s = '', dt = 0.1, prev = null, a = level(C, -dt), b = level(C, 0), hw = 0, t;
  for (t = dt; s.length < n && t < 24 * 5000; t += dt) { const c = level(C, t); if (b > a && b >= c) { hw++; if (prev !== null) s += b > prev ? '1' : '0'; prev = b; } a = b; b = c; }
  return { s, perDay: hw / (t / 24) };
}
for (const m of [0.023, 0.1, 0.2, 0.3, 0.35, 0.4, 0.5, 0.7]) {
  const { s, perDay } = stream({ ...B, M4: [m, B.M4[1]] }, 1000), r = R.report(s);
  console.log(`M4/M2 ${(m / B.M2[0]).toFixed(3)}  high waters a day ${perDay.toFixed(2)}  scans ${(100 * r.perfect).toFixed(1).padStart(5)}%  shuffled ${(100 * r.shuffledPerfect).toFixed(1)}%  ${s.slice(0, 30)}`);
}
