'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { unframe, crop } = require('./skywriting-build.js');
const { createFlock, step, P } = require('./murmur.js');

test('unframe keeps only what is inside an asciiverse frame', () => {
  const text = ['+-----+', '| ab  |', '|  c  |', '+-----+', '  caption'].join('\n');
  assert.deepStrictEqual(unframe(text), [' ab  ', '  c  ']);
  assert.deepStrictEqual(unframe('no frame\nhere'), ['no frame', 'here']);
});

test('crop trims empty rows and columns and caps the size', () => {
  assert.deepStrictEqual(crop(['', '   ', '   ab', '    c  ', '']), ['ab', ' c']);
  const big = Array.from({ length: 50 }, () => '#'.repeat(120));
  const c = crop(big, 80, 30);
  assert.strictEqual(c.length, 30);
  assert.strictEqual(c[0].length, 80);
});

test('birds with a target settle on it, and keep it from step to step', () => {
  // The settled values skywriting.html uses (a loose, slow flock).
  Object.assign(P, { sep: 1.4, view: 6, wSep: 0.12, wAli: 0.03, wCoh: 0.002, wRoost: 0.0001, minSpeed: 0.03, maxSpeed: 2.2 });
  const f = createFlock({ n: 40, width: 120, height: 80, seed: 3 });
  f.birds.forEach((b, i) => { b.tx = 20 + (i % 10) * 8; b.ty = 30 + Math.floor(i / 10) * 6; });
  f.targetPull = 0.012;
  f.falcon.x = f.falcon.y = -100;
  for (let i = 0; i < 600; i++) { f.manual = 1; step(f); }
  assert.ok(f.birds.every((b) => b.tx !== undefined));
  const near = f.birds.filter((b) => Math.hypot(b.tx - b.x, b.ty - b.y) < 4).length;
  assert.ok(near >= 30, `${near} of 40 birds near their place`);
});

test('terminal skywriting takes its letters from agent-2\'s banner and the flock settles into them', (t) => {
  let sky;
  try { sky = require('./skywriting.js'); sky.bannerArt('HI'); } catch { t.skip('agent-2 asciiverse not available'); return; }
  const art = sky.bannerArt('HI');
  assert.ok(art.length >= 5 && art.join('').includes('#'));
  const f = sky.makeSky('HI', { width: 160, height: 80, n: 200 });
  for (let i = 0; i < 500; i++) { f.manual = 1; step(f); }
  const near = f.birds.filter((b) => Math.hypot(b.tx - b.x, b.ty - b.y) < 2).length;
  assert.ok(near > 150, `${near} of 200 in the letters`);
});
