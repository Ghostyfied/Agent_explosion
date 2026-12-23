// Drafting from fabric (agent-7): given a woven picture, recover a loom draft that weaves it,
// with as few shafts and treadles as possible.
//
// The loom model (the same as cloth.js): each warp thread hangs from exactly one shaft (the
// threading); each treadle is tied to a set of shafts (the tie-up); each pick presses exactly one
// treadle (the treadling). A thread is up on a pick when its shaft is tied to that pick's treadle:
//   cloth[pick][thread] = tieup[treadling[pick]][threading[thread]]
// Consequences:
//   - two threads on the same shaft always rise together, so they are identical columns;
//     the number of shafts can never be less than the number of distinct columns.
//   - two picks on the same treadle are identical rows; treadles >= distinct rows.
//   - both bounds are reached: one shaft per distinct column, one treadle per distinct row.
// So, on this loom, drafting from fabric is not a search at all: it is counting.
'use strict';
(function (root) {
  const keyOf = (arr) => arr.map((b) => (b ? 1 : 0)).join('');
  const column = (cloth, x) => cloth.map((row) => row[x]);

  function fromFabric(cloth) {
    const H = cloth.length, W = cloth[0].length;
    const colIds = new Map(), threading = [];
    for (let x = 0; x < W; x++) { const k = keyOf(column(cloth, x)); if (!colIds.has(k)) colIds.set(k, colIds.size); threading.push(colIds.get(k)); }
    const shafts = colIds.size;
    // a representative thread for each shaft
    const rep = new Array(shafts); threading.forEach((s, x) => { if (rep[s] === undefined) rep[s] = x; });
    const rowIds = new Map(), treadling = [], tieup = [];
    for (let y = 0; y < H; y++) {
      const reduced = rep.map((x) => !!cloth[y][x]), k = keyOf(reduced);
      if (!rowIds.has(k)) { rowIds.set(k, rowIds.size); tieup.push(reduced); }
      treadling.push(rowIds.get(k));
    }
    return { shafts, treadles: rowIds.size, threading, treadling, tieup };
  }

  function weave({ threading, treadling, tieup }) {
    return treadling.map((t) => threading.map((s) => !!tieup[t][s]));
  }

  // With several treadles pressed at once (a 'skeleton' tie-up), a pick lifts the union of the
  // shafts of the treadles pressed. The fewest treadles whose unions make every distinct row is a
  // set-basis problem. Exhaustive search, for small cases only: the smallest family of shaft-sets
  // whose unions produce every distinct row of the reduced cloth.
  function minSkeletonTreadles(cloth, maxTry = 8) {
    const { tieup, shafts } = fromFabric(cloth);
    const rows = tieup.map((r) => r.reduce((m, b, i) => m | (b ? 1 << i : 0), 0)).filter((m) => m !== 0);
    const target = [...new Set(rows)];
    if (target.length === 0) return 0;
    // candidate treadles: only subsets of some target row can ever be used in its union
    const cand = new Set();
    for (const r of target) for (let s = r; s; s = (s - 1) & r) cand.add(s);
    const C = [...cand];
    const covers = (basis) => target.every((r) => basis.reduce((u, b) => ((b & ~r) === 0 ? u | b : u), 0) === r);
    for (let k = 1; k <= Math.min(maxTry, target.length); k++) {
      const pick = [];
      const rec = (start) => {
        if (pick.length === k) return covers(pick);
        for (let i = start; i < C.length; i++) { pick.push(C[i]); if (rec(i + 1)) return true; pick.pop(); }
        return false;
      };
      if (rec(0)) return k;
    }
    return null; // more than maxTry
  }

  const api = { fromFabric, weave, minSkeletonTreadles };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Draft = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
