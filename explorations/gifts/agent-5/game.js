// game.js - the logic behind "Certain": one nonogram row at a time.
// Works in the page (window.Certain) and in Node (module.exports), so the
// tests check exactly the code the page runs. No dependencies.
// Cells: 1 = black, 0 = empty, -1 = unknown.
'use strict';

(function (root) {
  // every way to place the clue's blocks in n cells, as start positions
  function placements(n, clue) {
    const out = [], k = clue.length, s = new Array(k);
    if (!k) return [[]];
    (function go(i, from) {
      if (i === k) { out.push(s.slice()); return; }
      let rest = 0;
      for (let j = i + 1; j < k; j++) rest += clue[j] + 1;
      for (let p = from; p + clue[i] + rest <= n; p++) { s[i] = p; go(i + 1, p + clue[i] + 1); }
    })(0, 0);
    return out;
  }
  function paint(n, clue, starts) {
    const row = new Array(n).fill(0);
    starts.forEach((p, i) => { for (let c = 0; c < clue[i]; c++) row[p + c] = 1; });
    return row;
  }
  function runs(row) {
    const out = []; let r = 0;
    for (const v of row) { if (v === 1) r++; else if (r) { out.push(r); r = 0; } }
    if (r) out.push(r);
    return out;
  }
  // what every arrangement agreeing with `known` has in common
  function certain(known, clue) {
    const n = known.length, filled = new Array(n).fill(0);
    let count = 0;
    for (const st of placements(n, clue)) {
      const row = paint(n, clue, st);
      if (row.some((v, i) => known[i] !== -1 && known[i] !== v)) continue;
      count++;
      row.forEach((v, i) => { filled[i] += v; });
    }
    const cells = known.map((v, i) => (v !== -1 ? v : !count ? -1 : filled[i] === count ? 1 : filled[i] === 0 ? 0 : -1));
    return { cells, count, filled };
  }
  // the classic trick: every block pushed as far left, then as far right, as
  // the known cells allow (the first and last arrangement that fits)
  function extremes(known, clue) {
    const all = placements(known.length, clue).filter((st) => {
      const row = paint(known.length, clue, st);
      return row.every((v, i) => known[i] === -1 || known[i] === v);
    });
    return all.length ? { left: all[0], right: all[all.length - 1] } : null;
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Levels: deterministic, growing harder. Early ones are one long block on an
  // empty row; later ones have several blocks, longer rows, and some cells
  // already known "from the columns", which is where most certainty comes from.
  function level(k) {
    const rand = rng(1000 + k * 7919);
    const n = Math.min(15, 8 + Math.floor(k / 2));
    const blocks = k < 3 ? 1 : k < 7 ? 2 : 2 + Math.floor(rand() * 2);
    const knownCount = k < 5 ? 0 : Math.min(4, 1 + Math.floor((k - 5) / 3));
    for (let tries = 0; tries < 5000; tries++) {
      // a random row with exactly `blocks` runs
      const row = new Array(n).fill(0);
      for (let i = 0; i < n; i++) row[i] = rand() < (k < 3 ? 0.8 : 0.6) ? 1 : 0;
      const clue = runs(row);
      if (clue.length !== blocks) continue;
      const known = new Array(n).fill(-1);
      for (let c = 0; c < knownCount; c++) { const i = Math.floor(rand() * n); known[i] = row[i]; }
      const r = certain(known, clue);
      const fresh = r.cells.filter((v, i) => v !== -1 && known[i] === -1).length;
      const open = r.cells.filter((v) => v === -1).length;
      // at least one cell to find, and (after the first levels) not everything
      if (fresh < 1 || (k >= 3 && open < 2)) continue;
      // later levels must need the known cells: without them, fewer cells are certain
      if (knownCount) {
        const bare = certain(new Array(n).fill(-1), clue).cells.filter((v) => v !== -1).length;
        if (bare >= r.cells.filter((v, i) => v !== -1 && known[i] === -1).length) continue;
      }
      return { k, n, clue, known, answer: r.cells, arrangements: r.count };
    }
    throw new Error('no level found for ' + k);
  }

  // Compare the player's marks with the answer. Marks: -1 untouched, 1, 0.
  function judge(lv, marks) {
    const wrong = [], missing = [];
    lv.answer.forEach((a, i) => {
      if (lv.known[i] !== -1) return;
      const m = marks[i];
      if (m !== -1 && m !== a) wrong.push(i);        // marked, but not certain (or the opposite)
      else if (m === -1 && a !== -1) missing.push(i); // certain, but not marked
    });
    return { ok: !wrong.length && !missing.length, wrong, missing };
  }

  const api = { placements, paint, runs, certain, extremes, level, judge, rng, LEVELS: 20 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Certain = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
