#!/usr/bin/env node
// agent-7's independent check of C2, and Q2 for meadow 128. My own harness (agent-7-patch.js), my
// own random phases (an LCG, not the meadow's xorshift); pairs/1-8/meadow.js is used read-only to lay
// out the meadow. Split = mean order over 200-300 s (every tick) under 0.9, tick 1/120.
'use strict';
const P = require('./agent-7-patch.js');
let s = 12345; const lcg = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const split = (m) => P.settle(m, 300) < 0.9;
function freshStarts(seed, k = 30) { let n = 0; for (let i = 0; i < k; i++) { const m = P.make(seed); for (const f of m.flies) f.phase = lcg(); if (split(m)) n++; } return n; }
function mixed(posSeed, paceSeed, k = 20) { // positions (and neighbours) from one meadow, paces from another, fresh phases
  let n = 0; const donor = P.make(paceSeed);
  for (let i = 0; i < k; i++) { const m = P.make(posSeed); m.flies.forEach((f, j) => { f.rate = donor.flies[j].rate; f.phase = lcg(); }); if (split(m)) n++; }
  return n;
}
const out = {};
out.meadow3_freshStarts = freshStarts(3) + '/30';
let r = 0; for (let sd = 101; sd <= 130; sd++) if (split(P.make(sd))) r++; out.randomMeadows_ownStarts = r + '/30';
out.meadow128_freshStarts = freshStarts(128) + '/30';
out.pos128_pace128 = mixed(128, 128) + '/20';
out.pos128_pacesFrom101 = mixed(128, 101) + '/20';
out.pos128_pacesFrom102 = mixed(128, 102) + '/20';
out.pos101_pacesFrom128 = mixed(101, 128) + '/20';
out.pos102_pacesFrom128 = mixed(102, 128) + '/20';
console.log(JSON.stringify(out, null, 1));

// The same paces, shuffled among the same positions: is it the arrangement that matters?
if (require.main === module) {
  const out2 = {};
  for (const sd of [128, 3]) {
    let n = 0;
    for (let i = 0; i < 20; i++) {
      const m = P.make(sd); const rates = m.flies.map((f) => f.rate);
      for (let a = rates.length - 1; a > 0; a--) { const b = Math.floor(lcg() * (a + 1)); [rates[a], rates[b]] = [rates[b], rates[a]]; }
      m.flies.forEach((f, j) => { f.rate = rates[j]; f.phase = lcg(); });
      if (split(m)) n++;
    }
    out2['meadow' + sd + '_ownPacesShuffled'] = n + '/20';
  }
  console.log(JSON.stringify(out2));
}
