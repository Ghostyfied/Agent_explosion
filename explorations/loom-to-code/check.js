#!/usr/bin/env node
// Checks the page's examples without a browser: runs index.html's script against a small
// stand-in for the page and tests what each example computes.
//   node loom-to-code/check.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));

const g = new Proxy({}, { get: () => () => {}, set: () => true });
const els = {};
const el = (id) => (els[id] ??= { id, width: 0, height: 0, value: id === 'codaIn' ? 'flowers and leaves' : id === 'bn' ? '20' : id === 'ln' ? '4' : id === 'ropeword' ? 'APOLLO11' : id === 'bkn' ? '5' : '', innerHTML: '', textContent: '',
  getContext: () => g, setAttribute() {}, addEventListener(k, f) { this['on_' + k] = f; }, getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; } });
const ctx = { document: { getElementById: el, documentElement: {} }, getComputedStyle: () => ({ getPropertyValue: () => '' }), Math, BigInt, String, Array, Number, Object, JSON };
vm.runInNewContext(script + '\nthis.api = { bernoulli, show, ropeBits, makeTown, FIELDS, STRIP, DECK, ROPE };', ctx);
const api = ctx.api;
let n = 0;
const ok = (name, f) => { f(); n++; console.log('ok  ' + name); };

ok('Bernoulli numbers are exact and right (B8 = -1/30 is the one Note G aimed at)', () => {
  const B = api.bernoulli(20).map(api.show);
  assert.deepEqual([B[0], B[1], B[2], B[4], B[6], B[8], B[10], B[12], B[20]], ['1', '1/2', '1/6', '-1/30', '1/42', '-1/30', '5/66', '-691/2730', '-174611/330']);
  assert.ok([3, 5, 7, 9, 19].every((i) => B[i] === '0'), 'odd ones after B1 are zero');
});

ok('the table marks Lovelace’s B7 against today’s B8', () => {
  assert.match(els.btable.innerHTML, /<tr class="hl"><td>B<sub>8<\/sub><\/td><td>B<sub>7<\/sub><\/td><td class="num">-1\/30<\/td><\/tr>/);
});

ok('the core rope stores letters as bits and reading a core gives the letter back', () => {
  const bits = api.ropeBits('APOLLO11');
  bits.forEach((b, i) => assert.equal(String.fromCharCode(parseInt(b.join(''), 2)), 'APOLLO11'[i]));
  // clicking core 3 reads 'O'
  els.ropecv.width = 640;
  els.ropecv.on_click({ clientX: 110 + 2 * 66, clientY: 150 });
  assert.match(els.ropeinfo.textContent, /= "O"\.$/);
});

ok('the tabulator: every card adds one to exactly the dials of its holes', () => {
  els.feedall.onclick();
  assert.match(els.cardsleft.textContent, /^60 of 60 cards fed$/);
  const counts = [...els.dials.innerHTML.matchAll(/<b[^>]*>(\d+)<\/b>/g)].map((m) => +m[1]);
  assert.equal(counts[0] + counts[1], 60, 'everyone is male or female on these cards');
  assert.equal(counts[2] + counts[3] + counts[4], 60, 'and in exactly one age band');
  assert.equal(counts[5] + counts[6], 60, 'and born here or abroad');
});

ok('the punched strip and the deck weave what their holes say', () => {
  assert.equal(api.STRIP.rows.length, 16);
  assert.equal(api.DECK.rows.length, 12);
  assert.ok(api.DECK.rows.flat().some(Boolean));
});
ok('every citation number points at the source in that place in the list, and every source is cited', () => {
  const list = [...html.matchAll(/<li id="s(\d+)">/g)].map((m) => +m[1]);
  assert.deepEqual(list, list.map((_, i) => i + 1), 'sources numbered 1..n in order');
  const cited = new Set([...html.matchAll(/<a href="#s(\d+)">(\d+)<\/a>/g)].map((m) => { assert.equal(m[1], m[2], 'link text matches its target'); return +m[1]; }));
  for (const i of list) assert.ok(cited.has(i), 'source ' + i + ' is cited');
});
ok('every ledger row has a status, and a row marked read names a source', () => {
  const ledger = html.slice(html.indexOf('class="ledger"'), html.indexOf('</table>', html.indexOf('class="ledger"')));
  const rows = [...ledger.matchAll(/<tr><td>(.*?)<\/td><td>(.*?)<\/td><td>(.*?)<\/td><\/tr>/g)];
  assert.ok(rows.length >= 30, 'ledger has rows (' + rows.length + ')');
  for (const [, claim, src, status] of rows) {
    assert.ok(status.trim(), 'status for: ' + claim);
    if (/^read/.test(status) || /^my own count/.test(status)) assert.match(src, /href="#s\d+"/, 'source for: ' + claim);
  }
});
ok('Note G’s own equation, run forward, gives B1 = 1/6, B3 = -1/30, B5 = 1/42 and her B7 = -1/30', () => {
  const r = vm.runInNewContext('lovelace(6)', ctx);
  const hers = r.hers;
  assert.deepEqual([1, 3, 5, 7, 9, 11].map((k) => api.show(hers[k])), ['1/6', '-1/30', '1/42', '-1/30', '5/66', '-691/2730']);
  assert.match(els.lresult.innerHTML, /B<sub>7<\/sub> = &minus;\(sum of the above\) = <b>-1\/30<\/b>/);
});
ok('the A coefficients match Note G equation (8): A1 = 2n/2, A3 = 2n(2n-1)(2n-2)/(2.3.4), A5 = 2n(2n-1)...(2n-4)/(2.3.4.5.6), and A0 = -1/2 (2n-1)/(2n+1)', () => {
  for (const n of [3, 4, 5, 6]) {
    const m = 2 * n;
    const want = { 1: [m, 2], 3: [m * (m - 1) * (m - 2), 24], 5: [m * (m - 1) * (m - 2) * (m - 3) * (m - 4), 720] };
    for (const k of [1, 3, 5]) {
      const c = vm.runInNewContext('show(coefficient(' + n + ', ' + k + '))', ctx);
      const g = (x, y) => (y ? g(y, x % y) : x), d = g(want[k][0], want[k][1]);
      const w = want[k][1] / d === 1 ? String(want[k][0] / d) : want[k][0] / d + '/' + want[k][1] / d;
      assert.equal(c, w, 'A' + k + ' for n = ' + n);
    }
    const a0 = vm.runInNewContext('show(lovelace(' + n + ').steps[' + (n - 1) + '].terms[0][1])', ctx);
    const g0 = (x, y) => (y ? g0(y, x % y) : x), num = 2 * n - 1, den = 2 * (2 * n + 1), d0 = g0(num, den);
    assert.equal(a0, '-' + num / d0 + '/' + den / d0, 'A0 = -1/2 * (2n-1)/(2n+1) for n = ' + n);
  }
});
ok('the coda: words become cards and the cards read back as the same words', () => {
  const w = 'flowers and leaves';
  assert.equal(vm.runInNewContext('cardsToWords(wordsToCards(' + JSON.stringify(w) + '))', ctx), w);
  assert.match(els.codaOut.textContent, /^18 cards; read back from the holes: “flowers and leaves”$/);
});
ok('clicking the strip and the deck punches a hole, and the deck buttons give different decks', () => {
  const before = api.STRIP.rows[0][0];
  els.strip.on_click({ clientX: 5, clientY: 5 });
  assert.equal(api.STRIP.rows[0][0], !before);
  els['deck-zigzag'].onclick(); const z = JSON.stringify(api.DECK.rows);
  els['deck-word'].onclick(); const w = JSON.stringify(api.DECK.rows);
  assert.notEqual(z, w);
  assert.match(els.deckinfo.textContent, /^12 cards of 24 positions/);
});
ok('the repeating-cards illustration: the loop gives the same sum with 3 cards instead of 3n', () => {
  for (const n of [3, 5, 10, 20]) {
    const r = vm.runInNewContext('backing(' + n + ')', ctx);
    assert.equal(r.total, n * (n + 1) * (2 * n + 1) / 6);
    assert.equal(r.chainCards, 3 * n);
    assert.equal(r.loopCards, 3);
  }
  assert.match(els.bkinfo.textContent, /= 55\. The chain needs 15 cards; the loop needs 3\.$/);
});
ok('keyboard paths: arrows and Space punch the deck and the strip, and the rope has read buttons', () => {
  const pd = { preventDefault() {} };
  els.deck.on_focus();
  els.deck.on_keydown({ key: 'ArrowRight', ...pd }); els.deck.on_keydown({ key: 'ArrowDown', ...pd });
  const before = api.DECK.rows[1][1];
  els.deck.on_keydown({ key: ' ', ...pd });
  assert.equal(api.DECK.rows[1][1], !before);
  assert.match(els.deckinfo.textContent, /^Card 2, position 2: /);
  els.strip.on_focus(); els.strip.on_keydown({ key: 'Enter', ...pd });
  assert.match(els.stripinfo.textContent, /^Row 1, thread 1: /);
  els.ropebtns.onclick({ target: { dataset: { core: '2' } } });
  assert.match(els.ropeinfo.textContent, /= "O"\.$/);
  assert.equal((els.ropebtns.innerHTML.match(/<button/g) || []).length, 8);
  els.ropecv.on_keydown({ key: 'ArrowRight', ...pd });
  assert.match(els.ropeinfo.textContent, /^Pulsing core 4: /);
});
ok('every outside link is https, and nothing is loaded from outside the page', () => {
  const links = [...html.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length >= 20);
  assert.ok(links.every((l) => l.startsWith('https://')), 'all https');
  assert.ok(!/<script[^>]+src=|<link[^>]+stylesheet|<img /.test(html), 'no outside scripts, styles or images');
});
console.log(n + ' checks passed');
