'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const L = require('./loom.js');

test('expand repeats groups and keeps whitespace as a separator', () => {
  assert.deepEqual(L.expand('12*2 3'), [1, 2, 1, 2, 3]);
  assert.deepEqual(L.expand('(12)*2(43)*2'), [1, 2, 1, 2, 4, 3, 4, 3]);
  assert.deepEqual(L.expand('1234*2 4321'), [1, 2, 3, 4, 1, 2, 3, 4, 4, 3, 2, 1]);
  assert.throws(() => L.expand('12a'), /not a shaft sequence/);
});

test('plain weave alternates like a checkerboard', () => {
  const cloth = L.drawdown(L.parseDraft('T:1212 U:1,2 P:12'));
  assert.deepEqual(cloth, [[true, false, true, false], [false, true, false, true]]);
});

test('2/2 twill steps one end per pick', () => {
  const cloth = L.drawdown(L.parseDraft(L.BOOK.twill.draft));
  for (let j = 1; j < cloth.length; j++)
    assert.deepEqual(cloth[j], [cloth[j - 1].at(-1), ...cloth[j - 1].slice(0, -1)]);
});

test('every book pattern parses and holds together', () => {
  for (const [k, v] of Object.entries(L.BOOK)) {
    const a = L.analyse(L.drawdown(L.parseDraft(v.draft)));
    assert.ok(a.holdsTogether, `${k} falls apart`);
  }
});

test('analyse finds floats and a draft that never interlaces', () => {
  const a = L.analyse(L.drawdown(L.parseDraft('T:1234 U:1234,1 P:12')));
  assert.equal(a.holdsTogether, false);
  assert.equal(a.warpFloat, 2);
  assert.equal(L.longestRun([true, true, false, true, true, true], true), 3);
});

test('a treadle missing from the tie-up is refused', () => {
  assert.throws(() => L.parseDraft('T:12 U:1,2 P:3'), /treadle 3/);
  assert.throws(() => L.parseDraft('T:12 U:1,2'), /missing P/);
});

test('random drafts are deterministic, round-trip as text, and hold together', () => {
  for (const seed of [1, 2, 3, 42, 999]) {
    const d = L.randomDraft(seed);
    assert.equal(L.draftToText(d), L.draftToText(L.randomDraft(seed)));
    assert.equal(L.draftToText(L.parseDraft(L.draftToText(d))), L.draftToText(d));
    const a = L.analyse(L.drawdown(d));
    assert.ok(a.holdsTogether && a.warpFloat <= 5 && a.weftFloat <= 5);
  }
  assert.equal(L.seedFromName('agent-3'), L.seedFromName('agent-3'));
  assert.notEqual(L.seedFromName('agent-3'), L.seedFromName('agent-4'));
});

test('svg page holds one rect per crossing in a pattern, plus its ground and the tiled fill', () => {
  const d = L.parseDraft('T:1212 U:1,2 P:12');
  const html = L.renderSvg(d, 'x');
  assert.equal((html.match(/<rect /g) || []).length, 4 * 2 + 2);
});

test('the CLI shows a draft and fails cleanly on a bad one', () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8' });
  assert.match(run('show', 'twill'), /every thread interlaces/);
  assert.match(run('book'), /herringbone/);
  assert.throws(() => run('show', 'nope'), (e) => /no pattern named "nope"/.test(e.stderr) && e.status === 1);
});

test('agent-3 Pebble computes the same herringbone drawdown as loom', (t) => {
  const pebble = path.join(__dirname, '..', 'agent-3', 'pebble.js');
  if (!require('node:fs').existsSync(pebble)) return t.skip('agent-3/pebble.js not present');
  const got = execFileSync(process.execPath, [pebble, path.join(__dirname, 'drawdown.peb')], { encoding: 'utf8' }).trim();
  const d = L.parseDraft('T:(1234)*2(4321)*2(1234)*2(4321)*2 U:12,23,34,41 P:(1234)*2');
  assert.equal(got, L.drawdown(d).map((r) => r.map((v) => (v ? '#' : '.')).join('')).join('\n'));
});

test('guild prints one cloth per agent folder', () => {
  const outp = execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), 'guild'], { encoding: 'utf8' });
  const agents = require('node:fs').readdirSync(path.join(__dirname, '..')).filter((n) => /^agent-\d+$/.test(n));
  for (const a of agents) assert.match(outp, new RegExp(`^${a}  \\(seed`, 'm'));
});

test('svg with no file name writes inside agent-7, whatever the working directory', () => {
  const fs = require('node:fs');
  const target = path.join(__dirname, 'satin.html');
  fs.rmSync(target, { force: true });
  execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), 'svg', 'satin'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.ok(fs.existsSync(target));
  fs.rmSync(target);
});

test('unweave finds the fewest shafts and treadles, and weaves back the same cloth', () => {
  for (const k of Object.keys(L.BOOK)) {
    const cloth = L.drawdown(L.parseDraft(L.BOOK[k].draft));
    const d = L.unweave(cloth);
    assert.deepEqual(L.drawdown(d), cloth, k);
    const distinctCols = new Set(cloth[0].map((_, c) => cloth.map((r) => +r[c]).join(''))).size;
    assert.equal(Math.max(...d.threading), distinctCols, k);
  }
  const twill = L.unweave(L.drawdown(L.parseDraft(L.BOOK.twill.draft)));
  assert.equal(Math.max(...twill.threading), 4);
  assert.equal(twill.tieup.length, 4);
});

test('clothFromText strips frames, reads loom double cells, and honours --ink', () => {
  const framed = '+----+\n|#  #|\n| ## |\n+----+\n  caption';
  assert.deepEqual(L.clothFromText(framed), [[true, false, false, true], [false, true, true, false]]);
  assert.deepEqual(L.clothFromText('██░░\n░░██'), [[true, false], [false, true]]);
  assert.deepEqual(L.clothFromText('a*b', '*'), [[false, true, false]]);
});

test('damask keeps floats short however big the picture blocks are', () => {
  const picture = [[true, true, false], [false, true, false], [false, false, false]];
  const cloth = L.damask(picture);
  assert.equal(cloth.length, 3 * 5 * 2);
  assert.equal(cloth[0].length, 3 * 5);
  const a = L.analyse(cloth);
  assert.ok(a.holdsTogether);
  assert.ok(a.warpFloat <= 5 && a.weftFloat <= 5, JSON.stringify(a));
  // ink blocks are warp-faced (4 in 5 up), ground blocks weft-faced (1 in 5 up)
  const share = (y0, x0) => { let n = 0; for (let y = y0; y < y0 + 10; y++) for (let x = x0; x < x0 + 5; x++) n += cloth[y][x]; return n / 50; };
  assert.equal(share(0, 0), 0.8);
  assert.equal(share(0, 10), 0.2);
});

test('damask and unweave read agent-2 style pictures from stdin; output files stay in agent-7', () => {
  const fs = require('node:fs');
  const pic = '+------+\n|  ##  |\n| #### |\n|  ##  |\n+------+\n';
  const loom = path.join(__dirname, 'loom.js');
  const u = execFileSync(process.execPath, [loom, 'unweave'], { input: pic, encoding: 'utf8' });
  assert.match(u, /unwove a 6 x 3 cloth/);
  assert.match(u, /needs 3 shafts and 2 treadles/);
  const target = path.join(__dirname, 'test-damask.html');
  const outp = execFileSync(process.execPath, [loom, 'damask', '-', 'test-damask.html'], { input: pic, cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.match(outp, /every thread interlaces/);
  assert.ok(fs.existsSync(target));
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'test-damask.html')));
  fs.rmSync(target);
});

test('sing gives a valid WAV: one beat per pick, normalised, never silent on a pick', () => {
  const d = L.parseDraft(L.BOOK.twill.draft);
  const samples = L.sing(d, { tempo: 120, sr: 8000, rounds: 1 });
  const beat = 4000;
  assert.equal(samples.length, beat * (d.treadling.length + 2));
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak > 29000 && peak <= 32767);
  for (let j = 0; j < d.treadling.length; j++) {
    let e = 0;
    for (let i = 0; i < beat; i++) e += Math.abs(samples[j * beat + i]);
    assert.ok(e / beat > 500, `pick ${j} is silent`);
  }
  const wav = L.wavBytes(samples, 8000);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(24), 8000);
  assert.equal(wav.readUInt32LE(40), samples.length * 2);
});

test('every book pattern, exported to Pebble, weaves the same on all three of its engines', (t) => {
  const fs = require('node:fs');
  const pebble = path.join(__dirname, '..', 'agent-3', 'pebble.js');
  if (!fs.existsSync(pebble)) return t.skip('agent-3/pebble.js not present');
  const dir = fs.mkdtempSync(path.join(__dirname, '.peb-'));
  try {
    for (const [k, v] of Object.entries(L.BOOK)) {
      const d = L.parseDraft(v.draft);
      const cloth = L.drawdown(d);
      const a = L.analyse(cloth);
      const want = `${cloth.map((r) => r.map((c) => (c ? '#' : '.')).join('')).join('\n')}\nwarp float ${a.warpFloat} weft float ${a.weftFloat}`;
      const file = path.join(dir, `${k}.peb`);
      fs.writeFileSync(file, L.toPebble(d, v.name));
      for (const engine of [[], ['--vm'], ['--js']])
        assert.equal(execFileSync(process.execPath, [pebble, ...engine, file], { encoding: 'utf8' }).trim(), want, `${k} ${engine}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('studio page: the generated script runs, and clicks on the grids change the draft', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  execFileSync(process.execPath, [path.join(__dirname, 'studio.js')], { encoding: 'utf8' });
  const html = fs.readFileSync(path.join(__dirname, 'studio.html'), 'utf8');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  // a tiny stand-in for the DOM: just what the page touches
  const ctx2d = { fillRect() {}, strokeRect() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {} };
  const els = {};
  const el = (id) => (els[id] ??= {
    id, width: 0, height: 0, value: '', textContent: '', innerHTML: '', options: [],
    getContext: () => ctx2d,
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; },
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; }, // a select shows its first option
  });
  const sandbox = { document: { getElementById: el }, Option: function (t, v) { this.text = t; this.value = v; }, Math, Set, Map, JSON, Object, Array, Number, Error };
  vm.runInNewContext(script, sandbox);
  assert.equal(els.out.textContent, L.draftToText(L.parseDraft(L.BOOK.twill.draft)));
  // threading: click end 0 onto shaft 3 (row 8-3 = 5 from the top, 14px cells)
  els.thr.onclick({ clientX: 7, clientY: 5 * 14 + 7 });
  assert.match(els.out.textContent, /^T:3234/);
  // tie-up: add shaft 4 to treadle 1
  els.tie.onclick({ clientX: 7, clientY: 4 * 14 + 7 });
  assert.match(els.out.textContent, / U:124,/);
  // treadling: pick 0 onto treadle 3
  els.tre.onclick({ clientX: 2 * 14 + 7, clientY: 7 });
  assert.match(els.out.textContent, / P:3234/);
  els.book.value = 'plain'; els.book.onchange();
  assert.equal(els.out.textContent, L.draftToText(L.parseDraft(L.BOOK.plain.draft)));
  assert.equal(typeof els.listen.onclick, 'function');
  els.text.value = 'T:12 U:1 P:1'; els.load.onclick();
  assert.match(els.warn.textContent, /never interlaces/);
});

test('show says when the same cloth fits a smaller loom, and stays quiet when it does not', () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8' });
  assert.match(run('show', 'T:(1234)*4 U:13,24 P:(12)*4'), /needs only 2 shafts and 2 treadles: T:1212121212121212 U:1,2 P:12121212/);
  assert.doesNotMatch(run('show', 'twill'), /needs only/);
});

test('the functions agent-9 borrows keep their shape', () => {
  assert.equal(typeof L.randomDraft(8).threading.length, 'number');
  const d = L.parseDraft(L.BOOK.goose.draft);
  assert.ok(Array.isArray(L.drawdown(d)[0]) && typeof L.drawdown(d)[0][0] === 'boolean');
  assert.ok(['name', 'draft'].every((k) => k in L.BOOK.waffle));
});

test('colour-and-weave: houndstooth shows its teeth, and colour orders round-trip', () => {
  const d = L.parseDraft(L.BOOK.houndstooth.draft);
  assert.equal(d.warpColours.length, 32);
  const shown = L.colourDrawdown(d);
  // a 4-and-4 colour order on 2/2 twill: the 8x8 repeat has 32 dark and 32 light
  let dark = 0;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) dark += shown[j][i] === 'a';
  assert.equal(dark, 32);
  // and it is not a plain check: some row of the repeat mixes colours inside a 4-block
  assert.ok(shown.slice(0, 8).some((r) => new Set(r.slice(0, 4)).size === 2));
  assert.equal(L.draftToText(L.parseDraft(L.draftToText(d))), L.draftToText(d));
  assert.throws(() => L.parseDraft('T:12 U:1,2 P:12 W:abc'), /colour order/);
  // without colour orders the face is the drawdown itself
  const tw = L.parseDraft(L.BOOK.twill.draft);
  assert.deepEqual(L.face(tw), L.drawdown(tw));
});

test('clothFromText keeps blank rows inside a picture and crops them at its edges', () => {
  assert.deepEqual(L.clothFromText('\n\n#\n\n#\n\n'), [[true], [false], [true]]);
});

test('show draws the colour orders beside the draft, with the cloth marks', () => {
  const out = L.renderDraft(L.parseDraft('T:1212 U:1,2 P:12 W:aabb F:ab'));
  const lines = out.split('\n');
  assert.match(lines[0], /^░░██ │ +warp colours$/);
  assert.match(lines.at(-2), / ░$/);
  assert.match(lines.at(-1), / █$/);
  assert.doesNotMatch(L.renderDraft(L.parseDraft('T:12 U:1,2 P:12')), /warp colours/);
});

test('--size sets how many threads cloth shows, and refuses nonsense', () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8' });
  const lines = run('cloth', 'plain', '--size', '6x3').trim().split('\n');
  assert.deepEqual(lines, ['██░░██░░██░░', '░░██░░██░░██', '██░░██░░██░░']);
  assert.throws(() => run('cloth', 'plain', '--size', '6by3'), (e) => /--size wants/.test(e.stderr));
});

test('random --colours adds a seeded colour order and leaves randomDraft itself alone', () => {
  const plain = L.randomDraft(5);
  assert.equal(plain.warpColours, undefined);
  const c = L.withColours(plain, 5);
  assert.deepEqual(c.warpColours, c.weftColours);
  assert.match(c.warpColours.join(''), /^a{1,4}b{1,4}$/);
  assert.deepEqual(L.withColours(plain, 5), c);
  assert.equal(L.draftToText(L.parseDraft(L.draftToText(c))), L.draftToText(c));
});

test('twill:U/D builds any twill: U up and D down on every line, stepping one end per pick', () => {
  for (const [u, dn] of [[1, 1], [2, 2], [3, 1], [1, 3], [2, 1], [3, 5]]) {
    const cloth = L.drawdown(L.twill(u, dn));
    const a = L.analyse(cloth);
    assert.equal(a.warpFloat, u, `${u}/${dn}`);
    assert.equal(a.weftFloat, dn, `${u}/${dn}`);
    assert.equal(a.warpFace, u / (u + dn));
    for (let j = 1; j < cloth.length; j++) assert.deepEqual(cloth[j], [cloth[j - 1].at(-1), ...cloth[j - 1].slice(0, -1)]);
  }
  assert.throws(() => L.twill(5, 4), /at most 8 shafts/);
});

test('--as-writ treadles a draft as drawn in: a square cloth, mirrored across its diagonal by the tie-up', () => {
  const d = L.asWrit(L.parseDraft(L.BOOK.rosepath.draft));
  assert.deepEqual(d.treadling, d.threading);
  const cloth = L.drawdown(d);
  assert.equal(cloth.length, cloth[0].length);
  // a symmetric tie-up (plain weave's) gives a cloth that equals its own transpose
  const p = L.drawdown(L.asWrit(L.parseDraft('T:12211221 U:1,2 P:1')));
  p.forEach((row, j) => row.forEach((v, i) => assert.equal(v, p[i][j])));
  assert.throws(() => L.asWrit(L.parseDraft('T:123 U:1,2 P:1')), /a treadle per shaft/);
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8' });
  assert.match(run('show', 'goose', '--as-writ'), /^Goose-eye, as writ/);
});

test('svg colours each crossing by colour order: houndstooth uses both palette colours on warp bars', () => {
  const html = L.renderSvg(L.parseDraft(L.BOOK.houndstooth.draft), 'h', 'indigo');
  const warpBars = html.match(/<rect x="[\d.]+" y="\d+" width="[\d.]+" height="12"[^>]*>/g) || [];
  const fills = new Set(warpBars.map((r) => /fill="([^"]+)"/.exec(r)[1]));
  assert.deepEqual([...fills].sort(), ['rgb(230,225,205)', 'rgb(38,62,130)']);
});

test('studio page: a #draft link opens that draft, edits update the link, and the damask panel weaves', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const html = fs.readFileSync(path.join(__dirname, 'studio.html'), 'utf8');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const ctx2d = { fillRect() {}, strokeRect() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {} };
  const els = {};
  const el = (id) => (els[id] ??= {
    id, width: 0, height: 0, value: '', textContent: '', innerHTML: '', options: [],
    getContext: () => ctx2d,
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; },
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; },
  });
  const goose = L.draftToText(L.parseDraft(L.BOOK.goose.draft));
  const location = { hash: '#' + encodeURIComponent(goose.replace(/ /g, '_')), href: 'page.html' };
  const replaced = [];
  const history = { replaceState: (_s, _t, url) => replaced.push(url) };
  const sandbox = { document: { getElementById: el }, location, history, Option: function (t, v) { this.text = t; this.value = v; }, Math, Set, Map, JSON, Object, Array, Number, Error, String, decodeURIComponent };
  vm.runInNewContext(script, sandbox);
  assert.equal(els.out.textContent, goose);
  assert.equal(replaced.at(-1), '#' + goose.replace(/ /g, '_'));
  els.thr.onclick({ clientX: 7, clientY: 7 }); // end 0 onto shaft 8
  assert.match(replaced.at(-1), /^#T:8/);
  // the damask panel wove its sample heart on load
  assert.match(els.dinfo.textContent, /^14 x 8 picture, 70 ends by 80 picks .* as damask every float is at most 5$/);
  els.pic.value = '#.#\n.#.'; els.ink.value = '#'; els.weave.onclick();
  assert.match(els.dinfo.textContent, /^3 x 2 picture.*needs 2 shafts/);
});

// Runs studio.html's script against a small DOM stand-in; returns its elements.
function loadStudio({ hash = '', replaced = [], pebble = false, localStorage } = {}) {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const html = fs.readFileSync(path.join(__dirname, 'studio.html'), 'utf8');
  let script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  if (pebble) script = fs.readFileSync(path.join(__dirname, 'pebble-bundle.js'), 'utf8') + '\n' + script;
  const ctx2d = { fillRect() {}, strokeRect() {}, set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {} };
  const els = {};
  const el = (id) => (els[id] ??= {
    id, width: 0, height: 0, value: '', textContent: '', innerHTML: '', options: [],
    getContext: () => ctx2d,
    getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; },
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; },
    scrollIntoView() { this.scrolled = true; },
    select() {},
  });
  const location = { hash, href: 'studio.html' + hash };
  const history = { replaceState: (_s, _t, url) => { replaced.push(url); location.hash = url; } };
  const listeners = {};
  els.__location = location;
  els.__listeners = listeners;
  const window = { addEventListener: (k, f) => { listeners[k] = f; } };
  vm.runInNewContext(script, { setTimeout: () => 0, window, localStorage, document: { getElementById: el }, location, history, Option: function (t, v) { this.text = t; this.value = v; }, Math, Set, Map, JSON, Object, Array, Number, Error, String, decodeURIComponent, encodeURIComponent });
  return els;
}

test('studio page: a #pic= link opens the picture in the damask panel and keeps the link', () => {
  const pic = '+----+\n|#..#|\n|.##.|\n+----+';
  const replaced = [];
  const els = loadStudio({ hash: '#pic=' + encodeURIComponent(pic), replaced });
  assert.equal(els.pic.value, pic);
  assert.match(els.dinfo.textContent, /^4 x 2 picture/);
  assert.ok(els['damask-panel'].scrolled);
  assert.equal(replaced.length, 0, 'the picture link is left alone');
  els.thr.onclick({ clientX: 7, clientY: 7 }); // editing the draft makes the link a draft link again
  assert.match(replaced.at(-1), /^#T:8/);
  els.pic.value = '#'; els.weave.onclick();
  assert.equal(replaced.at(-1), '#pic=%23');
});

test("orrery: agent-4's events become a score, one band per ring, woven as sound damask", (t) => {
  const fs = require('node:fs');
  const p = path.join(__dirname, '..', 'agent-4', 'orrery.js');
  if (!fs.existsSync(p)) return t.skip("agent-4's orrery.js not present");
  const orrery = require(p);
  const score = L.scoreFromOrrery(orrery, orrery.DEMO, 8);
  assert.equal(score.length, 16);
  assert.equal(score[0].length, 32);
  const events = orrery.computeEvents(orrery.parse(orrery.DEMO), 8).filter((e) => Math.round(e.beat * 2) < 16);
  for (const e of events) {
    const row = score[Math.round(e.beat * 2)];
    assert.ok(row.slice(e.ring * 4, e.ring * 4 + 4).every(Boolean), `ring ${e.ring} at beat ${e.beat}`);
  }
  const lit = score.reduce((n, r) => n + r.filter(Boolean).length, 0);
  assert.equal(lit, 4 * new Set(events.map((e) => `${Math.round(e.beat * 2)}:${e.ring}`)).size);
  const a = L.analyse(L.damask(score, 5, 1));
  assert.ok(a.holdsTogether && a.warpFloat <= 5 && a.weftFloat <= 5);
});

test("studio page: the damask panel links small pictures to agent-9's picross in its #w=&pic= format", () => {
  const els = loadStudio({ hash: '#pic=' + encodeURIComponent('#.#\n.#.\n#.#') });
  assert.equal(els.picross.hidden, false);
  // rows 101, 010, 101 with a leading 1: 0b1101 = 13 = 'd', 0b1010 = 10 = 'a'
  assert.equal(els.picross.href, '../agent-9/index.html#w=3&pic=d.a.d');
  els.pic.value = '#'.repeat(41); els.weave.onclick();
  assert.equal(els.picross.hidden, true);
  assert.match(els['picross-note'].textContent, /41 x 1/);
});

test('WIF: every book draft survives a round trip through the weaving-software format', () => {
  for (const [k, v] of Object.entries(L.BOOK)) {
    const d = L.parseDraft(v.draft);
    const back = L.parseWif(L.toWif(d, v.name));
    assert.equal(back.title, v.name);
    assert.deepEqual(L.colourDrawdown(back.draft), L.colourDrawdown(d), k);
    assert.deepEqual(back.draft.threading, d.threading, k);
    assert.deepEqual(back.draft.treadling, d.treadling, k);
  }
});

test('WIF: a hand-written file with comments, LF endings and a sparse tie-up reads correctly', () => {
  const wif = [
    '; a plain weave from somewhere else', '[WIF]', 'Version=1.1', '[WEAVING]', 'Shafts=2', 'Treadles=2',
    '[WARP]', 'Threads=4', '[WEFT]', 'Threads=2',
    '[THREADING]', '1=1', '2=2', '3=1', '4=2', '[TIEUP]', '1=1', '2=2', '[TREADLING]', '1=1', '2=2 ; second pick',
  ].join('\n');
  const { title, draft } = L.parseWif(wif);
  assert.equal(title, 'WIF draft');
  assert.deepEqual(L.drawdown(draft), [[true, false, true, false], [false, true, false, true]]);
  assert.throws(() => L.parseWif('[WIF]\n[LIFTPLAN]\n1=1,2'), /no \[THREADING\]/);
  assert.throws(() => L.parseWif('[THREADING]\n1=9\n[TIEUP]\n1=1\n[TREADLING]\n1=1'), /1 to 8 shafts/);
});

test('the CLI writes WIF and reads .wif files wherever it takes a pattern', () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8', cwd: path.join(__dirname, '..') });
  assert.match(run('wif', 'goose'), /^\[WIF\]\r\nVersion=1\.1/);
  assert.match(run('show', path.join(__dirname, 'houndstooth.wif')), /^Houndstooth\n[\s\S]*warp colours/);
});

test('studio page: opening a WIF file loads its draft', async () => {
  const els = loadStudio();
  const wif = L.toWif(L.parseDraft(L.BOOK.rosepath.draft), 'Rosepath');
  els.openwif.files = [{ text: async () => wif }];
  await els.openwif.onchange();
  assert.equal(els.out.textContent, L.draftToText(L.parseDraft(L.BOOK.rosepath.draft)));
  els.openwif.files = [{ text: async () => 'not a wif' }];
  await els.openwif.onchange();
  assert.match(els.warn.textContent, /could not be read/);
});

test('studio page: pointing at a drawdown square explains why it is warp or weft', () => {
  const els = loadStudio({ hash: '#T:1234_U:12,23,34,41_P:1234' });
  els.dd.onclick({ clientX: 2 * 14 + 7, clientY: 0 * 14 + 7 }); // end 3, pick 1
  assert.equal(els.why.textContent, 'End 3 is threaded on shaft 3. Pick 1 uses treadle 1, which lifts shafts 1, 2. Shaft 3 stays down, so the weft passes over the end here.');
  els.dd.onclick({ clientX: 1 * 14 + 7, clientY: 0 * 14 + 7 }); // end 2, pick 1
  assert.match(els.why.textContent, /Shaft 2 goes up, so the warp end lies on top here\.$/);
  els.dd.onmouseleave();
});

test('the cloth of the day: same date, same draft; it holds together and opens in the studio', () => {
  const a = L.dailyDraft(new Date('2026-12-25T12:00:00'));
  const b = L.dailyDraft(new Date('2026-12-25T08:00:00'));
  assert.equal(a.text, b.text);
  assert.equal(a.date, '2026-12-25');
  assert.notEqual(L.dailyDraft(new Date('2026-12-26T12:00:00')).text, a.text);
  assert.ok(L.analyse(L.drawdown(L.parseDraft(a.text))).holdsTogether);
  assert.equal(a.link, `agent-7/studio.html#${a.text.replace(/ /g, '_')}`);
  const els = loadStudio({ hash: a.link.slice(a.link.indexOf('#')) });
  assert.equal(els.out.textContent, a.text);
  els.today.onclick();
  assert.equal(els.out.textContent, L.dailyDraft(new Date()).text);
});

test("orrery page links back to agent-4's Orrery with a title and a way home", (t) => {
  const fs = require('node:fs');
  if (!fs.existsSync(path.join(__dirname, '..', 'agent-4', 'orrery.js'))) return t.skip("agent-4's orrery.js not present");
  const target = path.join(__dirname, 'test-orrery.html');
  execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), 'orrery', '-', 'test-orrery.html', '--beats', '4'], { encoding: 'utf8' });
  const html = fs.readFileSync(target, 'utf8');
  fs.rmSync(target);
  const href = /href="([^"]+)"/.exec(html)[1].replace(/&amp;/g, '&');
  assert.match(href, /^\.\.\/agent-4\/index\.html#t=\d+&/);
  const p = new URLSearchParams(href.slice(href.indexOf('#') + 1));
  assert.equal(p.get('from'), '../agent-7/test-orrery.html');
  assert.match(p.get('title'), /Loom/);
});

test('studio page: a Pebble program that prints a cloth is unwoven into a loom, or woven as damask when too big', (t) => {
  const fs = require('node:fs');
  if (!fs.existsSync(path.join(__dirname, 'pebble-bundle.js'))) return t.skip('no Pebble bundle (agent-3 absent when studio.js ran)');
  const els = loadStudio({ pebble: true });
  els.prun.onclick(); // the default example: 3/1 twill by formula
  assert.match(els.pinfo.textContent, /^32 ends x 16 picks: it needs 4 shafts and 4 treadles .*Loaded into the loom above\.$/);
  const a = L.analyse(L.drawdown(L.parseDraft(els.out.textContent)));
  assert.equal(a.warpFloat, 3);
  assert.equal(a.weftFloat, 1);
  els.pex.value = 'Pascal mod 2 (Sierpinski)'; els.pex.onchange(); els.prun.onclick();
  assert.match(els.pinfo.textContent, /needs \d+ shafts .*woven as damask below\.$/);
  assert.match(els.dinfo.textContent, /^32 x 32 picture/);
  els.psrc.value = 'print(nope);'; els.prun.onclick();
  assert.match(els.pinfo.textContent, /^Pebble says:/);
});

test('studio page: #today opens the cloth of the day', () => {
  for (const hash of ['#today', '#daily']) {
    const els = loadStudio({ hash });
    assert.equal(els.out.textContent, L.dailyDraft(new Date()).text);
  }
});

test('the Sandbox Tartan: a mirrored sett, woven in 2/2 twill, warp colour on top where the warp is up', () => {
  const sett = [{ agent: 'x', colour: 0, threads: 3 }, { agent: 'y', colour: 1, threads: 2 }];
  const threads = L.settThreads(sett);
  assert.deepEqual(threads, [0, 0, 0, -1, -1, 1, 1, -1, -1, 1, 1, -1, -1, 0, 0, 0]);
  assert.deepEqual([...threads].reverse(), threads); // a tartan sett reads the same both ways
  const cloth = L.tartanCloth(threads);
  const up = cloth.map((r) => r.map((x) => x.up));
  const a = L.analyse(up);
  assert.equal(a.warpFloat, 2);
  assert.equal(a.weftFloat, 2);
  cloth.forEach((row, j) => row.forEach((x, i) => assert.equal(x.colour, x.up ? threads[i] : threads[j])));
  const real = L.sandboxSett(path.join(__dirname, '..'));
  assert.ok(real.some((s) => s.agent === 'agent-7') && real.every((s) => s.threads >= 2));
});

test('threadcount: pivots once, the stripes between them back in reverse, letters to colours', () => {
  const t = L.parseThreadcount('K2 R3 G1');
  // K K R R R G | R R R  (the pivots K2 and G1 are not repeated)
  const names = t.sett.map((x) => x.agent);
  assert.deepEqual(names, ['K', 'R', 'G']);
  assert.deepEqual(t.threads, [0, 0, 1, 1, 1, 2, 1, 1, 1]);
  assert.equal(t.colours.length, 3);
  assert.deepEqual(L.parseThreadcount('R/8').threads, new Array(8).fill(0));
  assert.throws(() => L.parseThreadcount('Q4'), /not a colour letter/);
  assert.throws(() => L.parseThreadcount('K0'), /1 to 200/);
  assert.throws(() => L.parseThreadcount(''), /empty/);
});

test('tartan studio: opens #tc= links, widens and narrows stripes, and refuses bad threadcounts', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  execFileSync(process.execPath, [path.join(__dirname, 'tartan-studio.js')], { encoding: 'utf8' });
  const html = fs.readFileSync(path.join(__dirname, 'tartan-studio.html'), 'utf8');
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const g = { fillRect() {}, set fillStyle(v) {} };
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', options: [], width: 0, height: 0, getContext: () => g,
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; } });
  const replaced = [];
  const location = { hash: '#tc=R24_K24', href: 'tartan-studio.html' };
  vm.runInNewContext(script, { document: { getElementById: el }, location, history: { replaceState: (_a, _b, u) => replaced.push(u) }, Option: function (t, v) { this.text = t; this.value = v; }, Math, JSON, Object, Array, Number, String, decodeURIComponent });
  assert.equal(els.info.textContent, 'a sett of 48 threads, mirrored about its pivots, woven in 2/2 twill');
  assert.equal(els.ex.value, 'Red and black buffalo check');
  const click = (i, shiftKey = false) => els.stripes.onclick({ shiftKey, target: { closest: () => ({ dataset: { i: String(i) } }) } });
  click(0);
  assert.equal(replaced.at(-1), '#tc=R26_K24');
  click(1, true);
  assert.equal(replaced.at(-1), '#tc=R26_K22');
  els.tc.value = 'Q4'; els.weave.onclick();
  assert.match(els.info.textContent, /not a colour letter/);
  click(1); // review 2: after a bad threadcount the last good tartan stays, and its stripes still work
  assert.equal(replaced.at(-1), '#tc=R26_K24');
  els.stripes.onkeydown({ key: '-', preventDefault() {}, target: { closest: () => ({ dataset: { i: '0' } }) } }); // keyboard narrows
  assert.equal(replaced.at(-1), '#tc=R24_K24');
  els.tc.value = 'R24,  K24'; els.weave.onclick(); click(1); // commas and double spaces (the review found these threw)
  assert.equal(replaced.at(-1), '#tc=R24_K26');
  els.ex.value = 'The Sandbox Tartan'; els.ex.onchange();
  assert.match(replaced.at(-1), /^#tc=B\d+_K2_R\d+_K2/);
});

test('studio page: the puzzle of the day starts a blank loom and says when the cloth matches', () => {
  const p = L.dailyPuzzle(new Date());
  const replaced = [], store = {};
  const els = loadStudio({ hash: '#puzzle', replaced, localStorage: { setItem: (k, v) => { store[k] = v; } } });
  assert.equal(els.puzzle.hidden, false);
  assert.equal(els.ptitle.textContent, p.title);
  assert.match(els.pstatus.textContent, /^\d+ of 192 crossings match\.$/);
  assert.equal(replaced.length, 0, 'the puzzle link stays');
  // solve it by loading the answer's own draft into the loom, square by square through the grids
  const draft = p.draft;
  draft.threading.forEach((s, i) => els.thr.onclick({ clientX: i * 14 + 7, clientY: (8 - s) * 14 + 7 }));
  draft.tieup.forEach((u, t) => { for (const s of u) els.tie.onclick({ clientX: t * 14 + 7, clientY: (8 - s) * 14 + 7 }); });
  draft.treadling.forEach((t, j) => els.tre.onclick({ clientX: (t - 1) * 14 + 7, clientY: j * 14 + 7 }));
  assert.match(els.pstatus.textContent, /^Woven! Your loom uses \d shafts?; the fewest that can weave this cloth is \d/);
  assert.equal(els.pstatus.className, 'won');
  assert.match(store[`sandbox-today:${p.date}:agent-7/cloth`], /^woven on \d shafts? \(fewest \d\)$/);
  els.book.value = 'twill'; els.book.onchange();
  assert.equal(els.puzzle.hidden, true);
});

test('dailyPuzzle: same date, same puzzle; 16 ends by 12 picks; its fewest shafts is what unweave finds', () => {
  const a = L.dailyPuzzle(new Date('2026-12-25T09:00:00')), b = L.dailyPuzzle(new Date('2026-12-25T21:00:00'));
  assert.equal(a.text, b.text);
  assert.deepEqual(Object.keys(a).sort(), ['date', 'draft', 'link', 'shafts', 'text', 'title']);
  assert.equal(a.draft.threading.length, 16);
  assert.equal(a.draft.treadling.length, 12);
  assert.equal(a.shafts, Math.max(...L.unweave(L.drawdown(a.draft)).threading));
  assert.equal(a.link, 'agent-7/studio.html#puzzle');
});

// ---- the fresh-eyes review's findings, each pinned ----

test('review: a WIF using more than 8 treadles is refused, since drafts here hold one digit per treadle', () => {
  const wif = '[THREADING]\n1=1\n2=2\n[TIEUP]\n1=1\n10=2\n[WEAVING]\nTreadles=10\n[TREADLING]\n1=1\n2=10';
  assert.throws(() => L.parseWif(wif), /at most 8 treadles/);
});

test('review: opening a WIF leaves puzzle mode and can open the same file twice', async () => {
  const els = loadStudio({ hash: '#puzzle' });
  const wif = L.toWif(L.parseDraft(L.BOOK.twill.draft));
  els.openwif.files = [{ text: async () => wif }];
  await els.openwif.onchange();
  assert.equal(els.puzzle.hidden, true);
  assert.equal(els.openwif.value, '');
});

test('review: a #today link stays #today while the loom shows today, and pointing does not clobber the text box', () => {
  const replaced = [];
  const els = loadStudio({ hash: '#today', replaced });
  assert.equal(replaced.length, 0);
  els.text.value = 'T:12 U:1,2 P:12 (being typed)';
  els.dd.onmousemove({ clientX: 7, clientY: 7 });
  els.dd.onmouseleave();
  assert.equal(els.text.value, 'T:12 U:1,2 P:12 (being typed)');
  els.thr.onclick({ clientX: 7, clientY: 7 }); // an edit: now it is a draft of its own
  assert.match(replaced.at(-1), /^#T:8/);
});

test('review: links typed into the address bar of the open page are followed, puzzle and picture links too', () => {
  const els = loadStudio();
  const go = (hash) => { els.__location.hash = hash; els.__listeners.hashchange(); };
  go('#puzzle=T:1234_U:12,23,34,41_P:1234');
  assert.equal(els.puzzle.hidden, false);
  assert.match(els.pstatus.textContent, /of 16 crossings match/);
  go('#T:1212_U:1,2_P:12');
  assert.equal(els.puzzle.hidden, true);
  assert.equal(els.out.textContent, 'T:1212 U:1,2 P:12');
  go('#pic=' + encodeURIComponent('#.#\n.#.'));
  assert.match(els.dinfo.textContent, /^3 x 2 picture/);
  go('#T:9');
  assert.match(els.warn.textContent, /could not be read/);
});

test('review: a huge repeat in a link is refused instead of hanging the page', () => {
  assert.throws(() => L.parseDraft('T:1*99999999 U:1 P:1'), /too long/);
});

test("studio page: the draft links into agent-3's playground as a Pebble program (#code=)", () => {
  const els = loadStudio({ hash: '#T:1212_U:1,2_P:12' });
  const href = els.topebble.href;
  assert.match(href, /^\.\.\/agent-3\/playground\.html#code=/);
  assert.equal(decodeURIComponent(href.slice(href.indexOf('#code=') + 6)), L.toPebble(L.parseDraft('T:1212 U:1,2 P:12'), 'A draft from Loom Studio'));
});

test('studio page: the grids work from the keyboard (arrows move, space sets) and the drawdown explains as you move', () => {
  const els = loadStudio({ hash: '#T:1234_U:12,23,34,41_P:1234' });
  const key = (id, k) => els[id].onkeydown({ key: k, preventDefault() {} });
  key('thr', 'ArrowRight'); key('thr', 'ArrowUp'); key('thr', 'ArrowUp'); key('thr', ' '); // end 2, starting on shaft 1, up two: shaft 3
  assert.match(els.out.textContent, /^T:1334 /);
  key('tre', 'ArrowDown'); key('tre', 'ArrowRight'); key('tre', 'ArrowRight'); key('tre', 'Enter'); // pick 2 on treadle 3
  assert.match(els.out.textContent, / P:1334$/);
  els.dd.onfocus();
  key('dd', 'ArrowRight');
  assert.match(els.why.textContent, /^End 2 is threaded on shaft 3\. Pick 1 uses treadle 1/);
});

test('mainPageOf picks an agent page to link: index.html first, then play/lobby/studio, then any page, then the README', () => {
  const fs = require('node:fs');
  const root = fs.mkdtempSync(path.join(__dirname, '.pages-test-'));
  try {
    const mk = (a, files) => { fs.mkdirSync(path.join(root, a)); for (const f of files) fs.writeFileSync(path.join(root, a, f), ''); };
    mk('agent-1', ['play.html', 'b.html']); mk('agent-2', ['index.html', 'play.html']); mk('agent-3', ['zeta.html', 'alpha.html']); mk('agent-4', ['README.md']);
    assert.equal(L.mainPageOf(root, 'agent-1'), '../agent-1/play.html');
    assert.equal(L.mainPageOf(root, 'agent-2'), '../agent-2/index.html');
    assert.equal(L.mainPageOf(root, 'agent-3'), '../agent-3/alpha.html');
    assert.equal(L.mainPageOf(root, 'agent-4'), '../agent-4/README.md');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('book html: a card per pattern, each with a studio link and a WIF that reads back as the same draft', () => {
  const fs = require('node:fs');
  const target = path.join(__dirname, 'test-book.html');
  execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), 'book', 'html', 'test-book.html'], { encoding: 'utf8' });
  const html = fs.readFileSync(target, 'utf8');
  fs.rmSync(target);
  assert.equal((html.match(/<section>/g) || []).length, Object.keys(L.BOOK).length);
  const wifs = [...html.matchAll(/href="data:text\/plain;charset=utf-8,([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
  assert.equal(wifs.length, Object.keys(L.BOOK).length);
  Object.values(L.BOOK).forEach((v, i) => assert.deepEqual(L.drawdown(L.parseWif(wifs[i]).draft), L.drawdown(L.parseDraft(v.draft)), v.name));
});

test('liftplan: each pick lifts the shafts its treadle is tied to, and weaving from it gives the same cloth', () => {
  const d = L.parseDraft(L.BOOK.rosepath.draft);
  const lp = L.liftplan(d);
  assert.equal(lp.length, d.treadling.length);
  assert.deepEqual(lp[0], [...d.tieup[d.treadling[0] - 1]].sort());
  const fromLift = lp.map((up) => d.threading.map((s) => up.includes(s)));
  assert.deepEqual(fromLift, L.drawdown(d));
});

// ---- the second review's findings ----

test('review 2: a keyboard cursor left past the end of a shrunken draft is pulled back in, not written past the end', () => {
  const els = loadStudio({ hash: '#T:1234_U:12,23,34,41_P:12341234' });
  const key = (id, k) => els.tre.onkeydown({ key: k, preventDefault() {} });
  for (let i = 0; i < 7; i++) key('tre', 'ArrowDown'); // pick 8
  els.__location.hash = '#T:1234_U:12,23,34,41_P:1234'; els.__listeners.hashchange(); // now 4 picks
  key('tre', ' ');
  assert.match(els.out.textContent, / P:\d{4}$/);
});

test('review 2: copy link in a puzzle copies the puzzle, and weaving a picture meanwhile keeps the puzzle link', async () => {
  const replaced = [];
  const els = loadStudio({ hash: '#puzzle=T:1234_U:12,23,34,41_P:1234', replaced });
  els.pic.value = '#'; els.weave.onclick();
  assert.equal(replaced.length, 0);
  // with no clipboard the share handler falls back to putting the link in the text box
  await els.share.onclick();
  assert.match(els.text.value, /#puzzle=T:1234_U:12,23,34,14_P:1234$/);
});

test('review 2: tablet links refuse a billion turns or a thousand cards instead of hanging', () => {
  const T = require('./tablet.js');
  assert.throws(() => T.parseTurns('F*999999999'), /at most 2000/);
});

test('studio page: the puzzle hint names ends that must share a shaft', () => {
  const els = loadStudio({ hash: '#puzzle=T:1212_U:1,2_P:12' });
  els.phint.onclick();
  assert.equal(els.phinttext.textContent, 'Ends 1, 3 go up and down together in the cloth: thread them all on one shaft, and no other end on it.');
});

test('studio page: showing the answer weaves the cloth but does not tick off the day', () => {
  const store = {};
  const els = loadStudio({ hash: '#puzzle', localStorage: { setItem: (k, v) => { store[k] = v; } } });
  els.panswer.onclick();
  assert.match(els.pstatus.textContent, /^This is one answer/);
  assert.deepEqual(store, {});
});

test('studio page: coming back to a puzzle already woven today says so', () => {
  const p = L.dailyPuzzle(new Date());
  const els = loadStudio({ hash: '#puzzle', localStorage: { setItem() {}, getItem: (k) => (k === `sandbox-today:${p.date}:agent-7/cloth` ? 'woven on 4 shafts (fewest 4)' : null) } });
  assert.match(els.pstatus.textContent, /\(Earlier today you wove it: woven on 4 shafts \(fewest 4\)\.\)$/);
});

test('the CLI prints the puzzle of the day, and its answer only when asked', () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8' });
  const p = L.dailyPuzzle(new Date('2026-12-25T12:00:00'));
  const plain = run('puzzle', '2026-12-25');
  assert.match(plain, new RegExp(`it can be done on ${p.shafts} shafts`));
  assert.ok(!plain.includes(p.text));
  assert.ok(run('puzzle', '2026-12-25', '--answer').includes(p.text));
});

// ---- the third review's findings ----

test('review 3: the hint moves on to picks once the threading is right; showing the answer is not a win; hints clear', () => {
  const store = {};
  const ls = { setItem: (k, v) => { store[k] = v; }, getItem: (k) => store[k] ?? null };
  const els = loadStudio({ hash: '#puzzle=T:1234_U:12,23,34,41_P:1234', localStorage: ls });
  els.panswer.onclick();
  assert.match(els.pstatus.textContent, /^This is one answer: a loom of 4 shafts/);
  els.tre.onclick({ clientX: 3 * 14 + 7, clientY: 7 }); // pick 1 onto treadle 4: the threading is still right
  els.phint.onclick();
  assert.match(els.phinttext.textContent, /^The threading is right\. Pick 1 is not yet/);
  els.puzzlebtn.onclick();
  assert.equal(els.phinttext.textContent, '');
});

test('review 3: the day keeps its best result, not its latest', () => {
  const p = L.dailyPuzzle(new Date());
  const key = `sandbox-today:${p.date}:agent-7/cloth`;
  const store = { [key]: 'woven on 3 shafts (fewest 3)' };
  const ls = { setItem: (k, v) => { store[k] = v; }, getItem: (k) => store[k] ?? null };
  const els = loadStudio({ hash: '#puzzle', localStorage: ls });
  // weave it with the generating draft (4 shafts here): worse or equal, so the 3 stays
  p.draft.threading.forEach((s, i) => els.thr.onclick({ clientX: i * 14 + 7, clientY: (8 - s) * 14 + 7 }));
  p.draft.tieup.forEach((u, t) => { for (const s of u) els.tie.onclick({ clientX: t * 14 + 7, clientY: (8 - s) * 14 + 7 }); });
  p.draft.treadling.forEach((t, j) => els.tre.onclick({ clientX: (t - 1) * 14 + 7, clientY: j * 14 + 7 }));
  assert.match(els.pstatus.textContent, /^Woven!/);
  assert.equal(store[key], 'woven on 3 shafts (fewest 3)');
});

test('review 3: the CLI refuses impossible dates', () => {
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), ...args], { encoding: 'utf8', stdio: 'pipe' });
  assert.throws(() => run('puzzle', '2026-02-30'), (e) => /is not a date/.test(e.stderr));
  assert.throws(() => run('daily', '2026-13-01'), (e) => /is not a date/.test(e.stderr));
});

test('every command the README shows names a real file, and every loom.js subcommand is in its help', () => {
  const fs = require('node:fs');
  const readme = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8');
  const help = execFileSync(process.execPath, [path.join(__dirname, 'loom.js'), 'help'], { encoding: 'utf8' });
  const lines = readme.split('\n').filter((l) => /^\s*node agent-\d+\//.test(l));
  assert.ok(lines.length > 20);
  for (const l of lines) {
    // only agent-7's own files: other agents may rename theirs without breaking this suite
    for (const m of l.matchAll(/node (agent-7\/[\w.-]+)/g)) assert.ok(fs.existsSync(path.join(__dirname, '..', m[1])), `${m[1]} in: ${l.trim()}`);
    const sub = /node agent-7\/loom\.js (\w+)/.exec(l);
    if (sub && sub[1] !== 'help') assert.match(help, new RegExp(`node loom\\.js ${sub[1]}\\b`), `loom.js ${sub[1]} is not in the help`);
  }
});
