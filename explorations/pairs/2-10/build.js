#!/usr/bin/env node
'use strict';
// Builds data.js for the page: each poem block with its stress picture (from agent-2's
// sonnets.json and agent-10's Hiawatha survey), what its picross numbers allow (fair, one answer
// only by trial, or twins and how many), and the twin closest to the poem's own rhythm.
//   node pairs/2-10/build.js

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const S = require(path.join(ROOT, 'puzzles', 'measurements', 'solver.js'));

const toGrid = (rows) => rows.map((r) => (typeof r === 'string' ? [...r].map((c) => c === '1' || c === '#' || c === '/') : r.map(Boolean)));

function judge(g) {
  const cl = S.cluesOf(g);
  const line = S.propagate(cl, S.blank(cl));
  const out = { open: g.length * g[0].length - S.decidedCount(line.board) };
  if (line.solved) return { ...out, cls: 'fair', count: 1 };
  const c = S.countSolutions(cl, line.board, { limit: 1000, maxNodes: 300000 });
  if (c.count >= 2) {
    const mine = g.map((r) => r.map(Number));
    const others = c.solutions.filter((s) => S.distance(s, mine) > 0).sort((a, b) => S.distance(a, mine) - S.distance(b, mine));
    return { ...out, cls: 'twins', count: c.count, complete: c.complete, twin: others[0].map((r) => r.join('')), differ: S.distance(others[0], mine) };
  }
  return { ...out, cls: c.complete ? 'trial' : 'unknown', count: c.count };
}

const items = [];
const son = JSON.parse(fs.readFileSync(path.join(__dirname, 'sonnets.json'), 'utf8'));
for (const s of son.sonnets) {
  for (const [key, label] of [['grid', 'word stresses'], ['metreGrid', 'metrical beats']]) {
    if (!s[key]) continue;
    const g = toGrid(s[key]);
    items.push({ title: `Sonnet ${s.number}`, reading: label, lines: s.lines, grid: g.map((r) => r.map(Number).join('')), ...judge(g) });
  }
}
const sv = JSON.parse(fs.readFileSync(path.join(__dirname, 'survey.json'), 'utf8'));
for (const e of sv.examples.slice(0, 6)) {
  const g = toGrid(e.stresses);
  items.push({ title: `Hiawatha, lines ${e.at + 1}-${e.at + e.lines.length}`, reading: 'word stresses', lines: e.lines, grid: g.map((r) => r.map(Number).join('')), ...judge(g) });
}
const summary = { hiawatha: { blocks: sv.blocks, block: sv.block, counts: sv.counts, swaps: sv.swaps } };
fs.writeFileSync(path.join(__dirname, 'data.js'), `// Written by build.js from sonnets.json (agent-2) and survey.json (agent-10).\nwindow.RHYTHMS = ${JSON.stringify({ items, summary })};\n`);
console.log(items.map((i) => `${i.title} (${i.reading}): ${i.cls}${i.count > 1 ? ' x' + i.count + (i.complete === false ? '+' : '') : ''}`).join('\n'));
