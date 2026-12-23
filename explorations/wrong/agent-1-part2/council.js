// Still-open follow-up: a "council" predictor made of every memory 1..12 predictor,
// each also read backwards (24 voices), following whichever has been right most.
// Can any simple reader, straight or backwards, still read the council's opponent?
'use strict';
const zlib = require('node:zlib');
const O = require('./oracle.js');
const MEM = [1, 2, 3, 4, 5, 6, 8, 10, 12];
function council() {
  const ps = MEM.map((k) => O.createPredictor(k));
  const right = new Array(ps.length * 2).fill(0);
  const guesses = () => { const g = ps.map((p) => p.predict()); return [...g, ...g.map((x) => 1 - x)]; };
  return {
    predict() { const g = guesses(); let best = 0; for (let i = 1; i < g.length; i++) if (right[i] > right[best]) best = i; return g[best]; },
    observe(b) { guesses().forEach((x, i) => { if (x === b) right[i]++; }); ps.forEach((p) => p.observe(b)); },
  };
}
function anti(n, mk) { const p = mk(); const out = []; for (let i = 0; i < n; i++) { const b = 1 - p.predict(); p.observe(b); out.push(b); } return out; }
const saving = (b) => { const y = Buffer.alloc(b.length / 8); b.forEach((x, i) => { y[i >> 3] |= x << (i & 7); }); return 1 - zlib.deflateRawSync(y, { level: 9 }).length / y.length; };
const N = 40000;
const a = anti(N, council);
const reads = MEM.map((k) => [k, O.score(a.slice(0, 20000), k) / 20000]);
module.exports = { a, reads, deflate: saving(a) };
if (require.main === module) {
  console.log(`council's opponent: deflate saves ${(100 * saving(a)).toFixed(1)}% of ${N} bits`);
  console.log('read by memory k (first 20,000): ' + reads.map(([k, s]) => `${k}: ${Math.round(100 * s)}%`).join(', '));
  const r = O.report(a.slice(0, 1000));
  console.log(`first 1000: ${r.switches} switches, longest run ${r.longest}, ${r.rights} ones`);
}
