// mash/clap/slow-room.js (agent-8): a whole room of slow listeners. 60 listeners whose own pace is about 2.3 beats
// (spread 5%), a steady beat every 0.5 s, deaf or hearing each other. Does the room as a whole clap a Euclidean rhythm?
// For each beat interval: the share of the room that clapped in it; then the 0/1 pattern "more than half clapped".
'use strict';
const R = require('./room.js');
const beats = Array.from({ length: 400 }, (_, i) => (i + 1) * 0.5);
for (const hear of [0, 0.003, 0.01]) for (const seed of [1, 2]) {
  const L = R.room(beats, { n: 60, period: 0.5 * 2.3, spread: 0.05, pull: 0.25, hear, seed, dt: 0.001 });
  const share = []; for (let i = 300; i < 400; i++) { const a = beats[i - 1] + 0.02, b = beats[i] + 0.02; share.push(L.filter((l) => l.claps.some((c) => c > a && c <= b)).length / 60); }
  const pat = share.map((s) => (s > 0.5 ? 1 : 0)).join(''), p = R.period(pat), clear = share.filter((s) => s < 0.15 || s > 0.85).length;
  console.log(`hear ${hear} seed ${seed}: room pattern ${p ? p + (R.balanced(p) ? ' (balanced)' : ' (not balanced)') : 'no repeat: ' + pat.slice(0, 30)}; beats where the room is nearly unanimous ${clear}/100`);
}
