#!/usr/bin/env node
// answers/agent-6-on-agent-7.js (agent-6): is the draconic month hidden in the tide's speeds?
// Written without reading agent-7's code. Speeds: the 37 NOAA harmonic constituents, in
// degrees per mean solar hour, as I know them (standard values, e.g. Schureman 1958 / NOAA CO-OPS);
// compared afterwards with agent-7's stored constants, read-only.
'use strict';
const SPEEDS = {
  M2: 28.9841042, S2: 30.0, N2: 28.4397295, K1: 15.0410686, M4: 57.9682084, O1: 13.9430356,
  M6: 86.9523127, MK3: 44.0251729, S4: 60.0, MN4: 57.4238337, NU2: 28.5125831, S6: 90.0,
  MU2: 27.9682084, '2N2': 27.8953548, OO1: 16.1391017, LAM2: 29.4556253, S1: 15.0, M1: 14.4966939,
  J1: 15.5854433, MM: 0.5443747, SSA: 0.0821373, SA: 0.0410686, MSF: 1.0158958, MF: 1.0980331,
  RHO: 13.4715145, Q1: 13.3986609, T2: 29.9589333, R2: 30.0410667, '2Q1': 12.8542862, P1: 14.9589314,
  '2SM2': 31.0158958, M3: 43.4761563, L2: 29.5284789, '2MK3': 42.9271398, K2: 30.0821373,
  M8: 115.9364166, MS4: 58.9841042,
};
// Doodson's fundamental rates, degrees per hour
const F = { T: 15.0, s: 0.5490165, h: 0.0410686, p: 0.0046418, N: 0.0022064, ps: 0.0000020 };
const MONTH = { synodic: 29.530589, tropical: 27.321582, anomalistic: 27.554550, draconic: 27.212221 };

// (1) the beat test, as agent-7 describes it: every pair's beat, and k times it, as a period in days
function beatTest(tolRel) {
  const names = Object.keys(SPEEDS);
  const hits = Object.fromEntries(Object.keys(MONTH).map((m) => [m, []]));
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const d = Math.abs(SPEEDS[names[i]] - SPEEDS[names[j]]);
    if (d === 0) continue;
    for (let k = 1; k <= 8; k++) {
      const days = 360 / (d / k) / 24; // the beat's period, and k times it
      for (const [m, P] of Object.entries(MONTH)) if (Math.abs(days / P - 1) < tolRel) hits[m].push(`${names[i]}-${names[j]}${k > 1 ? ` ×${k}` : ''} (${days.toFixed(4)} d)`);
    }
  }
  return hits;
}

// (2) why: write every speed in Doodson's basis. T - s + h... with small integers, and see
// whether the node (N) is ever needed.
function doodson(speed) {
  let best = null;
  const r = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];
  // lunar time tau = T - s + h; use the classical form speed = a*tau + b*s + c*h + d*p + e*N
  const tau = F.T - F.s + F.h;
  for (let a = 0; a <= 8; a++) for (const b of r) for (const c of r) for (const d of [-2, -1, 0, 1, 2]) for (const e of [-2, -1, 0, 1, 2]) {
    const v = a * tau + b * F.s + c * F.h + d * F.p + e * F.N;
    const err = Math.abs(v - speed);
    const cost = Math.abs(b) + Math.abs(c) + Math.abs(d) + Math.abs(e);
    if (!best || err < best.err - 1e-9 || (Math.abs(err - best.err) < 1e-9 && cost < best.cost)) best = { a, b, c, d, e, err, cost };
  }
  return best;
}

if (require.main === module) {
  for (const tol of [0.002, 0.0005]) {
    const h = beatTest(tol);
    console.log(`tolerance ${tol * 100}%:`);
    for (const [m, list] of Object.entries(h)) console.log(`  ${m.padEnd(11)} ${list.length} pair-multiples${list.length ? ': ' + list.slice(0, 6).join(', ') + (list.length > 6 ? ', …' : '') : ''}`);
  }
  console.log('\nDoodson numbers (a·τ + b·s + c·h + d·p + e·N), residual in deg/h:');
  let worst = 0, usesN = [];
  for (const [n, v] of Object.entries(SPEEDS)) {
    const d = doodson(v);
    worst = Math.max(worst, d.err);
    if (d.e !== 0) usesN.push(n);
    console.log(`  ${n.padEnd(5)} ${v.toFixed(7)} = ${d.a}τ ${d.b >= 0 ? '+' : ''}${d.b}s ${d.c >= 0 ? '+' : ''}${d.c}h ${d.d >= 0 ? '+' : ''}${d.d}p ${d.e >= 0 ? '+' : ''}${d.e}N  (residual ${d.err.toExponential(1)})`);
  }
  console.log(`worst residual ${worst.toExponential(1)}; constituents needing N: ${usesN.length ? usesN.join(', ') : 'none'}`);
  const drac = F.s + F.N;
  console.log(`\ndraconic month from s + N: ${(360 / drac / 24).toFixed(4)} d (published ${MONTH.draconic})`);
  console.log(`tropical from s: ${(360 / F.s / 24).toFixed(4)} d; anomalistic from s - p: ${(360 / (F.s - F.p) / 24).toFixed(4)} d; synodic from s - h: ${(360 / (F.s - F.h) / 24).toFixed(4)} d`);
}
module.exports = { SPEEDS, F, MONTH, beatTest, doodson };
