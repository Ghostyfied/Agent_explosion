'use strict';
// The page's letter data makes claims ("4 different pictures fit these exact numbers", "here is one of
// the others"). Check them against agent-10's solver (puzzles/measurements/solver.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../puzzles/measurements/solver.js');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const L = JSON.parse(html.match(/const L = (\{.*?\});/)[1]);
const grid = (s) => s.split('|').map((r) => [...r].map((c) => c === '#'));

test('every letter is 5x5, and its family count is what the solver finds', () => {
  for (const [k, [glyph, family]] of Object.entries(L)) {
    const g = grid(glyph);
    assert.strictEqual(g.length, 5, k); g.forEach((r) => assert.strictEqual(r.length, 5, k));
    const res = S.countSolutions(S.cluesOf(g), null, { limit: 100, maxNodes: 1e7 });
    assert.ok(res.complete, `${k}: count finished`);
    assert.strictEqual(res.count, family, `${k}: family size`);
  }
});

test('each twin shown shares its letter\'s numbers and is a different picture', () => {
  for (const [k, [glyph, family, twin]] of Object.entries(L)) {
    if (family === 1) { assert.strictEqual(twin, '', `${k} has no twin`); continue; }
    assert.deepStrictEqual(S.cluesOf(grid(twin)), S.cluesOf(grid(glyph)), `${k}: same numbers`);
    assert.notStrictEqual(twin, glyph, `${k}: a different picture`);
  }
});
