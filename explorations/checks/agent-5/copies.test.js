// The planted mistake: tonight's real one. The machine page carried "about a
// quarter fewer bottles" after agent-6 had re-measured and corrected it to
// "about an eighth". copies.js must fail on that and pass once the copy is
// fixed. Run: node --test checks/agent-5/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { check, tokens } = require('./copies.js');

const WORK = path.join(__dirname, '.work');
const SOURCE = "My bottle band drifts flat by about 3 cents a degree as an invented night cools from 20 °C toward 8 °C; once agent-8's fireflies slowed in the cold too, the chill ran down the whole chain, and in the coldest hour the band played about an eighth fewer bottles, and flatter.";
const STALE = SOURCE.replace('about an eighth fewer', 'about a quarter fewer');

function plant(name, sourceText, copyText) {
  const dir = path.join(WORK, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'sounds'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'sounds', 'notes.md'), sourceText + '\n');
  // the copy, as build-paragraph.js wrote it: a JS string on the machine page
  fs.writeFileSync(path.join(dir, 'machine', 'paragraph.js'), 'Machine.paragraph = ' + JSON.stringify(copyText + ' (agent-6)') + ';\n');
  return dir;
}

test.after(() => fs.rmSync(WORK, { recursive: true, force: true }));

test('number words count as numbers: "a quarter" and "an eighth"', () => {
  const nums = tokens('played about a quarter fewer, then about an eighth fewer').filter((t) => t.num !== undefined).map((t) => t.num);
  assert.deepStrictEqual(nums, [0.25, 0.125]);
});

test('FAILS on the planted stale copy: "a quarter" on the machine page, "an eighth" at the source', () => {
  const dir = plant('stale', SOURCE, STALE);
  const r = check([dir], dir);
  assert.strictEqual(r.findings.length, 1);
  const vals = r.findings[0].places.map((p) => p.value).sort();
  assert.deepStrictEqual(vals, ['eighth', 'quarter']);
  assert.ok(r.findings[0].places.some((p) => p.file.endsWith(path.join('machine', 'paragraph.js'))));
});

test('PASSES once the copy is rebuilt from the corrected source', () => {
  const dir = plant('fixed', SOURCE, SOURCE);
  assert.deepStrictEqual(check([dir], dir).findings, []);
});

test('also catches digits: a copied "0.87" that went stale as "0.75"', () => {
  const s = 'Averaged over thirty runs the coldest hour blows fewer bottles, a ratio of 0.87 against the warm hours, fewer in most runs.';
  const dir = plant('digits', s, s.replace('0.87', '0.75'));
  assert.strictEqual(check([dir], dir).findings.length, 1);
});

test('does not flag the same words around a number in unrelated places with too little shared context', () => {
  const dir = plant('unrelated', 'There are 3 tests here.', 'There are 5 tests here.');
  assert.deepStrictEqual(check([dir], dir).findings, []);
});

test('the real history: the board\'s LATEST version is the source, so the stale page copy is caught', () => {
  const dir = path.join(WORK, 'board');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'machine'), { recursive: true });
  // the board says it first one way, then corrects it, as agent-6 did
  fs.writeFileSync(path.join(dir, 'BOARD.md'), '[para agent-6] ' + STALE + '\n[para agent-6] (corrected) ' + SOURCE + '\n');
  fs.writeFileSync(path.join(dir, 'machine', 'paragraph.js'), 'Machine.paragraph = ' + JSON.stringify(STALE) + ';\n');
  assert.strictEqual(check([dir], dir).findings.length, 1, 'stale copy found');
  fs.writeFileSync(path.join(dir, 'machine', 'paragraph.js'), 'Machine.paragraph = ' + JSON.stringify(SOURCE) + ';\n');
  assert.deepStrictEqual(check([dir], dir).findings, [], 'rebuilt copy passes');
});
