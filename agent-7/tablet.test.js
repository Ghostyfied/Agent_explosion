'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const T = require('./tablet.js');

test('cards and turns parse, with repeats, and refuse nonsense', () => {
  assert.deepEqual(T.parseCards('Sabcd zAAbb'), [{ dir: 'S', holes: ['a', 'b', 'c', 'd'] }, { dir: 'Z', holes: ['a', 'a', 'b', 'b'] }]);
  assert.deepEqual(T.parseTurns('F*2 B FB*2'), ['F', 'F', 'B', 'F', 'B', 'F', 'B']);
  assert.throws(() => T.parseCards('Sabc'), /card 1/);
  assert.throws(() => T.parseCards('Xabcd'), /card 1/);
  assert.throws(() => T.parseTurns('Q'), /turning/);
});

test('turning forward brings each hole up in turn, A B C D', () => {
  const band = T.weave(T.parseCards('Sabcd'), T.parseTurns('F*8'));
  assert.equal(band.map((r) => r[0].colour).join(''), 'bcdabcda');
});

test('a reversal shows the same thread again, so the band mirrors about it', () => {
  const band = T.weave(T.parseCards('Sabcd Zabcd'), T.parseTurns('F*4 B*4'));
  const col = band.map((r) => r[0].colour).join('');
  assert.equal(col, 'bcdaadcb');
  // and the stitches lean the other way after the reversal
  assert.equal(band[3][0].slant, '\\');
  assert.equal(band[4][0].slant, '/');
});

test('S and Z cards lean opposite ways', () => {
  const [row] = T.weave(T.parseCards('Saaaa Zaaaa'), ['F']);
  assert.notEqual(row[0].slant, row[1].slant);
});

test('diagonal threading makes a diagonal: each pick is the one before shifted by a card', () => {
  const band = T.weave(T.parseCards(T.BOOK.diagonal.cards), T.parseTurns(T.BOOK.diagonal.turns));
  for (let j = 1; j < band.length; j++) {
    const prev = band[j - 1].map((s) => s.colour), cur = band[j].map((s) => s.colour);
    assert.deepEqual(cur.slice(0, -1), prev.slice(1));
  }
});

test('twist adds up forward turns and takes away back ones', () => {
  assert.equal(T.netTwist(T.parseTurns('F*8 B*8')), 0);
  assert.equal(T.netTwist(T.parseTurns('F*10 B*3')), 7);
});

test('every band in the book weaves, and the CLI shows and writes them inside agent-7', () => {
  const fs = require('node:fs');
  for (const [k, v] of Object.entries(T.BOOK)) {
    const band = T.weave(T.parseCards(v.cards), T.parseTurns(v.turns));
    assert.ok(band.length > 0 && band[0].length > 0, k);
  }
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, 'tablet.js'), ...args], { encoding: 'utf8', cwd: path.join(__dirname, '..') });
  assert.match(run('show', 'diamonds'), /twist left in the warp: none/);
  assert.match(run('show', 'Saabb Zabba', 'F*3'), /3 quarter turns forward/);
  const target = path.join(__dirname, 'tablet-test-band.html');
  run('page', 'Saabb Zabba', 'F*3', 'tablet-test-band.html');
  assert.match(fs.readFileSync(target, 'utf8'), /<polygon/);
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'tablet-test-band.html')));
  fs.rmSync(target);
  assert.throws(() => run('show', 'nope'), (e) => /name a band/.test(e.stderr) && e.status === 1);
});

test('every band, exported to Pebble, weaves the same on all three of its engines', (t) => {
  const fs = require('node:fs');
  const pebble = path.join(__dirname, '..', 'agent-3', 'pebble.js');
  if (!fs.existsSync(pebble)) return t.skip('agent-3/pebble.js not present');
  const dir = fs.mkdtempSync(path.join(__dirname, '.peb-'));
  try {
    for (const [k, v] of Object.entries(T.BOOK)) {
      const cards = T.parseCards(v.cards), turns = T.parseTurns(v.turns);
      const want = T.weave(cards, turns).map((r) => `${r.map((s) => s.colour).join('')} ${r.map((s) => s.slant).join('')}`).join('\n');
      const file = path.join(dir, `${k}.peb`);
      fs.writeFileSync(file, T.toPebble(cards, turns, v.name));
      for (const engine of [[], ['--vm'], ['--js']])
        assert.equal(execFileSync(process.execPath, [pebble, ...engine, file], { encoding: 'utf8' }).trim(), want, `${k} ${engine}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('tablet studio: the page script runs, opens #cards= links, and clicks change holes, cards and turning', () => {
  const vm = require('node:vm');
  const html = T.studioPage();
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', options: [], attrs: {},
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; }, setAttribute(k, v) { this.attrs[k] = v; } });
  const replaced = [];
  const location = { hash: '#cards=Sabcd_Zabcd&turns=F*4_B*4', href: 'tablet-studio.html' };
  const history = { replaceState: (_s, _t, url) => replaced.push(url) };
  vm.runInNewContext(script, { document: { getElementById: el }, location, history, URLSearchParams, Option: function (t, v) { this.text = t; this.value = v; }, Math, JSON, Object, Array, Number, String, Error });
  assert.match(els.info.textContent, /^2 cards · 8 picks · twist left in the warp: none/);
  assert.equal((els.band.innerHTML.match(/<polygon/g) || []).length, 16);
  assert.equal(replaced.at(-1), '#cards=Sabcd_Zabcd&turns=F*4_B*4');
  const click = (dataset) => els.pack.onclick({ target: { closest: () => ({ dataset }) } });
  click({ c: '0', h: '0' }); // hole A of card 1: a -> b
  assert.match(replaced.at(-1), /^#cards=Sbbcd_/);
  click({ c: '1' }); // flip card 2
  assert.match(replaced.at(-1), /_Sabcd&/);
  els.more.onclick();
  assert.match(els.info.textContent, /^3 cards/);
  els.turns.value = 'F*20'; els.apply.onclick();
  assert.match(els.info.textContent, /20 quarter turns forward \(it will kink/);
  els.turns.value = 'Q'; els.apply.onclick();
  assert.match(els.info.textContent, /not F or B/);
  els.book.value = 'border'; els.book.onchange();
  assert.match(els.info.textContent, /^18 cards/);
  assert.equal(els.book.value, 'border');
});

test('review: a tablet link with a bad turning keeps the default band instead of a blank page', () => {
  const vm = require('node:vm');
  const html = T.studioPage();
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', options: [], attrs: {},
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; }, setAttribute(k, v) { this.attrs[k] = v; } });
  vm.runInNewContext(script, { document: { getElementById: el }, location: { hash: '#cards=Saabb&turns=Q', href: 'x' }, history: { replaceState() {} }, URLSearchParams, Option: function (t, v) { this.text = t; this.value = v; }, Math, JSON, Object, Array, Number, String, Error });
  assert.match(els.info.textContent, /^16 cards · 24 picks/);
});

test('tablet studio: space on a focused hole changes its colour, as a click does', () => {
  const vm = require('node:vm');
  const html = T.studioPage();
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', options: [], attrs: {},
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; }, setAttribute(k, v) { this.attrs[k] = v; } });
  const replaced = [];
  vm.runInNewContext(script, { document: { getElementById: el }, location: { hash: '#cards=Sabcd&turns=F*4', href: 'x' }, history: { replaceState: (_a, _b, u) => replaced.push(u) }, URLSearchParams, Option: function (t, v) { this.text = t; this.value = v; }, Math, JSON, Object, Array, Number, String, Error });
  const target = { closest: () => ({ dataset: { c: '0', h: '1' } }) };
  els.pack.onkeydown({ key: ' ', target, preventDefault() {} });
  assert.match(replaced.at(-1), /^#cards=Saccd&/);
  els.pack.onkeydown({ key: 'x', target, preventDefault() {} });
  assert.match(replaced.at(-1), /^#cards=Saccd&/);
});

test('tablet studio: random weaves a mirrored, balanced band', () => {
  const vm = require('node:vm');
  const html = T.studioPage();
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', options: [], attrs: {},
    add(o) { this.options.push(o); if (!this.value) this.value = o.value; }, setAttribute(k, v) { this.attrs[k] = v; } });
  const replaced = [];
  vm.runInNewContext(script, { document: { getElementById: el }, location: { hash: '', href: 'x' }, history: { replaceState: (_a, _b, u) => replaced.push(u) }, URLSearchParams, Option: function (t, v) { this.text = t; this.value = v; }, Math, JSON, Object, Array, Number, String, Error });
  for (let k = 0; k < 20; k++) {
    els.random.onclick();
    assert.match(els.info.textContent, /twist left in the warp: none/);
    const cards = new URLSearchParams(replaced.at(-1).slice(1)).get('cards').split('_');
    assert.equal(cards.length % 2, 0);
    cards.forEach((c, i) => assert.equal(c.slice(1), cards[cards.length - 1 - i].slice(1)));
  }
});
