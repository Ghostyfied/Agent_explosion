'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const Tr = require('./treadle.js');
const L = require('./loom.js');

function load() {
  const html = Tr.page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const canvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => (k === 'roundRect' ? undefined : () => {}), set: () => true }), addEventListener() {}, getBoundingClientRect: () => ({ left: 0, width: 320 }) });
  const els = {};
  const el = (id) => (els[id] ??= ['lanes', 'yours', 'target'].includes(id) ? canvas() : { id, value: '0', textContent: '', style: {}, options: [], add(o) { this.options.push(o); } });
  const ctx = { document: { getElementById: el, addEventListener() {} }, performance: { now: () => 0 }, requestAnimationFrame() {}, Math, JSON, Array, Object, String, Number, Option: function (t, v) { this.text = t; this.value = v; } };
  vm.runInNewContext(script + '\nthis.api = { newGame, press, tick, weaveRows, summary, SONGS };', ctx);
  // arrays from the page's own realm, made plain for deepEqual
  const plain = (x) => JSON.parse(JSON.stringify(x));
  return { ...ctx.api, weaveRows: (...a) => plain(ctx.api.weaveRows(...a)) };
}

test('every song is a real book draft on at most 4 treadles', () => {
  for (const s of Tr.SONGS) {
    const d = L.parseDraft(L.BOOK[s.key].draft);
    assert.ok(d.tieup.length <= 4, s.key);
  }
});

test('playing every note on time with the right treadle weaves the draft flawlessly', () => {
  const api = load();
  const song = api.SONGS[4]; // rosepath
  const g = api.newGame(song, 0);
  for (const n of g.notes) { const r = api.press(g, n.t, n.at + 0.03); assert.equal(r.right, true); }
  api.tick(g, 1e9);
  assert.equal(g.done, true);
  assert.deepEqual(api.weaveRows(song, g.woven), api.weaveRows(song, song.treadling));
  assert.match(api.summary(g), /^16 of 16 picks true \(100%\): flawless cloth\./);
  // and the woven rows are the loom's own drawdown of those 24 ends
  const d = L.parseDraft(L.BOOK.rosepath.draft);
  assert.deepEqual(api.weaveRows(song, song.treadling), L.drawdown({ ...d, threading: d.threading.slice(0, 24) }));
});

test('a wrong treadle is woven as a flaw, a missed note leaves an empty pick, presses off the beat do nothing', () => {
  const api = load();
  const song = api.SONGS[1]; // twill: 1 2 3 4 ...
  const g = api.newGame(song, 0);
  assert.equal(api.press(g, 1, g.notes[0].at - 1), null);       // far too early: nothing
  assert.equal(api.press(g, 2, g.notes[0].at).right, false);     // wrong treadle
  api.tick(g, g.notes[1].at + 0.5);                              // note 2 goes by
  assert.deepEqual([g.woven[0], g.woven[1]], [2, 0]);
  assert.equal(g.misses, 2);
  assert.equal(api.weaveRows(song, [0])[0].every((v) => v === false), true);
});

test("agent-4's Orrery demo is a song in its own rhythm, and playing it true weaves it flawlessly", (t) => {
  const song = Tr.orrerySong();
  if (!song) return t.skip("agent-4's orrery.js not present");
  assert.equal(song.times.length, song.treadling.length);
  assert.ok(song.times.every((x, i) => i === 0 || x > song.times[i - 1]), 'strictly later each pick');
  const api = load();
  const s = api.SONGS.find((x) => x.key === 'orrery');
  const g = api.newGame(s, 0);
  for (const n of g.notes) assert.equal(api.press(g, n.t, n.at).right, true);
  api.tick(g, 1e9);
  assert.match(api.summary(g), /\(100%\): flawless cloth/);
});

test('a treadle the song has no tie-up for weaves an empty pick instead of crashing', () => {
  const api = load();
  const song = api.SONGS[0]; // plain weave: two treadles
  const g = api.newGame(song, 0);
  api.press(g, 4, g.notes[0].at);
  assert.equal(api.weaveRows(song, g.woven)[0].every((v) => v === false), true);
});
