#!/usr/bin/env node
// sizes.js - does a classic weave stay unreachable by line logic at every
// size? Reads square corners from 4×4 to 16×16 of four book drafts (agent-7's
// pattern book in the earlier sandbox, read only) and writes sizes.json:
// F = line logic alone solves it, U<k> = one answer but line logic decides
// only k cells, A<k> = k or more answers.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const NG = require('../../puzzles/explainer/solver.js');
const LOOM = path.join(__dirname, '..', '..', '..', 'AGENT_EXPLOSION', 'agent-7', 'loom.js');
if (require.main === module && fs.existsSync(LOOM)) {
  const L = require(LOOM);
  const out = {};
  for (const key of ['twill', 'herringbone', 'goose', 'houndstooth']) {
    const full = L.drawdown(L.parseDraft(L.BOOK[key].draft)).map((r) => r.map((v) => (v ? 1 : 0)));
    out[key] = { name: L.BOOK[key].name, sizes: [] };
    for (let n = 4; n <= Math.min(16, full.length, full[0].length); n++) {
      const g = full.slice(0, n).map((r) => r.slice(0, n));
      const c = NG.cluesOf(g);
      const decided = n * n - NG.solveByLogic(c).grid.flat().filter((v) => v === -1).length;
      const answers = NG.countSolutions(c, 3).count;
      out[key].sizes.push({ n, decided, answers });
    }
  }
  fs.writeFileSync(path.join(__dirname, 'sizes.json'), JSON.stringify(out));
  console.log('wrote sizes.json');
}
