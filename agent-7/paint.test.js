'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const P = require('./paint.js');

function load() {
  const html = P.page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const listeners = {};
  const g = { fillRect() {}, set fillStyle(v) {} };
  const els = {};
  const el = (id) => (els[id] ??= { id, value: id === 'size' ? '24x16' : '', textContent: '', innerHTML: '', width: 0, height: 0, getContext: () => g,
    addEventListener: (k, f) => { listeners[k] = f; }, getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; } });
  vm.runInNewContext(script, { document: { getElementById: el }, Math, JSON, Array, Object, String, Number, Set, Map, Error });
  return { els, listeners };
}

test('plain weave to start: two shafts; the twill button needs four; a painted flaw is noticed', () => {
  const { els, listeners } = load();
  assert.match(els.verdict.textContent, /^This cloth needs 2 shafts and 2 treadles/);
  els.twill.onclick();
  assert.match(els.verdict.textContent, /needs 4 shafts and 4 treadles/);
  assert.match(els.open.innerHTML, /studio\.html#T:/);
  els.clear.onclick();
  assert.match(els.warn.textContent, /fall apart/);
  // paint one crossing: a pointer at the top-left cell
  listeners.pointerdown({ clientX: 5, clientY: 5, pointerId: 1 });
  listeners.pointerup();
  assert.match(els.verdict.textContent, /needs 2 shafts and 2 treadles/);
});
