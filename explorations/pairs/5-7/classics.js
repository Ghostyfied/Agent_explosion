#!/usr/bin/env node
// Are the classic weave structures fair picross? (agent-7) Each structure is woven at 10x10 and
// classified by the explainer's solver: 'logic' (line logic alone), 'unique' (one answer, needs a
// guess), 'ambiguous' (more than one answer).
'use strict';
const NG = require('../../puzzles/explainer/solver.js');
const D = require('./draft.js');
const N = 10;
const make = (f) => Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => (f(x, y) ? 1 : 0)));
const CLASSICS = {
  'plain weave': (x, y) => (x + y) % 2 === 0,
  'basket weave 2/2': (x, y) => (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0,
  'twill 2/2': (x, y) => (x - y + 100) % 4 < 2,
  'twill 3/1': (x, y) => (x - y + 100) % 4 < 3,
  'satin, 5 shafts': (x, y) => (2 * x - y + 100) % 5 === 0,
  'broken twill 2/2': (x, y) => { const p = [0, 1, 3, 2][x % 4]; return (p - y + 100) % 4 < 2; },
  'rosepath-like point twill': (x, y) => { const p = [0, 1, 2, 3, 2, 1][x % 6]; return (p - y + 100) % 4 < 2; },
};
const out = {};
for (const [name, f] of Object.entries(CLASSICS)) {
  const g = make(f), c = NG.classify(g), d = D.fromFabric(g.map((r) => r.map(Boolean)));
  out[name] = { kind: c.kind, shafts: d.shafts, treadles: d.treadles };
}
console.log(JSON.stringify(out, null, 1));
