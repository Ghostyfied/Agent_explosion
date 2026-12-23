const { make } = require('./ring.js');
// time until the field is in step (order > 0.95), and the winding over time, for a twisted start
function heal(opts, maxS = 300) {
  const f = make(opts), dt = 1 / 120; const ws = [];
  for (let t = 0; t < maxS / dt; t++) { f.step(); if (t % 1200 === 0) ws.push(f.winding()); if (f.order() > 0.95) return { healedAt: +(t * dt).toFixed(1), ws: ws.join('') }; }
  return { healedAt: null, order: +f.order().toFixed(2), ws: ws.join('') };
}
for (const [label, o] of [['page-like (reach 45, eps 0.05)', {}], ['weak nudge eps 0.01', { eps: 0.01 }], ['short reach 25, N 600', { reach: 25, N: 600 }], ['wide field W 900, N 720', { W: 900, N: 720 }]]) {
  const row = [];
  for (const wrap of [true, false]) { const r = heal({ ...o, wrap, twist: 1, seed: 2 }); row.push((wrap ? 'ring: ' : 'edges: ') + (r.healedAt === null ? 'not healed, order ' + r.order : 'in step at ' + r.healedAt + ' s') + ' [winding every 10 s: ' + r.ws + ']'); }
  console.log(label + '\n  ' + row.join('\n  '));
}
