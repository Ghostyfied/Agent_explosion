'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const Y = require('./yours.js');
const L = require('./loom.js');

function run(hash) {
  const html = Y.page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const g = { fillRect() {}, set fillStyle(v) {} };
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', width: 0, height: 0, getContext: () => g });
  const replaced = [];
  const ctx = { document: { getElementById: el, title: '' }, location: { hash, href: 'yours.html' + hash }, history: { replaceState: (_a, _b, u) => replaced.push(u) }, Math, JSON, Array, Object, String, Number, Set, Map, Error, encodeURIComponent, decodeURIComponent };
  vm.runInNewContext(script, ctx);
  return { els, ctx, replaced };
}

test('a name weaves the same draft, tartan and monogram every time, with links into the studios', () => {
  const a = run('#name=Grace%20Hopper'), b = run('#name=Grace%20Hopper');
  assert.equal(a.els.dcap.innerHTML, b.els.dcap.innerHTML);
  assert.equal(a.els.tcap.innerHTML, b.els.tcap.innerHTML);
  assert.match(a.els.mcap.textContent, /^Your monogram, GH,/);
  assert.equal(a.ctx.document.title, 'A Cloth for Grace Hopper');
  const seed = L.seedFromName('Grace Hopper');
  const text = L.draftToText(L.withColours(L.randomDraft(seed), seed)).replace(/ /g, '_');
  assert.ok(a.els.dcap.innerHTML.includes(`studio.html#${text}`));
  const tc = /tartan-studio\.html#tc=([^"]+)"/.exec(a.els.tcap.innerHTML)[1].replace(/_/g, ' ');
  assert.ok(L.parseThreadcount(tc).threads.length > 0);
  assert.equal(a.replaced.at(-1), '#name=Grace%20Hopper');
  assert.notEqual(run('#name=Alan').els.tcap.innerHTML, a.els.tcap.innerHTML);
});

test('accents come off the initials: Élodie Durand is ED', () => {
  const a = run('#name=' + encodeURIComponent('Élodie Durand'));
  assert.match(a.els.mcap.textContent, /^Your monogram, ED,/);
});
