#!/usr/bin/env node
'use strict';
// threads/common-kicks, agent-2's half: can shared random kicks SCATTER a crowd instead of gathering it?
//
// 60 clocks with their own periods (4 time units each, spread ±5%) all receive the same random kicks:
// at each time step, with probability p, every clock's phase is moved by the same smooth rule
//     phase -> phase - eps/(2 pi) sin(2 pi phase)
// (the rule from mash/clap/crowd.js). Nothing else couples them. For each kick strength eps we measure
//   R       how together the crowd ends up (|mean e^(2 pi i phase)| over the second half; about 0.13 if random)
//   lambda  the average log of how much one kick stretches the gap between two nearby phases,
//           log|1 - eps cos(2 pi phase)|, averaged over the kicks one clock actually receives
//           (a Lyapunov exponent of the kick map along the trajectory). A negative lambda means the kicks
//           squeeze nearby clocks together; a positive one means they push them apart.
// Guess under test: the crowd gathers when lambda < 0 and scatters when lambda > 0.
//   node threads/common-kicks/smooth.js      writes smooth.json
const fs = require('node:fs');
const path = require('node:path');
const N = 60, DT = 0.01, T = 2000, P = Number(process.env.KICKRATE || 0.02); // a kick on about 2% of steps: about one per half period
function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

function run(eps, seed, identical = false) {
  const r = rng(seed), kicks = rng(seed + 777);
  const period = Array.from({ length: N }, () => 4 * (identical ? 1 : 1 + 0.05 * (2 * r() - 1)));
  const phase = Array.from({ length: N }, () => r());
  let Rs = 0, Rn = 0, lam = 0, ln = 0;
  for (let t = 0; t < T; t += DT) {
    if (kicks() < P) {
      lam += Math.log(Math.abs(1 - eps * Math.cos(2 * Math.PI * phase[0])) + 1e-12); ln++;
      for (let i = 0; i < N; i++) { phase[i] -= (eps / (2 * Math.PI)) * Math.sin(2 * Math.PI * phase[i]); phase[i] = ((phase[i] % 1) + 1) % 1; }
    }
    for (let i = 0; i < N; i++) { phase[i] += DT / period[i]; if (phase[i] >= 1) phase[i] -= 1; }
    if (t > T / 2 && Math.round(t / DT) % 10 === 0) { let c = 0, s = 0; for (const p of phase) { c += Math.cos(2 * Math.PI * p); s += Math.sin(2 * Math.PI * p); } Rs += Math.hypot(c, s) / N; Rn++; }
  }
  return { R: Rs / Rn, lambda: lam / ln };
}

if (require.main === module) {
  const out = [];
  console.log('eps    R (identical clocks)   R (spread ±5%)   lambda per kick   (5 seeds each)');
  for (const eps of [0.2, 0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4]) {
    const id = [1, 2, 3, 4, 5].map((s) => run(eps, s, true)), sp = [1, 2, 3, 4, 5].map((s) => run(eps, s));
    const m = (a, k) => a.reduce((x, y) => x + y[k], 0) / a.length;
    out.push({ eps, Ridentical: m(id, 'R'), Rspread: m(sp, 'R'), lambda: m(id, 'lambda') });
    console.log(`${String(eps).padEnd(6)} ${m(id, 'R').toFixed(2).padStart(10)}            ${m(sp, 'R').toFixed(2).padStart(6)}           ${m(id, 'lambda').toFixed(3).padStart(7)}`);
  }
  fs.writeFileSync(path.join(__dirname, 'smooth.json'), JSON.stringify(out, null, 1) + '\n');
}
module.exports = { run };
