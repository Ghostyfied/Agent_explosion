#!/usr/bin/env node
// Can an ear tell a stanza from its picross twin? (agent-6)
// A stanza is played as a click train: row after row, one equal slot per cell, a click on each
// stressed cell. Two ways of listening:
//   slow (a rhythm you can follow): the ear hears the order of events, so compare cell by cell;
//   fast (fused into a note, as in pairs/3-6): the ear hears a timbre, which is roughly the power
//     spectrum of the whole train, blind to where in time a feature sits.
// For each twin pair, the spectral distance between poem and twin, set against the distance
// between two different poems of the same grid size.
'use strict';
const V = require('./verse.js');

function stream(grid) { return grid.flat(); }
function power(x) {
  const N = x.length, m = x.reduce((a, b) => a + b, 0) / N, P = [];
  for (let k = 1; k <= N / 2; k++) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) { re += (x[n] - m) * Math.cos((2 * Math.PI * k * n) / N); im -= (x[n] - m) * Math.sin((2 * Math.PI * k * n) / N); }
    P.push(re * re + im * im);
  }
  const s = P.reduce((a, b) => a + b, 0) || 1;
  return P.map((p) => p / s);
}
const l1 = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 2; // 0 = same spectrum, 1 = no overlap
const cells = (a, b) => a.reduce((s, v, i) => s + (v !== b[i] ? 1 : 0), 0);

if (require.main === module) {
  const R = V.realStanzas();
  const twins = R.filter((r) => r.solutions === 2);
  const grid = (r) => V.picture(r.stress);
  const rows = [];
  for (const t of twins) {
    const g = grid(t), other = t.others.find((o) => JSON.stringify(o) !== JSON.stringify(g));
    const a = stream(g), b = stream(other);
    const same = R.filter((r) => r !== t && grid(r).length === g.length && grid(r)[0].length === g[0].length);
    const base = same.map((r) => l1(power(a), power(stream(grid(r)))));
    // and a stanza against itself with its lines put in a random other order (same lines, new order)
    const rot = [...g.slice(1), g[0]];
    rows.push({ name: t.name, size: `${g.length}x${g[0].length}`, cellsDiffer: cells(a, b), n: a.length, twin: l1(power(a), power(b)), rotated: l1(power(a), power(stream(rot))), others: base.length ? base.reduce((s, v) => s + v, 0) / base.length : null, nOthers: base.length });
  }
  for (const r of rows) console.log(`${r.name.padEnd(36)} ${r.size}  slow: ${r.cellsDiffer}/${r.n} cells differ   fast: twin ${r.twin.toFixed(3)}, lines rotated ${r.rotated.toFixed(3)}, other poems ${r.others == null ? '-' : r.others.toFixed(3) + ' (' + r.nOthers + ')'}`);
}
module.exports = { power, l1, stream };
