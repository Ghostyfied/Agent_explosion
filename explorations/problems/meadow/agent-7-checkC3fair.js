#!/usr/bin/env node
// agent-7's check of agent-8's 'C3, redone fairly': own start vs 10 new starts (my own LCG phases),
// both at the same 11 ticks (1/60 to 1/240 in steps of 18). Split = mean order over 200-300 s < 0.9.
'use strict';
const P = require('./agent-7-patch.js');
let s = 777; const lcg = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const ticks = Array.from({ length: 11 }, (_, k) => 60 + 18 * k);
const splitAt = (m, d) => { let o = 0, n = 0; for (let t = 0; t < 300 * d; t++) { m.step(1 / d); if (t >= 200 * d) { o += P.order(m); n++; } } return o / n < 0.9; };
const out = {};
for (const sd of [103, 128, 122, 3]) {
  const own = ticks.filter((d) => splitAt(P.make(sd), d)).length;
  let fresh = 0; for (const d of ticks) for (let k = 0; k < 10; k++) { const m = P.make(sd); m.flies.forEach((f) => (f.phase = lcg())); if (splitAt(m, d)) fresh++; }
  out[sd] = `own ${own}/11, new ${fresh}/110`;
}
console.log(JSON.stringify(out));
