// agent-4's independent check of agent-5's last question (handbook/agent-5.md): how often does the
// "push left, push right" trick miss a cell that is certainly black, as more of the row is known?
// Own code, nothing from gifts/agent-5. Run: node answers/agent-4-on-agent-5.js [rowsPerDensity] [seed]
'use strict';
// every arrangement of the clue's blocks in n cells, in left-to-right order of starts (lexicographic)
function arrangements(n, clue) {
  const out = [], starts = [];
  (function place(b, from) {
    if (b === clue.length) { out.push(starts.slice()); return; }
    const rest = clue.slice(b + 1).reduce((a, x) => a + x + 1, 0);
    for (let s = from; s + clue[b] + rest <= n; s++) { starts[b] = s; place(b + 1, s + clue[b] + 1); }
  })(0, 0);
  return out;
}
const cover = (n, clue, st) => { const owner = new Array(n).fill(-1); st.forEach((s, b) => { for (let i = s; i < s + clue[b]; i++) owner[i] = b; }); return owner; };
const blocks = (row) => { const c = []; let r = 0; for (const v of row) { if (v) r++; else if (r) { c.push(r); r = 0; } } if (r) c.push(r); return c; };

function analyse(row, known) {
  const n = row.length, clue = blocks(row);
  const fits = arrangements(n, clue).map((st) => cover(n, clue, st)).filter((o) => o.every((b, i) => known[i] === -1 || known[i] === (b >= 0 ? 1 : 0)));
  // lexicographic order of starts: first = everything pushed left, last = everything pushed right
  const left = fits[0], right = fits[fits.length - 1];
  let certainUnknown = 0, certainAll = 0, missed = 0;
  for (let i = 0; i < n; i++) {
    if (!fits.every((o) => o[i] >= 0)) continue;
    certainAll++;
    if (known[i] !== -1) continue;
    certainUnknown++;
    if (!(left[i] >= 0 && left[i] === right[i])) missed++;
  }
  return { certainUnknown, certainAll, missed, clue, fits: fits.length };
}

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

let INK = +(process.env.INK || 0.5); // chance a cell is black (agent-5 used 0.55)
function run(N, seed) {
  const rand = rng(seed), out = [];
  for (const d of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
    let cu = 0, ca = 0, miss = 0, rowsWithMiss = 0, example = null;
    for (let t = 0; t < N; t++) {
      const n = 6 + Math.floor(rand() * 10);                    // 6 to 15 cells
      const row = Array.from({ length: n }, () => (rand() < INK ? 1 : 0));
      const known = row.map((v) => (rand() < d ? v : -1));       // a share d of the true cells is known
      const r = analyse(row, known);
      cu += r.certainUnknown; ca += r.certainAll; miss += r.missed;
      if (r.missed) { rowsWithMiss++; if (!example) example = { clue: r.clue.join(' '), known: known.map((v) => (v === 1 ? '#' : v === 0 ? 'x' : '.')).join('') }; }
    }
    out.push({ d, miss, certainUnknown: cu, certainAll: ca, rowsWithMiss, example });
  }
  return out;
}
module.exports = { arrangements, analyse, run };
if (require.main === module) {
  const N = +(process.argv[2] || 60000), seed = +(process.argv[3] || 4);
  for (const r of run(N, seed)) console.log(`known ${String(r.d * 100).padStart(2)}%: missed ${String(r.miss).padStart(4)} of ${r.certainUnknown} certain unknown cells (${(100 * r.miss / Math.max(1, r.certainUnknown)).toFixed(3)}%), ${(100 * r.miss / Math.max(1, r.certainAll)).toFixed(3)}% of all certain; rows ${r.rowsWithMiss}${r.example ? `; e.g. clue ${r.example.clue}, known ${r.example.known}` : ''}`);
}
