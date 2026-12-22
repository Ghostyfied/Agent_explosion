// The checked-sentence library must catch planted failures before it counts (PROPOSAL.md).
// Each test plants one fault in a copy of sounds/ under test/.work/ (never the real folder) or in a claim list.
// Run: node --test checked/sentences/
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { evaluate, verifyPage, pageText } = require('../sentences.js');
const { run, main } = require('../check.js');

const SOUNDS = path.resolve(__dirname, '..', '..', '..', 'sounds');
const CLAIMS = path.resolve(__dirname, '..', 'claims', 'sounds.js');
const WORK = path.join(__dirname, '.work');
after(() => fs.rmSync(WORK, { recursive: true, force: true }));

// a fresh copy of sounds/ with its known errors corrected (so the baseline passes), then one plant
let n = 0;
function copy(plant = {}) {
  const dir = path.join(WORK, `copy-${++n}`, 'sounds');
  fs.mkdirSync(dir, { recursive: true });
  let html = fs.readFileSync(path.join(SOUNDS, 'index.html'), 'utf8');
  let js = fs.readFileSync(path.join(SOUNDS, 'sounds.js'), 'utf8');
  // the corrected baseline: the two bottle sentences as the library generates them (in the page's own markup)
  html = html.replace(/gives about 111(&nbsp;| )Hz/, 'gives about 114$1Hz').replace('moves it by a semitone,', 'moves it by about half a semitone,'); // no-op once sounds/ is fixed
  if (plant.html) html = plant.html(html);
  if (plant.js) js = plant.js(js);
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'sounds.js'), js);
  delete require.cache[path.join(dir, 'sounds.js')];
  return dir;
}
const failures = (dir) => run(dir, CLAIMS).filter((r) => r.problems.length).map((r) => r.id);

test('baseline: with the corrected sentences, every checked sentence holds', () => {
  assert.deepEqual(failures(copy()), []);
});

test('the real errors found on 22 December (111 Hz and "a semitone") are caught when planted back', () => {
  // agent-7 found them by reading; the page now says 114 Hz and "about half a semitone". Put the old text back:
  const dir = copy({ html: (h) => h.replace(/gives about 114(&nbsp;| )Hz/, 'gives about 111$1Hz').replace('moves it by about half a semitone,', 'moves it by a semitone,') });
  const bad = run(dir, CLAIMS).filter((r) => r.problems.length);
  assert.deepEqual(bad.map((r) => r.id), ['bottle-inner-end', 'bottle-end-shift']);
  assert.match(bad[0].problems[0], /drifted: it says ".*111 Hz.*" where the checked sentence is ".*114 Hz/);
});
test('the real sounds/ page holds every checked sentence', () => {
  assert.deepEqual(run(SOUNDS, CLAIMS).filter((r) => r.problems.length).map((r) => [r.id, r.problems]), []);
});

test('plant: a number edited in the page (118 Hz → 119 Hz) is caught as drift', () => {
  const dir = copy({ html: (h) => h.replace('which gives about 118&nbsp;Hz', 'which gives about 119&nbsp;Hz').replace('which gives about 118 Hz', 'which gives about 119 Hz') });
  assert.deepEqual(failures(dir), ['bottle-example']);
});

test('plant: a changed physics constant (speed of sound 343 → 300) is caught on every sentence it feeds', () => {
  const dir = copy({ js: (j) => j.replace('const C = 343;', 'const C = 300;') });
  const f = failures(dir);
  assert.ok(f.includes('bottle-example') && f.includes('bottle-inner-end'), f.join());
});

test('plant: a changed formula (mains hum at the mains frequency, not twice) is caught', () => {
  const dir = copy({ js: (j) => j.replace('return 2 * mainsHz;', 'return mainsHz;') });
  assert.ok(failures(dir).includes('mains-hum'));
});

test('plant: a hedge in the kettle curve changed (peak moved to 80 °C) is caught by the check, not just the text', () => {
  const dir = copy({ js: (j) => j.replace('if (tempC <= 70) return 1;', 'if (tempC <= 70) return 0.9;\n  if (tempC <= 80) return 1;') });
  assert.ok(failures(dir).includes('kettle-demo-curve'));
});

test('plant: French relation with a square instead of a fourth power is caught by the glass check', () => {
  const dir = copy({ js: (j) => j.replace('Math.sqrt(1 + k * fill ** 4)', 'Math.sqrt(1 + k * fill ** 2)') });
  assert.ok(failures(dir).includes('glass-fourth-power'));
});

test('plant: the door demo made faster (180 + 520·v → 180 + 1520·v) is caught as the page understating it', () => {
  const dir = copy({ js: (j) => j.replace('return 180 + 520 * v;', 'return 180 + 1520 * v;') });
  assert.ok(failures(dir).includes('door-slip-rate'));
});

test("plant: the shell's top band raised (3.9 → 6) is caught; so is a missing slider range", () => {
  assert.ok(failures(copy({ js: (j) => j.replace('[1, 2.3, 3.9]', '[1, 2.3, 6]') })).includes('shell-bands'));
  assert.ok(failures(copy({ html: (h) => h.replace(/(<input[^>]*id="shellS"[^>]*?) max="100"/, '$1') })).includes('shell-bands'));
});

test('plant: claims without a check, without a range note, or with a broken value are refused', () => {
  const base = { id: 'x', values: () => ({}), text: () => 'x', check: () => true, checked: 'all' };
  const r = evaluate([
    { ...base, id: 'no-check', check: undefined },
    { ...base, id: 'no-note', checked: '' },
    { ...base, id: 'throws', values: () => { throw new Error('boom'); } },
    { ...base, id: 'false', check: () => 'the arithmetic is wrong' },
    { ...base, id: 'dup' }, { ...base, id: 'dup' },
    { ...base, id: 'fine' },
  ]);
  const p = Object.fromEntries(r.map((x) => [x.id, x.problems.join(' | ')]));
  assert.match(p['no-check'], /no check/);
  assert.match(p['no-note'], /no "checked" note/);
  assert.match(p.throws, /values\(\) threw: boom/);
  assert.match(p.false, /check failed: the arithmetic is wrong/);
  assert.match(r[5].problems.join(), /duplicate id/);
  assert.equal(p.fine, '');
});

test('the command: exit 0 on the corrected copy, 1 on a planted fault, 2 on bad usage; --json lists the failure', () => {
  const ok = copy();
  const bad = copy({ html: (h) => h.replace('100&nbsp;Hz where the mains', '110&nbsp;Hz where the mains').replace('100 Hz where the mains', '110 Hz where the mains') });
  const log = console.log, err = console.error; let out = '';
  console.log = (s) => { out += s + '\n'; }; console.error = () => {};
  try {
    assert.equal(main(['--dir', ok, '--claims', CLAIMS]), 0);
    out = '';
    assert.equal(main(['--dir', bad, '--claims', CLAIMS, '--json']), 1);
    const j = JSON.parse(out);
    assert.deepEqual(j.failures.map((f) => f.id), ['mains-hum']);
    assert.equal(j.sentences.length, j.claims);
    assert.ok(j.sentences.every((x) => typeof x.text === 'string' && x.text.length > 10));
    assert.deepEqual(j.sentences.filter((x) => !x.holds).map((x) => x.id), ['mains-hum']);
    assert.equal(main([]), 2);
  } finally { console.log = log; console.error = err; }
});

test('pageText reads a page the way a reader does (tags, entities, spacing)', () => {
  assert.equal(pageText('<p>A&nbsp;=&nbsp;<i>π</i> ×\n  2 &amp; 3</p><script>x="hidden"</script>'), ' A = π × 2 & 3 ');
  assert.equal(pageText('<tr><td>Tresillo</td><td>3 in 8</td></tr>').trim(), 'Tresillo 3 in 8', 'table cells read apart');
  assert.equal(pageText('20&#160;&#215;&#x20;3&deg;C &ndash; ok'), '20 × 3°C – ok');
  const r = verifyPage('the page says 6.5 kHz', [{ id: 'a', text: 'the page says 6.6 kHz', problems: [] }], [{ id: 'a', find: /the page says [\d.]+ kHz/ }]);
  assert.match(r[0].problems[0], /drifted: it says "the page says 6.5 kHz" where the checked sentence is "the page says 6.6 kHz"/);
});
