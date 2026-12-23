// Does the answer depend on the clock tick? Same bit rule as bits.js (own clock =
// would reach the top within this step on its own), no lantern, at several step sizes.
const { meadow } = require('./meadow.js');
const H = (p) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)));
function run(dt, secs = 200, seed = 1) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed });
  const bits = m.flies.map(() => []);
  for (let t = 0; t < secs / dt; t++) {
    const own = m.flies.map((f) => f.phase + f.rate * dt >= 1);
    m.step(dt);
    if (m.t > 100) m.flies.forEach((f, i) => { if (f.lit === 0) bits[i].push(own[i] ? 0 : 1); });
  }
  const bins = [[0, 30], [30, 60], [60, 999]].map(([a, b]) => {
    const sel = m.flies.map((f, i) => [Math.hypot(f.x - 80, f.y - 50), i]).filter(([d]) => d >= a && d < b).map(([, i]) => i);
    const ent = sel.map((i) => { const s = bits[i]; return H(s.filter((x) => x === 0).length / s.length); });
    return ent.reduce((x, y) => x + y, 0) / ent.length;
  });
  const ownTotal = bits.flat().filter((x) => x === 0).length;
  const row = { per: Math.round(1 / dt), order: m.order(), own: ownTotal, all: bits.flat().length, bins };
  if (require.main === module) console.log(`dt 1/${Math.round(1 / dt)}: order ${m.order().toFixed(3)}, own-clock flashes ${ownTotal} of ${bits.flat().length}, entropy by distance from centre (0-30, 30-60, 60+) ${bins.map((x) => x.toFixed(3)).join(', ')}`);
  return row;
}
module.exports = { run };
if (require.main === module) for (const k of [30, 60, 120, 240]) run(1 / k);
