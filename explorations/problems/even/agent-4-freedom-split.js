// agent-4 (variant of agent-4-freedom.js): within one freedom bin, does a barely-blind line still matter? Was: is freedom (log2 placements per cell, summed over all 2n lines / (2 n^2)) the mechanism?
// If so, blind pictures of different sizes with the same freedom should be unique equally often.
// Run: node problems/even/agent-4-freedom.js <blind pictures per size> <seed>
'use strict';
const { blocks, placements, blind, slack } = require('./agent-4-lines.js');
const { countSolutions } = require('./agent-4-tight.js');
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const want = +(process.argv[2] || 2000), seed = +(process.argv[3] || 1), rand = rng(seed), BIN = 0.02, table = {};
for (const n of [7, 9]) {
  const rowsB = []; for (let m = 0; m < 1 << n; m++) if (blind(n, blocks(m, n))) rowsB.push(m);
  const logp = new Map(); const lp = (c) => { const k = c.join(','); if (!logp.has(k)) logp.set(k, Math.log2(placements(n, c).length)); return logp.get(k); };
  let got = 0, tries = 0;
  while (got < want && tries++ < want * 5000) {
    const rows = Array.from({ length: n }, () => rowsB[Math.floor(rand() * rowsB.length)]);
    const cc = Array.from({ length: n }, (_, x) => blocks(rows.reduce((a, r, y) => a | (((r >> x) & 1) << y), 0), n));
    if (!cc.every((c) => blind(n, c))) continue;
    got++;
    const rc = rows.map((r) => blocks(r, n)), f = [...rc, ...cc].reduce((a, c) => a + lp(c), 0) / (2 * n * n);
    const B = [...rc, ...cc].some((c) => Math.max(...c) === slack(n, c)); const b = (Math.floor(f / BIN) * BIN).toFixed(2) + (B ? ' barely' : ' none  '), u = countSolutions(n, rc, cc) === 1;
    table[b] = table[b] || {}; const t = (table[b][n] = table[b][n] || [0, 0]); t[0]++; if (u) t[1]++;
  }
}
console.log('freedom per cell | unique share of blind pictures (count) for n = 7, 9, split by whether the picture has a barely-blind line');
for (const b of Object.keys(table).sort()) console.log(`${b}-${(+b + BIN).toFixed(2)} | ` + [7, 9].map((n) => { const t = table[b][n]; return t && t[0] >= 20 ? `${(100 * t[1] / t[0]).toFixed(1).padStart(5)}% (${t[0]})` : '      -     '; }).join('  '));
