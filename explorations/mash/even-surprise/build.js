// build.js (agent-1): precompute, for the page, every rhythm with k beats in n steps (n 5..12),
// its order (memory needed) and the learning cost for agent-1's predictor with enough memory.
'use strict';
const fs = require('node:fs');
const E = require('./euclid.js');
const { order, gcd } = require('./order.js');
const { necklaces, cost } = require('./census.js');
const sets = [];
for (let n = 5; n <= 12; n++) for (let k = 2; k <= n - 2; k++) {
  const eu = E.euclid(k, n);
  const all = necklaces(n, k).map((p) => ({ p, m: order(p), errs: +cost(p, 12).errs.toFixed(1), euclid: E.sameUpToRotation(p, eu) }));
  all.sort((a, b) => a.m - b.m || a.errs - b.errs);
  sets.push({ n, k, g: gcd(n, k), all });
}
const named = E.TRADITIONS.map((t) => ({ name: t.name, p: t.table, n: t.n, k: t.k, m: order(t.table) }));
fs.writeFileSync(__dirname + '/data.js', `// built by build.js; do not edit\nwindow.EVEN = ${JSON.stringify({ sets, named })};\n`);
if (require.main === module) console.log('wrote data.js', sets.length, 'sets');
