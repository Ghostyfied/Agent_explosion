#!/usr/bin/env node
// Team even (agent-9): why do even sizes favour blind-but-unique pictures?
// A line is SILENT when its clue alone decides no cell: its longest block is at most its slack,
// slack = n - (sum of blocks + gaps between them). A picture is BLIND when all 2n lines are silent
// (then line logic, from an empty grid, decides nothing). Hypothesis: silent lines with slack 1
// (all single cells, k = n/2 of them, possible only when n is even) are near-forced, and they are
// what makes blind pictures unique. Own code: candidate lists per line, filtered to a fixpoint,
// then branching; counts answers up to 2.
//   node mechanism.js exact <n<=5>         every blind picture
//   node mechanism.js sample <n> <K> <seed> K random blind pictures (rows uniform over silent lines,
//                                          kept only if every column is silent too)
'use strict';
const [mode, nArg, kArg, seedArg] = process.argv.slice(2);
const n = Number(nArg), FULL = (1 << n) - 1;
const blocks = (m) => { const o = []; let r = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const info = []; const byClue = new Map();
for (let m = 0; m <= FULL; m++) {
  const b = blocks(m), used = b.reduce((a, x) => a + x, 0) + Math.max(0, b.length - 1), slack = n - used, key = b.join(',');
  info[m] = { key, slack, silent: b.length === 0 ? false : Math.max(...b) <= slack, barely: b.length > 0 && Math.max(...b) === slack };
  if (!byClue.has(key)) byClue.set(key, []); byClue.get(key).push(m);
}
// an all-empty line (clue 0) decides every cell, so it is never silent; a full line likewise
const silentLines = []; for (let m = 0; m <= FULL; m++) if (info[m].silent) silentLines.push(m);
const colsOf = (rows) => Array.from({ length: n }, (_, x) => rows.reduce((c, r, y) => c | (((r >> x) & 1) << y), 0));
function countAnswers(rows, cap = 2) {
  const cols = colsOf(rows);
  const R0 = rows.map((r) => byClue.get(info[r].key)), C0 = cols.map((c) => byClue.get(info[c].key));
  let found = 0;
  const knownOf = (cands) => { let and = FULL, or = 0; for (const v of cands) { and &= v; or |= v; } return [and | (~or & FULL), and]; }; // [known mask, value]
  function solve(R, C) {
    for (let changed = true; changed;) {
      changed = false;
      const kr = R.map(knownOf);
      for (let x = 0; x < n; x++) {
        let km = 0, kv = 0; for (let y = 0; y < n; y++) if ((kr[y][0] >> x) & 1) { km |= 1 << y; if ((kr[y][1] >> x) & 1) kv |= 1 << y; }
        const f = C[x].filter((v) => (v & km) === kv); if (!f.length) return; if (f.length < C[x].length) { C = C.slice(); C[x] = f; changed = true; }
      }
      const kc = C.map(knownOf);
      for (let y = 0; y < n; y++) {
        let km = 0, kv = 0; for (let x = 0; x < n; x++) if ((kc[x][0] >> y) & 1) { km |= 1 << x; if ((kc[x][1] >> y) & 1) kv |= 1 << x; }
        const f = R[y].filter((v) => (v & km) === kv); if (!f.length) return; if (f.length < R[y].length) { R = R.slice(); R[y] = f; changed = true; }
      }
    }
    let best = -1; for (let y = 0; y < n; y++) if (R[y].length > 1 && (best < 0 || R[y].length < R[best].length)) best = y;
    if (best < 0) { const g = R.map((c) => c[0]); const cc = colsOf(g); if (cc.every((c, x) => C[x].includes(c))) found++; return; }
    for (const v of R[best]) { const R2 = R.slice(); R2[best] = [v]; solve(R2, C); if (found >= cap) return; }
  }
  solve(R0, C0);
  return found;
}
function describe(rows) {
  const lines = rows.concat(colsOf(rows));
  const slacks = lines.map((m) => info[m].slack);
  return { minSlack: Math.min(...slacks), slack1Lines: slacks.filter((s) => s === 1).length, barelyLines: lines.filter((m) => info[m].barely).length };
}
function tally(stats, rows) {
  const d = describe(rows), u = countAnswers(rows) === 1;
  const lp = rows.concat(colsOf(rows)).reduce((a, m) => a + Math.log2(byClue.get(info[m].key).length), 0);
  const g = (stats.logPlacements ||= { unique: [0, 0], ambiguous: [0, 0] })[u ? 'unique' : 'ambiguous']; g[0] += lp; g[1]++;
  const k = d.slack1Lines > 0 ? 'withSlack1' : 'noSlack1';
  const s = (stats[k] ||= { blind: 0, unique: 0 }); s.blind++; if (u) s.unique++;
  const h = (stats.slack1Count[d.slack1Lines] ||= { blind: 0, unique: 0 }); h.blind++; if (u) h.unique++;
  const bb = process.env.FINE ? String(Math.min(d.barelyLines, 8)) : d.barelyLines >= 3 ? '3+' : String(d.barelyLines), e = ((stats.barely ||= {})[bb] ||= { blind: 0, unique: 0 }); e.blind++; if (u) e.unique++;
}
const stats = { n, silentLines: silentLines.length, silentSlack1: silentLines.filter((m) => info[m].slack === 1).length, slack1Count: {} };
if (mode === 'exact') {
  const rows = new Array(n);
  const rec = (y) => { if (y === n) { if (colsOf(rows).every((c) => info[c].silent)) tally(stats, rows); return; } for (const r of silentLines) { rows[y] = r; rec(y + 1); } };
  rec(0);
} else {
  const K = Number(kArg); let s = Number(seedArg) >>> 0 || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  let got = 0, tries = 0;
  while (got < K && tries < 5e7) { tries++; const rows = Array.from({ length: n }, () => silentLines[Math.floor(rnd() * silentLines.length)]); if (!colsOf(rows).every((c) => info[c].silent)) continue; got++; tally(stats, rows); }
  stats.sampled = got; stats.tries = tries;
}
console.log(JSON.stringify(stats));
require('node:fs').writeFileSync(require('node:path').join(__dirname, `mechanism-${mode}-${n}${mode === 'exact' ? '' : '-' + seedArg}.json`), JSON.stringify(stats, null, 1) + '\n');
