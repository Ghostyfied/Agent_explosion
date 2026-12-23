// agent-4, mash/even-surprise: every rhythm of k beats in n steps (up to turning: necklaces), n = 2..16, with how even it is.
// Writes necklaces.json. Run: node mash/even-surprise/agent-4-necklaces.js
'use strict';
const fs = require('node:fs'), path = require('node:path');
const E = require('../../gifts/agent-4/euclid.js');
const rot = (p, r) => p.slice(r) + p.slice(0, r);
const canon = (p) => { let best = p; for (let r = 1; r < p.length; r++) { const q = rot(p, r); if (q < best) best = q; } return best; };
// how far the beats run ahead of or behind an even share, over one full turn (the same from any starting step)
function windowOf(p) { const n = p.length, k = [...p].filter((c) => c === 'x').length; let L = 0, mx = 0, mn = 0; for (let y = 1; y <= n; y++) { if (p[y - 1] === 'x') L++; const e = L - (k * y) / n; mx = Math.max(mx, e); mn = Math.min(mn, e); } return mx - mn; }
function gapsOf(p) { const at = []; for (let i = 0; i < p.length; i++) if (p[i] === 'x') at.push(i); return at.map((a, i) => (i + 1 < at.length ? at[i + 1] - a : p.length - a + at[0])); }
function periodOf(p) { for (let d = 1; d <= p.length; d++) if (p.length % d === 0 && rot(p, d) === p) return d; return p.length; }
const NAMED = Object.fromEntries(E.TRADITIONS.map((t) => [canon(E.euclid(t.k, t.n)), t.name]));
const out = [];
for (let n = 2; n <= 16; n++) {
  const seen = new Set();
  for (let m = 1; m < (1 << n) - 1; m++) {
    const p = [...Array(n)].map((_, i) => ((m >> i) & 1 ? 'x' : '.')).join(''), c = canon(p);
    if (seen.has(c)) continue; seen.add(c);
    const k = [...c].filter((ch) => ch === 'x').length, g = gapsOf(c), e = canon(E.euclid(k, n));
    out.push({ n, k, pattern: c, window: +windowOf(c).toFixed(4), gapSpread: Math.max(...g) - Math.min(...g), euclid: c === e, period: periodOf(c), named: NAMED[c] || null });
  }
}
// sanity: the drift window is under one step exactly for Euclid's rhythm
const bad = out.filter((r) => (r.window < 1 - 1e-9) !== r.euclid).length;
fs.writeFileSync(path.join(__dirname, 'necklaces.json'), JSON.stringify(out));
console.log(`${out.length} necklaces (n = 2..16, 1 <= k < n); Euclid's: ${out.filter((r) => r.euclid).length}; window<1 <-> Euclid mismatches: ${bad}; named: ${out.filter((r) => r.named).map((r) => r.named + ' ' + r.pattern).join(', ')}`);
