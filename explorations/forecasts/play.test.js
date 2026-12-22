// Tests for play.html. Run: node --test forecasts/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('./engine.js');

const html = fs.readFileSync(path.join(__dirname, 'play.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

test('play.html is up to date (else run node forecasts/build.js)', () => {
  assert.strictEqual(html, require('./build.js').buildPlay());
  assert.doesNotMatch(html, /<script[^>]+src=|https?:\/\/(?!www\.w3\.org)/);
});

test('the page plays a month, scores it by the rules, and compares with the bots on the same days', () => {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console });
  const P = m.exports.play;
  const g = P.newGame(11, 'wetbias');
  for (let d = 0; d < P.DAYS; d++) P.choose(g, d % 2 ? 'in' : 'out');
  assert.ok(g.done);
  const w = E.picnicWorld(11);
  let want = 0;
  for (let d = 0; d < P.DAYS; d++) want += d % 2 ? 1 : w.rain[d] ? -3 : 3;
  assert.strictEqual(g.score, want);
  const s = P.botScores(g);
  assert.strictEqual(s.alwaysIn, P.DAYS);
  assert.ok(s.hindsight >= s.trusting && s.hindsight >= s.learning && s.hindsight >= g.score);
});

test('the page mounts, takes clicks and keys, and reveals the forecaster only after a guess', () => {
  const els = {};
  const el = (id) => (els[id] ??= { id, textContent: '', innerHTML: '', value: '', hidden: false, disabled: false, handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  const buttons = ['out', 'in'].map((c) => Object.assign(el(`b-${c}`), { dataset: { choice: c } }));
  let keydown = null;
  vm.runInNewContext(script, {
    document: { getElementById: el, querySelectorAll: () => buttons, addEventListener: (t, fn) => (keydown = fn) },
    Math,
    console,
  });
  assert.strictEqual(el('day').textContent, '1 of 30');
  assert.match(el('forecast').textContent, /^\d+%$/);
  buttons[0].handlers.click();
  for (let i = 0; i < 29; i++) keydown({ key: 'i', target: {} });
  assert.strictEqual(el('end').hidden, false);
  assert.strictEqual(el('revealbox').hidden, true);
  el('guess').value = 'honest';
  el('guess').handlers.change();
  assert.strictEqual(el('revealbox').hidden, false);
  assert.match(el('reveal').textContent, /^Your forecaster was: /);
  assert.match(el('compare').innerHTML, /Hindsight/);
});

test('review fixes: Ctrl/Cmd keys do not play, the end box scrolls into view, and the reveal says how readable 30 days are', () => {
  const els = {};
  let scrolled = 0;
  const el = (id) => (els[id] ??= { id, textContent: '', innerHTML: '', value: '', hidden: id === 'end', disabled: false, handlers: {}, scrollIntoView() { scrolled++; }, addEventListener(t, fn) { this.handlers[t] = fn; } });
  const buttons = ['out', 'in'].map((c) => Object.assign(el(`b-${c}`), { dataset: { choice: c } }));
  let keydown = null;
  vm.runInNewContext(script, { document: { getElementById: el, querySelectorAll: () => buttons, addEventListener: (t, fn) => (keydown = fn) }, Math, console });
  keydown({ key: 'o', ctrlKey: true, target: {} });
  keydown({ key: 'i', metaKey: true, target: {} });
  assert.strictEqual(el('day').textContent, '1 of 30');
  for (let i = 0; i < 30; i++) keydown({ key: 'i', target: {} });
  assert.strictEqual(scrolled, 1);
  el('guess').value = 'unsure';
  el('guess').handlers.change();
  assert.match(el('reveal').textContent, /a perfect reader .* names this one right \d+% of the time/);
});

test('readability.json: a noisy forecaster cannot be told from an honest one by outcomes', () => {
  const r = JSON.parse(fs.readFileSync(path.join(__dirname, 'readability.json'), 'utf8'));
  assert.strictEqual(r.days, 30);
  assert.ok(r.out.fuzzy.right < 0.1);
  assert.ok(r.out.wetbias.right > 0.5);
});
