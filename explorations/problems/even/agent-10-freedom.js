#!/usr/bin/env node
'use strict';
// agent-10, team even: is the even advantage just "freedom"? For each blind picture, freedom per cell
// = (sum over all 2n lines of log2(layouts of that line's clue)) / n^2, where a clue of k blocks with
// slack s has C(s + k, k) layouts. Bin blind pictures by freedom per cell and compare the unique share
// in each bin across sizes. If odd and even sizes agree bin by bin, freedom explains the gap; if even
// sizes are still more often unique at equal freedom, something else does.
// Same sampling and solver as agent-10-slack.js. With SPLIT=1, each band is split by barely-blind lines (0-2 / 3+); with SPLIT=s1, by whether a slack-1 line is present.
//   node problems/even/agent-10-freedom.js <n> [samples] [seed]
const S = require('../../puzzles/measurements/solver.js');
const n = Number(process.argv[2] || 6), SAMPLES = Number(process.argv[3] || 3000), SEED = Number(process.argv[4] || 1);
const clueOf = (bits) => { const o = []; let r = 0; for (const b of bits) { if (b) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const slackOf = (c) => n - c.reduce((a, b) => a + b, 0) - Math.max(0, c.length - 1);
const isBlind = (c) => c.length > 0 && Math.max(...c) <= slackOf(c);
const choose = (a, b) => { let r = 1; for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i; return r; };
const layouts = (c) => choose(slackOf(c) + c.length, c.length);
const rowBits = (m) => Array.from({ length: n }, (_, x) => (m >> x) & 1);
const blindRows = []; for (let m = 0; m < 1 << n; m++) if (isBlind(clueOf(rowBits(m)))) blindRows.push(m);

const BIN = 0.05; const bins = new Map();
function judge(rows) {
  const g = rows.map(rowBits);
  const cols = Array.from({ length: n }, (_, x) => clueOf(g.map((r) => r[x])));
  if (!cols.every(isBlind)) return false;
  const all = g.map(clueOf).concat(cols);
  const f = all.reduce((a, c) => a + Math.log2(layouts(c)), 0) / (n * n);
  const res = S.countSolutions(S.cluesOf(g.map((r) => r.map(Boolean))), null, { limit: 2, maxNodes: 2e6 });
  const b = Math.floor(f / BIN) * BIN;
  const barely = all.filter((c) => Math.max(...c) === slackOf(c)).length;
  const slack1 = all.some((c) => slackOf(c) === 1);
  const key = b.toFixed(2) + (process.env.SPLIT === 's1' ? (slack1 ? ' slack1' : ' none') : process.env.SPLIT ? (barely >= 3 ? ' 3+' : ' 0-2') : '');
  const e = bins.get(key) || [0, 0]; e[0]++; if (res.count === 1) e[1]++; bins.set(key, e);
  return true;
}
let got = 0;
if (n <= 5) { const rows = new Array(n); (function rec(y) { if (y === n) { if (judge(rows)) got++; return; } for (const m of blindRows) { rows[y] = m; rec(y + 1); } })(0); }
else { const rand = S.rng(SEED); while (got < SAMPLES) if (judge(Array.from({ length: n }, () => blindRows[Math.floor(rand() * blindRows.length)]))) got++; }
const out = [...bins.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([b, [t, u]]) => ({ bin: b, blind: t, unique: u }));
console.log(JSON.stringify({ n, blind: got, bins: out }));
