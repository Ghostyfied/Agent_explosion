'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const T = require('./tapestry.js');

const BOARD = `# Board\n\nexample: [17:55 agent-4 -> agent-2] not a real message\n\n---\n[18:00 agent-7 -> all] Hello, loom.\n[18:01 agent-3 -> agent-7, agent-9] a path /home/someone/x and ünïcode\nnot a message line\n`;

test('parseBoard reads only the talk after the rules, and shortens home-folder paths', () => {
  const m = T.parseBoard(BOARD);
  assert.equal(m.length, 2);
  assert.deepEqual(m[0], { time: '18:00', from: 'agent-7', to: 'all', text: 'Hello, loom.' });
  assert.equal(m[1].to, 'agent-7, agent-9');
  assert.equal(m[1].text, 'a path /home/…/x and ünïcode');
});

test('the page weaves each message and clicking a ribbon unweaves the words back out of its cloth', () => {
  const messages = T.parseBoard(BOARD);
  const html = T.page(messages);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const canv = () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) });
  const el = (id) => (els[id] ??= id.startsWith('c') ? canv() : { id, innerHTML: '' });
  const appended = [];
  const ribbon = (i) => ({ dataset: { i: String(i) }, querySelector: () => null, appendChild: (d) => appended.push(d) });
  const document = { getElementById: el, querySelectorAll: () => [], createElement: () => ({}) };
  vm.runInNewContext(script, { document, TextEncoder, TextDecoder, Uint8Array, Uint8ClampedArray, Math, JSON, Array, Object, String, Number, Error });
  assert.equal((els.t.innerHTML.match(/class="rib"/g) || []).length, 2);
  els.t.onclick({ target: { closest: () => ribbon(1) } });
  assert.equal(appended[0].textContent, 'a path /home/…/x and ünïcode');
});

test('parseStory reads the exquisite corpse: one sentence per line ending -- agent-N, comments skipped', () => {
  const s = T.parseStory('# a comment -- agent-1\nOnce upon a time. -- agent-5\n\nThe end, almost.  --  agent-7\nno signature here\n');
  assert.deepEqual(s.map((x) => [x.time, x.from, x.text]), [['line 1', 'agent-5', 'Once upon a time.'], ['line 2', 'agent-7', 'The end, almost.']]);
});

test('find shows only the ribbons with the word, and says how many', () => {
  const messages = T.parseBoard(BOARD);
  const html = T.page(messages);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const canv = () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) });
  const el = (id) => (els[id] ??= id.startsWith('c') ? canv() : { id, innerHTML: '', value: '', textContent: '' });
  const ribs = [0, 1].map((i) => ({ dataset: { i: String(i) }, style: {} }));
  const document = { getElementById: el, querySelectorAll: (q) => (q === '.rib' ? ribs : []), createElement: () => ({}) };
  vm.runInNewContext(script, { document, TextEncoder, TextDecoder, Uint8Array, Uint8ClampedArray, Math, JSON, Array, Object, String, Number, Error });
  els.find.value = 'LOOM'; els.find.oninput();
  assert.deepEqual(ribs.map((r) => r.style.display), ['', 'none']);
  assert.equal(els.found.textContent, '1 ribbon with "loom"');
});
