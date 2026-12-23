#!/usr/bin/env node
'use strict';
// agent-10, threads/blind-unique: is low freedom enough for uniqueness, without any stripes?
// Random 30x24 pictures whose every row is tide-like (two runs of 5-7 filled cells at random places),
// kept only if every column is blind too. Then: unique or not? Compared with Boston (striped).
//   node threads/blind-unique/lowfree.js [samples=30] [minRun=5] [maxRun=7] [runs=2]
const S = require('../../puzzles/measurements/solver.js');
const SAMPLES = Number(process.argv[2] || 30), A = Number(process.argv[3] || 5), B = Number(process.argv[4] || 7), K = Number(process.argv[5] || 2);
const clueOf = (b) => { const o = []; let r = 0; for (const v of b) { if (v) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const slackOf = (c, n) => n - c.reduce((a, b) => a + b, 0) - Math.max(0, c.length - 1);
const blind = (c, n) => c.length > 0 && Math.max(...c) <= slackOf(c, n);
const choose = (a, b) => { let r = 1; for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i; return r; };
let seed = 777; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function row() {
  for (;;) {
    const lens = Array.from({ length: K }, () => A + Math.floor(R() * (B - A + 1)));
    const free = 24 - lens.reduce((a, b) => a + b, 0) - (K - 1); if (free < 0) continue;
    // spread `free` spare cells over K+1 gaps uniformly
    const cuts = Array.from({ length: K }, () => Math.floor(R() * (free + 1))).sort((a, b) => a - b);
    const gaps = cuts.map((c, i) => c - (i ? cuts[i - 1] : 0)).concat(free - (cuts[K - 1] || 0));
    const r = []; gaps.forEach((gp, i) => { for (let j = 0; j < gp + (i > 0 && i < K ? 1 : 0); j++) r.push(false); if (i < K) for (let j = 0; j < lens[i]; j++) r.push(true); });
    if (r.length === 24) return r;
  }
}
const t = { tried: 0, blind: 0, unique: 0, twin: 0, unknown: 0, free: 0 };
while (t.blind < SAMPLES && t.tried < 500000) {
  t.tried++;
  const g = Array.from({ length: 30 }, row);
  const cols = g[0].map((_, x) => clueOf(g.map((r) => r[x])));
  if (!cols.every((c) => blind(c, 30)) || !g.every((r) => blind(clueOf(r), 24))) continue;
  t.blind++;
  const lines = g.map((r) => [clueOf(r), 24]).concat(cols.map((c) => [c, 30]));
  t.free += lines.reduce((a, [c, n]) => a + Math.log2(choose(slackOf(c, n) + c.length, c.length)), 0) / 1440;
  const res = S.countSolutions(S.cluesOf(g), null, { limit: 2, maxNodes: 400000, maxMs: 20000 });
  if (res.complete && res.count === 1) t.unique++; else if (res.count >= 2) t.twin++; else t.unknown++;
}
t.free = +(t.free / Math.max(1, t.blind)).toFixed(3);
console.log(`rows of ${K} runs of ${A}-${B}:`, JSON.stringify(t));
