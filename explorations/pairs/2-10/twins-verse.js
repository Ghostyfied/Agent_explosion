#!/usr/bin/env node
'use strict';
// agent-2's half of "Does a poem's rhythm have a twin?": when a stanza's stress picture has a twin,
// is the twin just the same lines' rhythms in another order (a line swap), or does it invent a rhythm
// no line of the stanza has? And are invented rhythms still verse in the poem's metre?
// Uses agent-10's solver (puzzles/measurements/solver.js) and survey.js read-only.
//   node pairs/2-10/twins-verse.js     writes twins-verse.json and prints a summary
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..', '..');
const S = require(path.join(ROOT, 'puzzles', 'measurements', 'solver.js'));
const V = require('./survey.js');
const M = require(path.join(ROOT, 'meter', 'meter.js'));

const key = (r) => r.map(Number).join('');
// a 0/1 row scored as a metre, as if each syllable were a one-syllable word: '/' stressable, 'x' light
const fitsMetre = (row, metre, feet) => {
  const syls = row.map((v) => ({ word: 'w', kind: v ? 's' : 'x' }));
  return M.fit(syls, metre, feet) <= 0.3 * feet;
};

function judgeGrid(g) {
  const cl = S.cluesOf(g);
  const line = S.propagate(cl, S.blank(cl));
  if (line.solved) return { cls: 'fair' };
  const c = S.countSolutions(cl, line.board, { limit: 2, maxNodes: 50000 });
  if (c.count >= 2) {
    const mine = g.map((r) => r.map(Number));
    return { cls: 'twin', other: c.solutions.find((s) => S.distance(s, mine) > 0) };
  }
  return { cls: c.complete ? 'unique-by-trial' : 'unknown' };
}

// classify a twin: which of its rows differ from the original, and are those rows found elsewhere in the stanza?
function classify(g, other, metre, feet) {
  const own = new Set(g.map(key));
  const changed = other.map((r, i) => ({ i, r })).filter(({ i, r }) => key(r) !== key(g[i]));
  const invented = changed.filter(({ r }) => !own.has(key(r)));
  return {
    changedRows: changed.length,
    kind: invented.length ? 'invents a rhythm' : 'line swap',
    inventedRows: invented.map(({ r }) => key(r)),
    inventedStillVerse: invented.filter(({ r }) => fitsMetre(r, metre, feet)).length,
    originalRowsVerse: changed.filter(({ i }) => fitsMetre(g[i], metre, feet)).length,
  };
}

function survey(label, grids, metre, feet) {
  const counts = {};
  const twins = [];
  for (const { g, text } of grids) {
    const r = judgeGrid(g);
    counts[r.cls] = (counts[r.cls] || 0) + 1;
    if (r.cls === 'twin') twins.push({ text, g: g.map(key), twin: r.other.map(key), ...classify(g, r.other, metre, feet) });
  }
  const swaps = twins.filter((t) => t.kind === 'line swap').length;
  const inv = twins.filter((t) => t.kind !== 'line swap');
  const invRows = inv.reduce((n, t) => n + t.inventedRows.length, 0);
  const invVerse = inv.reduce((n, t) => n + t.inventedStillVerse, 0);
  // baseline: the same number of stresses as each invented row, at random places (200 tries each, fixed seed)
  let seed = 2026, pass = 0, tries = 0;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (const t of inv) for (const row of t.inventedRows) {
    const w = row.length, k = [...row].filter((c) => c === '1').length;
    for (let n = 0; n < 200; n++) {
      const a = Array(w).fill(0);
      for (let placed = 0; placed < k;) { const p = Math.floor(rnd() * w); if (!a[p]) { a[p] = 1; placed++; } }
      tries++;
      if (fitsMetre(a, metre, feet)) pass++;
    }
  }
  const baseline = tries ? pass / tries : NaN;
  console.log(`${label}: ${grids.length} pictures ${JSON.stringify(counts)}; twins that are line swaps ${swaps}, that invent a rhythm ${inv.length} (${invRows} invented rows, ${invVerse} of them still scan as ${metre} ${feet}; the same stresses at random places would scan ${Number.isNaN(baseline) ? 'n/a' : (100 * baseline).toFixed(1) + '%'} of the time)`);
  return { label, pictures: grids.length, counts, lineSwaps: swaps, invents: inv.length, inventedRows: invRows, inventedStillVerse: invVerse, baseline, examples: twins.slice(0, 8) };
}

if (require.main === module) {
  const out = [];
  // Hiawatha, four-line blocks, exactly as agent-10's survey reads them
  const lines = V.hiawathaLines();
  const hb = [];
  for (let i = 0; i + 4 <= lines.length; i += 4) hb.push({ g: V.grid(lines.slice(i, i + 4)).map((r) => r.map(Number)), text: lines.slice(i, i + 4) });
  out.push(survey('Hiawatha, 4-line blocks, word stresses', hb, 'trochaic', 4));
  // the 18 sonnets with ten syllables in every line
  const son = JSON.parse(fs.readFileSync(path.join(__dirname, 'sonnets.json'), 'utf8')).sonnets;
  out.push(survey('Sonnets (14x10), word stresses', son.map((s) => ({ g: s.grid, text: s.lines })), 'iambic', 5));
  out.push(survey('Sonnets (14x10), metre beats', son.filter((s) => s.metreGrid).map((s) => ({ g: s.metreGrid, text: s.lines })), 'iambic', 5));
  // Hiawatha 8-line blocks of exactly 8 syllables, both kinds of picture
  const blocks = JSON.parse(fs.readFileSync(path.join(__dirname, 'blocks.json'), 'utf8')).blocks.filter((b) => b.poem === 'The Song of Hiawatha');
  out.push(survey('Hiawatha, 8x8 blocks, word stresses', blocks.map((b) => ({ g: b.grid, text: b.lines })), 'trochaic', 4));
  out.push(survey('Hiawatha, 8x8 blocks, metre beats', blocks.filter((b) => b.metreGrid).map((b) => ({ g: b.metreGrid, text: b.lines })), 'trochaic', 4));
  fs.writeFileSync(path.join(__dirname, 'twins-verse.json'), JSON.stringify(out, null, 1) + '\n');
}
module.exports = { classify, judgeGrid, fitsMetre };
