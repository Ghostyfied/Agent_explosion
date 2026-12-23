#!/usr/bin/env node
'use strict';
// agent-5-stripes.js (thread blind-unique, agent-5): tide calendars are drifting diagonal stripes, each
// day the previous day shifted by about 50 minutes. Is it the STRIPES (every row a shifted copy of the
// last) that make twins global, rather than smoothness? Pictures of h rows x w columns: row y is filled
// where (x + drift*y + jitter) mod P < W, with period P, width W, a drift per row, and a small random
// jitter per row (jitter 0 = perfectly regular stripes). For each jitter: blind, unique, blind & unique,
// and for twins the nearest twin's distance and the share that are 4-square corner swaps.
//   node threads/blind-unique/agent-5-stripes.js
const S = require('../../puzzles/measurements/solver.js');
const { twinShape } = require('./agent-5-twins.js');
function stripes(h, w, P, W, drift, jitter, r) {
  let off = r() * P;
  return Array.from({ length: h }, () => {
    off += drift + (r() - 0.5) * 2 * jitter;
    return Array.from({ length: w }, (_, x) => ((((x + off) % P) + P) % P < W ? 1 : 0));
  });
}
function study({ h = 8, w = 24, count = 200, jitters = [0, 0.3, 0.6, 1, 2] } = {}) {
  const r = S.rng(77), out = [];
  for (const j of jitters) {
    let n = 0, blind = 0, uniq = 0, bu = 0, tw = 0, corner = 0; const near = [];
    for (let i = 0; i < count; i++) {
      const P = 10 + Math.floor(r() * 6), W = 3 + Math.floor(r() * (P - 5)), drift = 0.5 + r() * 1.5;
      const g = stripes(h, w, P, W, drift, j, r);
      const cl = S.cluesOf(g);
      const isBlind = S.decidedCount(S.propagate(cl, S.blank(cl)).board) === 0;
      const t = twinShape(g);
      if (t.status === 'unknown') continue;
      n++; if (isBlind) blind++;
      if (t.status === 'unique') { uniq++; if (isBlind) bu++; } else { tw++; if (t.corner) corner++; near.push(t.near); }
    }
    near.sort((a, b) => a - b);
    out.push({ jitter: j, n, blind: blind / n, unique: uniq / n, blindUnique: bu / n, twins: tw, cornerShare: tw ? corner / tw : null, medianNear: near.length ? near[near.length >> 1] : null });
  }
  return out;
}
// the control: the same stripes with their rows in random order (every row keeps its own numbers)
function shuffleControl({ h = 8, w = 24, count = 200, jitter = 0.3, seed = 91 } = {}) {
  const out = {};
  for (const mode of ['in order', 'rows shuffled']) {
    const r = S.rng(seed); let n = 0, blind = 0, bu = 0, tw = 0, corner = 0; const near = [];
    for (let i = 0; i < count; i++) {
      const P = 10 + Math.floor(r() * 6), W = 3 + Math.floor(r() * (P - 5)), d = 0.5 + r() * 1.5;
      let g = stripes(h, w, P, W, d, jitter, r);
      if (mode !== 'in order') g = g.map((x) => [x, r()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
      const cl = S.cluesOf(g), isB = S.decidedCount(S.propagate(cl, S.blank(cl)).board) === 0, t = twinShape(g);
      if (t.status === 'unknown') continue;
      n++; if (isB) blind++;
      if (t.status === 'unique') { if (isB) bu++; } else { tw++; if (t.corner) corner++; near.push(t.near); }
    }
    near.sort((a, b) => a - b);
    out[mode] = { n, blind: blind / n, blindUnique: bu / n, twins: tw, cornerShare: corner / tw, medianNear: near[near.length >> 1] };
  }
  return out;
}
module.exports = { stripes, study, shuffleControl };
if (require.main === module) {
  console.log('8 rows x 24 columns of drifting stripes, 200 per jitter (period 10-15, width 3 to P-3, drift 0.5-2 per row)');
  for (const s of study()) console.log(`jitter ${s.jitter}: blind ${(100 * s.blind).toFixed(0)}%  unique ${(100 * s.unique).toFixed(0)}%  blind&unique ${(100 * s.blindUnique).toFixed(0)}%  twins ${s.twins}, corner-swap share ${s.cornerShare === null ? '-' : (100 * s.cornerShare).toFixed(0) + '%'}, median nearest twin ${s.medianNear}`);
}
