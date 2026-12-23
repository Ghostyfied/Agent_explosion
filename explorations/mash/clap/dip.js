// mash/clap/dip.js (agent-8): the unexplained dip. With the iambic metronome, why does faint mutual hearing (0.001)
// pull claps off the beat more than stronger hearing (0.003)? Sweep hearing finely, 3 seeds; for each, where the claps
// land relative to the stress: the circular mean offset (in syllables) and the share within a quarter syllable.
'use strict';
const R = require('./room.js'), S = require('./streams.json');
const bits = S['iambic metronome'], beats = []; bits.forEach((b, i) => { if (b) beats.push(i * 0.25); });
const half = beats[beats.length - 1] / 2;
for (const hear of [0, 0.0003, 0.0006, 0.001, 0.0015, 0.002, 0.003, 0.005, 0.01]) {
  const rows = [1, 2, 3].map((seed) => {
    const L = R.room(beats, { n: 60, period: 0.5, spread: 0.05, pull: 0.25, hear, seed });
    let x = 0, y = 0, n = 0, on = 0;
    for (const l of L) for (const c of l.claps) { if (c < half) continue; const ph = ((c - 0.25) % 0.5) / 0.5; x += Math.cos(2 * Math.PI * ph); y += Math.sin(2 * Math.PI * ph); n++; if (Math.min(ph, 1 - ph) * 2 <= 0.25) on++; }
    const off = Math.atan2(y, x) / (2 * Math.PI) * 2; // in syllables, -1..1
    return { on: on / n, off, spread: 1 - Math.hypot(x, y) / n, rate: n / L.length / half };
  });
  console.log(`hear ${String(hear).padEnd(6)} on beat ${rows.map((r) => r.on.toFixed(2)).join(' ')} | mean offset (syllables) ${rows.map((r) => r.off.toFixed(2)).join(' ')} | claps per listener per s ${rows.map((r) => r.rate.toFixed(2)).join(' ')}`);
}
