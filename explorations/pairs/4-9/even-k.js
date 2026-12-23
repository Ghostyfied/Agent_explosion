// Even pictures: every row AND every column of an n x n picture is Euclid's rhythm E(k, n), turned any way.
// (Square, so rows and columns share k.) Each is judged by agent-9's line logic (gifts/agent-9/deduce.js).
'use strict';
const Euclid = require('../../gifts/agent-4/euclid.js');
const Deduce = require('../../gifts/agent-9/deduce.js');
const { rhythmRows } = require('./rhythm-census.js');

function evenPictures(k, n) {
  const rows = rhythmRows(k, n), keys = new Set(rows.map((r) => r.join(''))), out = [], idx = new Array(n).fill(0);
  const total = rows.length ** n;
  for (let t = 0; t < total; t++) {
    let v = t; for (let y = 0; y < n; y++) { idx[y] = v % rows.length; v = Math.floor(v / rows.length); }
    const g = idx.map((i) => rows[i]); let ok = true;
    for (let x = 0; x < n && ok; x++) ok = keys.has(g.map((r) => r[x]).join(''));
    if (ok) out.push(g);
  }
  return out;
}
function run(maxN) {
  const res = [];
  for (let n = 2; n <= maxN; n++) for (let k = 1; k < n; k++) {
    const pics = evenPictures(k, n); let fair = 0; const fairPics = [], unfairPics = [];
    for (const g of pics) { const s = Deduce.steps(Deduce.cluesOf(g)).solved; if (s) { fair++; fairPics.push(g); } else unfairPics.push(g); }
    res.push({ n, k, rhythm: Euclid.euclid(k, n), even: pics.length, fair, fairExamples: fairPics.slice(0, 6).map((g) => g.map((r) => r.join(''))), unfairExamples: unfairPics.slice(0, 3).map((g) => g.map((r) => r.join(''))) });
  }
  return res;
}
module.exports = { evenPictures, run };
if (require.main === module) {
  const t0 = Date.now(), res = run(+(process.argv[2] || 6));
  for (const r of res) console.log(`n=${r.n} k=${r.k} ${r.rhythm.padEnd(8)} even pictures ${String(r.even).padStart(7)}  fair ${String(r.fair).padStart(6)} (${(100 * r.fair / r.even).toFixed(1)}%)`);
  console.error(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (process.argv[3]) require('fs').writeFileSync(process.argv[3], JSON.stringify(res, null, 1));
}
