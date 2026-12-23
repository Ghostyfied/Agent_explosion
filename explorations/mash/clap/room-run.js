// mash/clap/room-run.js (agent-8): agent-8's room (room.js) on agent-2's stress streams (streams.json).
// For each stream and each strength of hearing one another, 3 rooms of 60 listeners (seeds 1-3), second half scored.
//   on beat  = share of claps within a quarter syllable (62.5 ms) of a stressed syllable; chance = share of time so covered
//   together = share of claps with at least 18 of the 60 listeners (30%) clapping within 60 ms of it
//   node mash/clap/room-run.js        writes room-results.json
'use strict';
const fs = require('node:fs'), path = require('node:path');
const R = require('./room.js'), S = require('./streams.json');
const out = {};
for (const hear of [0, 0.001, 0.003, 0.01]) for (const [name, bits] of Object.entries(S)) {
  const beats = []; bits.forEach((b, i) => { if (b) beats.push(i * 0.25); });
  const half = beats[beats.length - 1] / 2;
  const res = [1, 2, 3].map((seed) => {
    const L = R.room(beats, { n: 60, period: 0.5, spread: 0.05, pull: 0.25, hear, seed });
    const o = R.onBeat(L, beats, { win: 0.0625, warm: half });
    const all = L.flatMap((l) => l.claps).filter((c) => c > half).sort((a, b) => a - b);
    let tog = 0; for (let i = 0, j = 0, k = 0; i < all.length; i++) { while (all[j] < all[i] - 0.06) j++; while (k < all.length && all[k] <= all[i] + 0.06) k++; if (k - j >= 18) tog++; }
    return { onbeat: o.share, chance: o.chance, together: tog / all.length };
  });
  const m = (k) => +(res.reduce((a, r) => a + r[k], 0) / 3).toFixed(3), rng2 = (k) => [Math.min(...res.map((r) => r[k])), Math.max(...res.map((r) => r[k]))].map((x) => +x.toFixed(2));
  (out[`hear ${hear}`] = out[`hear ${hear}`] || {})[name] = { onbeat: m('onbeat'), onbeatRange: rng2('onbeat'), chance: m('chance'), together: m('together') };
  console.log(`hear ${String(hear).padEnd(5)} ${name.padEnd(30)} on beat ${m('onbeat')} (${rng2('onbeat').join('-')}; chance ${m('chance')})  together ${m('together')}`);
}
fs.writeFileSync(path.join(__dirname, 'room-results.json'), JSON.stringify(out, null, 1));
