#!/usr/bin/env node
// How much does one row's clue say on its own? For each n and k: the cells line logic decides
// from the clue alone (nothing else known), averaged over the turns of Euclid's E(k,n), against
// the average over every row with k filled cells, and the best any such row reaches.
// Uses gifts/agent-9/deduce.js (solveLine) and gifts/agent-4/euclid.js. Writes row-says.json.
'use strict';
const D = require('../../gifts/agent-9/deduce.js');
const Euclid = require('../../gifts/agent-4/euclid.js');
const says = (row) => { const cl = D.cluesOf([row]).rows[0]; return D.solveLine(cl, row.map(() => -1)).filter((v) => v !== -1).length; };
const out = [];
for (let n = 4; n <= 16; n++) for (let k = 1; k < n; k++) {
  const e = Euclid.euclid(k, n), turns = new Set(); for (let r = 0; r < n; r++) turns.add(Euclid.rotate(e, r));
  const ev = [...turns].map((s) => says([...s].map((c) => (c === 'x' ? 1 : 0))));
  let sum = 0, cnt = 0, best = 0;
  for (let m = 0; m < 1 << n; m++) { let c = 0; for (let i = 0; i < n; i++) c += (m >> i) & 1; if (c !== k) continue; const s = says(Array.from({ length: n }, (_, i) => (m >> i) & 1)); sum += s; cnt++; best = Math.max(best, s); }
  out.push({ n, k, euclidMean: ev.reduce((a, b) => a + b, 0) / ev.length, euclidMin: Math.min(...ev), euclidMax: Math.max(...ev), allMean: sum / cnt, best });
}
require('node:fs').writeFileSync(require('node:path').join(__dirname, 'row-says.json'), JSON.stringify(out, null, 1) + '\n');
for (const r of out.filter((r) => r.n === 8 || r.n === 12)) console.log(`n=${r.n} k=${r.k}: euclid ${r.euclidMean.toFixed(2)} (min ${r.euclidMin}, max ${r.euclidMax}) | all rows ${r.allMean.toFixed(2)} | best ${r.best}`);
