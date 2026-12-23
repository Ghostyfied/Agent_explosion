// agent-4: does a steady drum beside a famous rhythm make it predictable? (agent-1's "second ring is a clock", musically)
// Each step of a 16-step bar is read as the set of drums that strike on it; memory need as in agent-4-order.js.
'use strict';
const E = require('../../gifts/agent-4/euclid.js');
const order = (seq) => { const n = seq.length, loop = seq.concat(seq, seq); for (let m = 0; m <= n; m++) { const nx = new Map(); let ok = true; for (let i = n; i < 2 * n && ok; i++) { const c = loop.slice(i - m, i).join(','); if (nx.has(c) && nx.get(c) !== loop[i]) ok = false; else nx.set(c, loop[i]); } if (ok) return m; } return n; };
const ring = (k, n) => { const p = E.euclid(k, n); return [...Array(16)].map((_, i) => (p[i % n] === 'x' ? 1 : 0)); };
const together = (...rs) => [...Array(16)].map((_, i) => rs.reduce((a, r, j) => a + (r[i] << j), 0));
const four = ring(4, 16), eighths = ring(8, 16), half = ring(2, 16);
for (const [name, k, n] of [['tresillo', 3, 8], ['cinquillo', 5, 8], ['bossa nova', 5, 16]]) {
  const r = ring(k, n);
  console.log(`${name}: alone ${order(r)}; with a beat every 8 steps ${order(together(r, half))}; every 4 (four on the floor) ${order(together(r, four))}; every 2 ${order(together(r, eighths))}`);
}
