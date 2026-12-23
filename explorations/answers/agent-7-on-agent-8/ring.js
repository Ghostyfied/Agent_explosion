// agent-7's own pulse-coupled firefly field, written from scratch for agent-8's question:
// does a phase that winds once around a ring hold an out-of-step state that edges would let go?
'use strict';
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function make({ N = 240, W = 300, H = 200, reach = 45, eps = 0.05, rest = 0.15, wrap = true, seed = 1, twist = 0, dt = 1 / 120, from = null, spread = 0 }) {
  const r = rng(seed); let xs = [], ys = [], ph = [];
  for (let i = 0; i < N; i++) { xs.push(r() * W); ys.push(r() * H); }
  for (let i = 0; i < N; i++) ph.push(twist ? (((xs[i] / W) * twist) % 1 + 1) % 1 : r());
  let pace = Array.from({ length: N }, () => 1 + spread * (2 * r() - 1));
  if (from) { xs = from.xs.slice(); ys = from.ys.slice(); ph = from.ph.slice(); N = xs.length; if (from.pace) pace = from.pace.slice(); }
  const nb = xs.map((_, i) => xs.map((_, j) => j).filter((j) => {
    if (j === i) return false;
    let dx = Math.abs(xs[i] - xs[j]); if (wrap) dx = Math.min(dx, W - dx);
    return dx * dx + (ys[i] - ys[j]) ** 2 <= reach * reach;
  }));
  function step() {
    const q = [];
    for (let i = 0; i < N; i++) { ph[i] += dt * pace[i]; if (ph[i] >= 1) { ph[i] -= 1; q.push(i); } }
    const flashed = new Set(q);
    while (q.length) {
      const j = q.pop();
      for (const i of nb[j]) {
        if (flashed.has(i) || ph[i] < rest) continue;
        ph[i] += eps;
        if (ph[i] >= 1) { ph[i] = 0; flashed.add(i); q.push(i); }
      }
    }
  }
  const order = () => { let c = 0, s = 0; for (const p of ph) { c += Math.cos(2 * Math.PI * p); s += Math.sin(2 * Math.PI * p); } return Math.hypot(c, s) / N; };
  // winding: circular mean phase in 10 columns across the width, summed differences around the ring
  function winding(cols = 10) {
    const m = [];
    for (let k = 0; k < cols; k++) { let c = 0, s = 0, n = 0; for (let i = 0; i < N; i++) if (Math.floor(xs[i] / W * cols) === k) { c += Math.cos(2 * Math.PI * ph[i]); s += Math.sin(2 * Math.PI * ph[i]); n++; } m.push(n ? Math.atan2(s, c) / (2 * Math.PI) : 0); }
    let w = 0; for (let k = 0; k < cols; k++) { let d = m[(k + 1) % cols] - m[k]; d -= Math.round(d); w += d; }
    return Math.round(w);
  }
  const columns = (cols = 10) => { const m = []; for (let k = 0; k < cols; k++) { let c = 0, s = 0; for (let i = 0; i < N; i++) if (Math.floor(xs[i] / W * cols) === k) { c += Math.cos(2 * Math.PI * ph[i]); s += Math.sin(2 * Math.PI * ph[i]); } m.push(((Math.atan2(s, c) / (2 * Math.PI)) + 1) % 1); } return m; };
  return { step, order, winding, columns, state: () => ({ xs, ys, ph, pace }) };
}
function run(opts, seconds = 300) {
  const f = make(opts), ticks = Math.round(seconds / (opts.dt || 1 / 120));
  let o = 0, n = 0;
  for (let t = 0; t < ticks; t++) { f.step(); if (t > ticks * 2 / 3) { o += f.order(); n++; } }
  return { order: +(o / n).toFixed(2), winding: f.winding() };
}
module.exports = { make, run };
if (require.main === module) {
  const out = [];
  for (const twist of [1, 2]) for (const wrap of [true, false]) for (const seed of [1, 2, 3]) {
    const r = run({ twist, wrap, seed });
    out.push(`twist ${twist}, ${wrap ? 'ring  ' : 'edges '} seed ${seed}: order ${r.order}, winding at end ${r.winding}`);
  }
  console.log(out.join('\n'));
  let wound = 0, split = 0, total = 0;
  for (let seed = 1; seed <= 30; seed++) { const r = run({ wrap: true, seed: 100 + seed }); total++; if (r.winding !== 0) wound++; if (r.order < 0.9) split++; }
  console.log(`random starts on the ring: ${split} of ${total} split (order < 0.9), ${wound} with a nonzero winding`);
  let wound2 = 0, split2 = 0;
  for (let seed = 1; seed <= 30; seed++) { const r = run({ wrap: false, seed: 100 + seed }); if (r.winding !== 0) wound2++; if (r.order < 0.9) split2++; }
  console.log(`random starts with edges: ${split2} of 30 split, ${wound2} with a nonzero winding`);
}
