// Tests for shells.js (the Shell Cabinet) and the page's catch. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { shell, beachShells } = require('./shells.js');

test('the same number gives the same shell, a different number usually another', () => {
  assert.deepStrictEqual(shell(42), shell(42));
  const names = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((n) => shell(n).svg));
  assert.strictEqual(names.size, 8);
  const s = shell(7);
  assert.match(s.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*>.*<\/svg>$/);
  assert.match(s.name, /^[A-Z][a-z]+ [a-z]+$/);
  assert.ok(s.whorls >= 2.2 && s.whorls <= 4.5);
});

test('a beach has one shell drawing per shell on it', () => {
  const list = beachShells(20261222, [0, 2, 0, 3]);
  assert.deepStrictEqual(list.map((s) => s.tile), [1, 1, 3, 3, 3]);
});

test('the page shows the shells you gathered as species', () => {
  const html = fs.readFileSync(path.join(__dirname, 'play.html'), 'utf8');
  const m = { exports: {} };
  vm.runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1], { module: m, console, TextEncoder, TextDecoder, URLSearchParams });
  const s = m.exports.createSession({ seed: 42 });
  while (!s.over) s.press(m.exports.TideBots.cautious(s.g));
  assert.ok(s.catch.length >= s.g.bank); // everything banked was caught first
  assert.strictEqual(new Set(s.catch).size, s.catch.length);
});

test('the field guide holds every species once, and guide.html draws them all in the page', () => {
  const { fieldGuide, SPECIES_COUNT } = require('./shells.js');
  const all = fieldGuide();
  assert.strictEqual(all.length, SPECIES_COUNT);
  assert.strictEqual(new Set(all.map((x) => x.name)).size, SPECIES_COUNT);
  const html = fs.readFileSync(path.join(__dirname, 'guide.html'), 'utf8');
  const els = {};
  const found = [];
  vm.runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1], {
    document: {
      getElementById: (id) => (els[id] ??= { innerHTML: '', textContent: '' }),
      querySelectorAll: () => [{ dataset: { name: all[0].name }, classList: { add: (c) => found.push(c) } }],
      body: { classList: { add() {} } },
    },
    localStorage: { getItem: () => JSON.stringify([all[0].name]) },
    console,
  });
  assert.strictEqual((els.guide.innerHTML.match(/<figure/g) || []).length, SPECIES_COUNT);
  assert.deepStrictEqual(found, ['found']);
  assert.match(els.count.textContent, new RegExp(`You have found 1 of ${SPECIES_COUNT}`));
});
