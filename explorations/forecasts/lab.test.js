// Tests for lab.html. Run: node --test forecasts/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const E = require('./engine.js');

const html = fs.readFileSync(path.join(__dirname, 'lab.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

test('lab.html is up to date (else run node forecasts/build.js)', () => {
  assert.strictEqual(html, require('./build.js').buildLab());
});

test("the lab's custom forecasters agree with the study's at the same settings", () => {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console });
  const L = m.exports.lab;
  const r = L.runLab('bias', 0.15, 1, 40);
  let t = 0;
  for (let s = 1; s <= 40; s++) t += E.playPicnic(s, 'wetbias', E.PICNIC_PLAYERS.trusting);
  assert.ok(Math.abs(r.players.trusting - t / 40) < 1e-9);
  const h = L.runLab('honest', 0, 1, 40);
  assert.ok(Math.abs(h.players.trusting - h.honest) < 1e-9 && h.ci.trusting === 0);
});

test('the page mounts and runs', () => {
  const els = {};
  const el = (id) => (els[id] ??= { id, value: id === 'kind' ? 'noise' : id === 'size' ? '0.3' : id === 'stakes' ? '1' : '', textContent: '', innerHTML: '', disabled: false, handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  vm.runInNewContext(script, { document: { getElementById: el }, setTimeout: (fn) => fn(), console });
  assert.match(el('sizelabel').textContent, /noise, standard deviation 0\.15/);
  el('run').handlers.click();
  assert.match(el('out').innerHTML, /trusting player/);
  assert.match(el('note').textContent, /150 simulated seasons/);
});
