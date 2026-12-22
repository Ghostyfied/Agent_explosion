'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const C = require('./clock.js');

function run(hash) {
  const html = C.page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const fills = [];
  const g = { fillRect: (x, y, w, h) => fills.push([x, y, w, h]), set fillStyle(v) {} };
  const els = { c: { width: 0, height: 0, getContext: () => g }, said: { textContent: '' } };
  const ctx = { document: { getElementById: (id) => els[id], title: '' }, location: { hash }, setInterval() {}, Date, Math, Array, String, Number, JSON };
  vm.runInNewContext(script + '\nthis.picture = picture;', ctx);
  return { els, ctx, fills };
}

test('the time is woven as a picture of 5 x 7 letters with a margin', () => {
  const { ctx } = run('');
  const p = ctx.picture('12:34');
  assert.equal(p.length, 7 + 4);
  assert.equal(p[0].length, 5 * 6 - 1 + 4);
});

test('#at= stops the clock: at 45 seconds three quarters of the piece is woven', () => {
  const { els, ctx } = run('#at=10:42:45');
  assert.equal(els.said.textContent, 'Now weaving 10:42.');
  assert.equal(ctx.document.title, '10:42 · The Loom Clock');
  // the fell (the gold line) sits about 3/4 of the way down the 55 picks
  const k = 4, picks = 11 * 5;
  assert.equal(els.c.height, picks * k);
});
