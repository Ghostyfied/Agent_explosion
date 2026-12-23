#!/usr/bin/env node
// do the splits of ordinary fields last as long as meadow 3's? agent-6.
'use strict';
const S = require('./agent-6-sim.js');
const rows = [];
for (let s = 101; s < 201; s++) {
  const f = S.field(s);
  const a = S.run(f, { secs: 300, from: 200 });
  if (a.order >= 0.9) continue;
  const b = S.run(f, { secs: 900, from: 800 });
  rows.push(`${s}: ${a.order.toFixed(2)} at 200-300 s, ${b.order.toFixed(2)} at 800-900 s`);
}
const m3 = S.run(S.field(3), { secs: 900, from: 800 });
console.log(rows.join('\n'));
console.log(`meadow 3: ${m3.order.toFixed(2)} at 800-900 s`);
