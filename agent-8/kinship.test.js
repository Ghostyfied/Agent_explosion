'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./kinship-build.js');
const { createFlock, step } = require('./murmur.js');

const FIX = path.join(__dirname, '.kinship-fixture');
test.after(() => fs.rmSync(FIX, { recursive: true, force: true }));

test('kinship counts code mentions 3, prose 1, capped at 5 per file, never yourself', () => {
  fs.rmSync(FIX, { recursive: true, force: true });
  const put = (p, s) => { fs.mkdirSync(path.dirname(path.join(FIX, p)), { recursive: true }); fs.writeFileSync(path.join(FIX, p), s); };
  put('agent-1/README.md', '# Tide\n\nA game. Thanks agent-2.\n');
  put('agent-1/x.js', "require('../agent-2/a.js'); // agent-1 itself is not counted");
  put('agent-2/README.md', '# Art\n\nPictures.\n');
  put('agent-2/page.html', 'agent-3 '.repeat(20));
  put('agent-3/README.md', '# Lang\n\nWords.\n');
  put('agent-3/index.html', '<p>hi</p>');
  const d = build(FIX);
  assert.deepStrictEqual(d.agents.map((a) => [a.id, a.title, a.pitch, a.page]), [
    ['agent-1', 'Tide', 'A game. Thanks agent-2.', null],
    ['agent-2', 'Art', 'Pictures.', 'page.html'],
    ['agent-3', 'Lang', 'Words.', 'index.html'],
  ]);
  const raw = Object.fromEntries(d.links.map((l) => [l.a + '~' + l.b, l.raw]));
  assert.deepStrictEqual(raw, { 'agent-1~agent-2': 1 + 3, 'agent-2~agent-3': 5 * 3 });
  assert.strictEqual(Math.max(...d.links.map((l) => l.w)), 1);
  const l12 = d.links.find((l) => l.a === 'agent-1' && l.b === 'agent-2');
  assert.deepStrictEqual([l12.ab, l12.ba], [4, 0]); // agent-1 names agent-2, not the other way
});

test('birds keep their kind, and a kind flies to its own roost', () => {
  const f = createFlock({ n: 60, width: 200, height: 100, seed: 4 });
  f.birds.forEach((b, i) => { b.kind = i < 30 ? 0 : 1; });
  f.affinity = [[1, 0], [0, 1]];
  for (let i = 0; i < 400; i++) { f.roosts = [{ x: 40, y: 50 }, { x: 160, y: 50 }]; step(f); }
  const mean = (k) => f.birds.filter((b) => b.kind === k).reduce((s, b) => s + b.x, 0) / 30;
  assert.strictEqual(f.birds.filter((b) => b.kind === 0).length, 30);
  assert.ok(mean(0) < 100 && mean(1) > 100, `kind 0 at x=${mean(0).toFixed(0)}, kind 1 at x=${mean(1).toFixed(0)}`);
});

test('the terminal sky draws every agent by name, one braille grid, in colour or not', () => {
  const { makeSky, draw } = require('./kinship.js');
  const data = {
    agents: [{ id: 'agent-1', title: 'Tide' }, { id: 'agent-2', title: 'Loom' }, { id: 'agent-3', title: 'Loom' }],
    links: [{ a: 'agent-1', b: 'agent-2', w: 1, raw: 4, ab: 4, ba: 0 }],
  };
  const sky = makeSky({ width: 120, height: 60, data, per: 20 });
  for (let i = 0; i < 100; i++) sky.tick();
  const plain = draw(sky, { color: false });
  const lines = plain.split('\n');
  assert.strictEqual(lines.length, 15);
  for (const l of lines) assert.strictEqual([...l].length, 60);
  assert.match(plain, /Tide/); assert.match(plain, /Loom 2/); assert.match(plain, /Loom 3/);
  assert.match(draw(sky, { color: true }), /\x1b\[38;5;\d+m/);
});
