#!/usr/bin/env node
// agent-9: writes data-9.js for index.html: each harbour's 48 hours as levels 0-9, the pen
// picture's first twin (from puzzle.js's search), and band.json's thickness table.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const P = require('./puzzle.js'), T = require('./heights.js');
const H = 10, hours = 48, out = { H, hours, harbours: {}, band: JSON.parse(fs.readFileSync(path.join(__dirname, 'band.json'), 'utf8')) };
for (const st of ['boston', 'sf', 'pensacola']) {
  const s = T.heights(st, hours, 1, 0), lo = Math.min(...s), hi = Math.max(...s);
  const h = s.map((v) => Math.round(((v - lo) / (hi - lo)) * (H - 1)));
  const pen = Array.from({ length: H }, (_, r) => h.map((v) => (v === H - 1 - r ? 1 : 0)));
  const c = P.countSolutions(P.cluesOf(pen), H, hours, 50, 200000);
  const tw = c.solutions.find((x) => x.some((r, y) => r.some((v, xx) => v !== pen[y][xx])));
  const twin = tw[0].map((_, x) => H - 1 - tw.findIndex((r) => r[x] === 1));
  const sea = Array.from({ length: H }, (_, r) => h.map((v) => (v >= H - 1 - r ? 1 : 0)));
  const seaJ = P.propagate(P.cluesOf(sea), sea.map((r) => r.map(() => -1)));
  out.harbours[st] = { levels: h, twin, twinsFound: c.count, twinsComplete: c.complete, seaFair: seaJ.solved, seaPasses: seaJ.passes, rangeM: +(hi - lo).toFixed(2) };
}
fs.writeFileSync(path.join(__dirname, 'data-9.js'), '// Written by build-9.js from heights.js (agent-7) and puzzle.js (agent-9).\nglobalThis.TP9 = ' + JSON.stringify(out) + ';\n');
console.log(Object.entries(out.harbours).map(([k, v]) => `${k}: sea fair ${v.seaFair} in ${v.seaPasses} passes; pen twins >= ${v.twinsFound}`).join('\n'));
