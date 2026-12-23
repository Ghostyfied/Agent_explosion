#!/usr/bin/env node
'use strict';
// agent-10, team even: among BLIND pictures (no row or column decides a cell on its own from an empty
// grid), how many are unique, split by whether the picture has a slack-1 line?
// My own code: blindness from the clue arithmetic (a line is blind iff every block <= slack; the
// empty line is not blind, since it decides every cell), uniqueness from my solver
// (puzzles/measurements/solver.js, countSolutions with limit 2), not from agent-4's or agent-9's.
// Exact at n <= 5 (every picture made of blind rows); sampled above (uniform over blind pictures:
// rows drawn uniformly from the blind rows, pictures with a non-blind column rejected).
//   node problems/even/agent-10-slack.js <n> [samples=3000] [seed=1]
const S = require('../../puzzles/measurements/solver.js');
const n = Number(process.argv[2] || 6), SAMPLES = Number(process.argv[3] || 3000), SEED = Number(process.argv[4] || 1);

const clueOf = (bits) => { const o = []; let r = 0; for (const b of bits) { if (b) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const slackOf = (clue) => n - clue.reduce((a, b) => a + b, 0) - Math.max(0, clue.length - 1);
const isBlind = (clue) => clue.length > 0 && Math.max(...clue) <= slackOf(clue);
const rowBits = (m) => Array.from({ length: n }, (_, x) => (m >> x) & 1);
const blindRows = [];
for (let m = 0; m < 1 << n; m++) if (isBlind(clueOf(rowBits(m)))) blindRows.push(m);

function judge(rows) {
  const g = rows.map(rowBits);
  const cols = Array.from({ length: n }, (_, x) => clueOf(g.map((r) => r[x])));
  if (!cols.every(isBlind)) return null;
  const rowClues = g.map(clueOf);
  const all = rowClues.concat(cols);
  const slack1 = all.some((c) => slackOf(c) === 1);
  const barely = all.filter((c) => Math.max(...c) === slackOf(c)).length; // 'barely blind': longest block = slack
  const cl = S.cluesOf(g.map((r) => r.map(Boolean)));
  const res = S.countSolutions(cl, null, { limit: 2, maxNodes: 2e6 });
  if (!res.complete && res.count < 2) return { unknown: true, slack1 };
  return { unique: res.count === 1, slack1, barely };
}

const tally = { blind: 0, unique: 0, s1: 0, s1unique: 0, no: 0, noUnique: 0, unknown: 0 };
function add(r) {
  if (!r) return;
  if (r.unknown) { tally.unknown++; return; }
  tally.blind++; if (r.unique) tally.unique++;
  const b = Math.min(r.barely, 3); tally['barely' + b] = (tally['barely' + b] || 0) + 1; if (r.unique) tally['barely' + b + 'u'] = (tally['barely' + b + 'u'] || 0) + 1;
  if (r.slack1) { tally.s1++; if (r.unique) tally.s1unique++; } else { tally.no++; if (r.unique) tally.noUnique++; }
}
let mode;
if (n <= 5) {
  mode = 'exact';
  const rows = new Array(n);
  (function rec(y) { if (y === n) { add(judge(rows)); return; } for (const m of blindRows) { rows[y] = m; rec(y + 1); } })(0);
} else {
  mode = `sampled, seed ${SEED}`;
  const rand = S.rng(SEED);
  while (tally.blind + tally.unknown < SAMPLES) add(judge(Array.from({ length: n }, () => blindRows[Math.floor(rand() * blindRows.length)])));
}
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : 'n/a');
const wilson = (k, m) => { if (!m) return ''; const z = 1.96, p = k / m, d = 1 + (z * z) / m, c = (p + (z * z) / (2 * m)) / d, h = (z * Math.sqrt((p * (1 - p)) / m + (z * z) / (4 * m * m))) / d; return ` (${(100 * (c - h)).toFixed(1)}-${(100 * (c + h)).toFixed(1)})`; };
console.log(JSON.stringify({ n, mode, blindRowLayouts: blindRows.length, ...tally }));
console.log(`n=${n} barely-blind lines per picture (0, 1, 2, 3+): ` + [0, 1, 2, 3].map((b) => `${b}: ${tally['barely' + b] || 0} blind, unique ${pct(tally['barely' + b + 'u'] || 0, tally['barely' + b] || 0)}${wilson(tally['barely' + b + 'u'] || 0, tally['barely' + b] || 0)}`).join('; '));
console.log(`n=${n} ${mode}: blind ${tally.blind}, unique ${pct(tally.unique, tally.blind)}${wilson(tally.unique, tally.blind)}; with a slack-1 line ${tally.s1} (${pct(tally.s1, tally.blind)} of blind), unique among them ${pct(tally.s1unique, tally.s1)}${wilson(tally.s1unique, tally.s1)}; without ${tally.no}, unique ${pct(tally.noUnique, tally.no)}${wilson(tally.noUnique, tally.no)}; undecided ${tally.unknown}`);
