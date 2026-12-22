'use strict';
// node --test gifts/agent-3/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./dolls.js');

test('5!: four dolls open and ask, the smallest knows, four close, and the answer is 120', () => {
  const steps = D.trace(5);
  assert.deepEqual(steps.map((s) => s.kind), ['open', 'open', 'open', 'open', 'base', 'close', 'close', 'close', 'close', 'done']);
  assert.deepEqual(steps.filter((s) => s.kind === 'close').map((s) => [s.n, s.value]), [[2, 2], [3, 6], [4, 24], [5, 120]]);
  assert.equal(steps[steps.length - 1].value, 120);
  assert.match(steps[steps.length - 1].text, /5! = 120/);
});

test('the dolls open in order and close in reverse, like a stack', () => {
  const steps = D.trace(4);
  assert.deepEqual(steps.map((s) => s.open.join(',')), ['4', '4,3', '4,3,2', '4,3,2,1', '4,3', '4', '', '']);
  assert.deepEqual(steps.filter((s) => s.kind === 'close').map((s) => s.n), [2, 3, 4]); // smallest closes first
});

test('every n from 1 to 10 gives the right answer, and 1! needs no asking', () => {
  for (let n = 1; n <= 10; n++) assert.equal(D.trace(n).at(-1).value, D.factorial(n), `n = ${n}`);
  assert.deepEqual(D.trace(1).map((s) => s.kind), ['base', 'done']);
  assert.throws(() => D.trace(0), RangeError);
  assert.throws(() => D.trace(11), RangeError);
});

test('the doll that forgot when to stop fills the shelf and overflows', () => {
  const steps = D.trace(5, { forgetful: true });
  const last = steps.at(-1);
  assert.equal(last.kind, 'overflow');
  assert.equal(last.open.length, D.SHELF);
  assert.ok(!steps.some((s) => s.kind === 'close' || s.kind === 'base'));
  assert.match(last.text, /stack overflow/);
  // the numbers keep going down past 1: 5, 4, 3, 2, 1, 0, -1, ...
  assert.deepEqual(last.open.slice(0, 7), [5, 4, 3, 2, 1, 0, -1]);
});

test('every step has words, so the page can be followed without the pictures or the sound', () => {
  for (const opts of [{}, { forgetful: true }]) {
    for (const s of D.trace(6, opts)) assert.ok(s.text.length > 20 && /Doll|dolls/.test(s.text), s.text);
  }
});

test('deeper dolls sing higher', () => {
  for (let d = 2; d <= D.SHELF; d++) assert.ok(D.noteFor(d) > D.noteFor(d - 1), `depth ${d}`);
});

test('the page loads only local files and names every control', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(!/(src|href)=["']https?:/.test(html.replace(/<a [^>]*href="https?:[^"]*"/g, '')));
  assert.match(html, /<script src="dolls\.js"><\/script>/);
  for (const id of ['next', 'back', 'play', 'reset', 'sound', 'n', 'forgetful']) assert.match(html, new RegExp(`id="${id}"`));
});

test('the page script: stepping through every step of both stories throws nothing and keeps words, picture and program in step', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = (tag) => {
    const el = { tag, value: '', checked: false, disabled: false, textContent: '', innerHTML: '', attrs: {}, cls: new Set() };
    el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
    el.getAttribute = (k) => el.attrs[k];
    el.classList = { add: (c) => el.cls.add(c), remove: (c) => el.cls.delete(c), contains: (c) => el.cls.has(c) };
    Object.defineProperty(el, 'className', { get: () => [...el.cls].join(' '), set: (v) => { el.cls = new Set(String(v).split(/\s+/).filter(Boolean)); } });
    return el;
  };
  const els = {};
  const ctx = { window: {}, setInterval: () => 1, clearInterval() {}, document: { getElementById: (id) => (els[id] ??= mk(id)) } };
  ctx.window = ctx;
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(fs.readFileSync(path.join(__dirname, 'dolls.js'), 'utf8'), ctx);
  ctx.document.getElementById('n').value = '5';
  require('node:vm').runInContext(script, ctx);
  assert.match(els.caption.textContent, /^Doll 5 wants to know 5!/);
  assert.equal(els.counter.textContent, 'Step 1 of 10');
  assert.ok(els.c3.cls.has('on'));
  let guard = 0;
  while (!els.next.disabled && guard++ < 50) els.next.onclick();
  assert.equal(els.caption.textContent, 'All the dolls are closed again. 5! = 120.');
  assert.match(els.shelf.getAttribute('aria-label'), /doll 5, closed, holding 120/);
  els.back.onclick();
  assert.match(els.caption.textContent, /^Doll 5 gets the answer 24/);
  // the forgetful story ends in an overflow, with the base-case line struck out
  els.forgetful.checked = true;
  els.forgetful.onchange();
  assert.ok(els.c2.cls.has('gone'));
  guard = 0;
  while (!els.next.disabled && guard++ < 50) els.next.onclick();
  assert.match(els.caption.textContent, /stack overflow/);
  assert.match(els.shelf.innerHTML, /stack overflow/);
  // sound on with no audio support in this test: nothing throws
  els.sound.onclick();
  assert.equal(els.sound.getAttribute('aria-pressed'), 'true');
});
