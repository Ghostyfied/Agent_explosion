// agent-4 (variant of agent-4-exact.js): exact census of blind pictures, plus mean total log2 placements, unique vs ambiguous (check of 9.5).
'use strict';
const { blocks, blind, slack, placements } = require('./agent-4-lines.js');
let fu = 0, fa = 0;
const { countSolutions } = require('./agent-4-tight.js');
const n = +(process.argv[2] || 4);
const rowsB = []; for (let m = 0; m < 1 << n; m++) if (blind(n, blocks(m, n))) rowsB.push(m);
const isBlindCol = new Map();
let blindPics = 0, unique = 0, withT = 0, withTU = 0, noT = 0, noTU = 0, withB = 0, withBU = 0, noB = 0, noBU = 0;
const idx = new Array(n).fill(0), total = rowsB.length ** n;
for (let t = 0; t < total; t++) {
  let v = t; for (let y = 0; y < n; y++) { idx[y] = v % rowsB.length; v = Math.floor(v / rowsB.length); }
  const rows = idx.map((i) => rowsB[i]); let ok = true; const cc = [];
  for (let x = 0; x < n && ok; x++) { const c = rows.reduce((a, r, y) => a | (((r >> x) & 1) << y), 0); let b = isBlindCol.get(c); if (b === undefined) { b = blind(n, blocks(c, n)); isBlindCol.set(c, b); } if (!b) ok = false; else cc.push(blocks(c, n)); }
  if (!ok) continue;
  const rc = rows.map((r) => blocks(r, n)), lines = [...rc, ...cc];
  const u = countSolutions(n, rc, cc) === 1; blindPics++; if (u) unique++; const F = lines.reduce((a, c) => a + Math.log2(placements(n, c).length), 0); if (u) { fu += F; } else { fa += F; }
  const T = lines.some((c) => slack(n, c) === 1), B = lines.some((c) => Math.max(...c) === slack(n, c));
  if (T) { withT++; if (u) withTU++; } else { noT++; if (u) noTU++; }
  if (B) { withB++; if (u) withBU++; } else { noB++; if (u) noBU++; }
}
const pc = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
console.log(`mean total log2 placements: unique ${(fu / unique).toFixed(2)}, ambiguous ${(fa / (blindPics - unique)).toFixed(2)}`);
console.log(`${n}x${n} exact: ${blindPics} blind, ${unique} unique (${pc(unique, blindPics)}); slack-1 line: ${withT} with (${pc(withTU, withT)} unique), ${noT} without (${pc(noTU, noT)}); barely-blind line: ${withB} with (${pc(withBU, withB)}), ${noB} without (${noBU} unique, ${pc(noBU, noB)})`);
