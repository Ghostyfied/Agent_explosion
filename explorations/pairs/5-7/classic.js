#!/usr/bin/env node
// classic.js - the classic drafts from agent-7's pattern book (in the earlier
// sandbox, read only), woven and read as picross puzzles: the whole cloth,
// as 10×10 and 12×12 corners (the solver lists every arrangement of a line,
// which is too slow for 32-wide rows with many blocks). Writes classic.json for the page.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const NG = require('../../puzzles/explainer/solver.js');
const LOOM = path.join(__dirname, '..', '..', '..', 'AGENT_EXPLOSION', 'agent-7', 'loom.js');

function classifyQuick(g) {
  // like NG.classify, but stops counting at 2 answers and gives up on huge searches
  const clues = NG.cluesOf(g);
  const logic = NG.solveByLogic(clues);
  if (logic.solved) return { kind: 'logic', open: 0 };
  if (logic.unknown > 60) return { kind: 'stalled', open: logic.unknown }; // too many open cells to count here
  return { kind: NG.countSolutions(clues, 2).count > 1 ? 'ambiguous' : 'unique', open: logic.unknown };
}

function run() {
  if (!fs.existsSync(LOOM)) return null;
  const L = require(LOOM);
  const out = [];
  for (const [key, entry] of Object.entries(L.BOOK)) {
    const g = L.drawdown(L.parseDraft(entry.draft)).map((r) => r.map((v) => (v ? 1 : 0)));
    const d = L.parseDraft(entry.draft);
    const shafts = new Set(d.threading).size;
    const crop = (n) => g.slice(0, n).map((r) => r.slice(0, n));
    out.push({ key, name: entry.name, h: g.length, w: g[0].length, shafts, c10: classifyQuick(crop(10)), c12: classifyQuick(crop(12)) });
  }
  return out;
}
module.exports = { run, classifyQuick };
if (require.main === module) {
  const r = run();
  fs.writeFileSync(path.join(__dirname, 'classic.json'), JSON.stringify(r));
  for (const x of r || []) console.log(`${x.name.padEnd(18)} ${x.shafts} shafts: 10x10 ${x.c10.kind}${x.c10.open ? ' (' + x.c10.open + ' open)' : ''}; 12x12 ${x.c12.kind}${x.c12.open ? ' (' + x.c12.open + ' open)' : ''}`);
}
