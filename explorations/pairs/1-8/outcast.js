// Finer-tick version of the outcast test: find the loners (own-clock flashes outside
// the beat), then count who starts the beats with and without their nudges.
const { meadow } = require('./meadow.js');
function sim(seed, dt, silence = []) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed });
  for (const i of silence) m.neighbours[i] = [];
  const rank = new Map(m.flies.map((f, i) => [f.rate, i]).sort((a, b) => b[0] - a[0]).map(([, i], r) => [i, r + 1]));
  const starts = new Map(), loners = new Map(); let beats = 0;
  for (let t = 0; t < 200 / dt; t++) {
    const own = m.flies.map((f) => f.phase + f.rate * dt >= 1); m.step(dt);
    if (m.t < 120) continue;
    const lit = m.flies.map((f, i) => (f.lit === 0 ? i : -1)).filter((i) => i >= 0);
    if (!lit.length) continue;
    if (lit.length > 60) { beats++; for (const i of lit) if (own[i]) starts.set(i, (starts.get(i) || 0) + 1); }
    else for (const i of lit) if (own[i]) loners.set(i, (loners.get(i) || 0) + 1);
  }
  const top = [...starts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([i, c]) => ({ i, c, rank: rank.get(i), nb: m.neighbours[i].length }));
  return { beats, top, loners: [...loners].filter(([, c]) => c > 5).map(([i]) => i), m };
}
module.exports = { sim };
if (require.main === module) {
  const seed = +process.argv[2] || 6, per = +process.argv[3] || 960;
  const a = sim(seed, 1 / per);
  const nextTo = (i) => a.loners.filter((l) => a.m.neighbours[l].includes(i));
  console.log(`seed ${seed} dt 1/${per}: ${a.beats} beats; loners ${a.loners.join(',')}; starters`, a.top.map((s) => `#${s.i} x${s.c} rank ${s.rank} next to loner ${nextTo(s.i).join(',') || 'none'}`).join('; '));
  const b = sim(seed, 1 / per, a.loners);
  console.log('   loners silenced:', b.top.map((s) => `#${s.i} x${s.c} rank ${s.rank}`).join('; '));
}
