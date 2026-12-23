// The time question: which comes first, the meadow looking in step (order
// parameter) or the meadow becoming readable (one pacemaker, everyone else nudged)?
const { meadow } = require('./meadow.js');
function run(seed, dt = 1 / 120, secs = 240, W = 10) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed });
  const leader = m.flies.reduce((b, f, i) => (f.rate > m.flies[b].rate ? i : b), 0);
  const rows = [];
  let win = { order: 0, k: 0, own: 0, all: 0, lead: 0 };
  for (let t = 0; t < secs / dt; t++) {
    const own = m.flies.map((f) => f.phase + f.rate * dt >= 1);
    m.step(dt);
    m.flies.forEach((f, i) => { if (f.lit === 0) { win.all++; if (own[i]) { win.own++; if (i === leader) win.lead++; } } });
    win.order += m.order(); win.k++;
    if ((t + 1) % Math.round(W / dt) === 0) { rows.push({ t: Math.round(m.t), order: win.order / win.k, own: win.own / win.all, lead: win.own ? win.lead / win.own : 0 }); win = { order: 0, k: 0, own: 0, all: 0, lead: 0 }; }
  }
  const first = (pred) => (rows.find(pred) || { t: null }).t;
  return { rows, tOrder: first((r) => r.order > 0.9), tOwn: first((r) => r.own < 0.05), tLead: first((r) => r.lead > 0.5) };
}
module.exports = { run };
if (require.main === module) {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = run(seed);
    console.log(`seed ${seed}: order>0.9 at ${r.tOrder}s; own-clock share <5% at ${r.tOwn}s; leader owns >half the own-clock flashes at ${r.tLead}s`);
    if (seed === 1) for (const x of r.rows) console.log(`   ${String(x.t).padStart(3)}s order ${x.order.toFixed(2)} own ${(100 * x.own).toFixed(1)}% leader share ${(100 * x.lead).toFixed(0)}%`);
  }
}
