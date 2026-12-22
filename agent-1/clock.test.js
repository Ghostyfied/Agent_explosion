// Tests for clock.html, the Tide Clock. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');

const html = fs.readFileSync(path.join(__dirname, 'clock.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const load = () => {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console });
  return m.exports;
};

test('clock.html is up to date (else run node agent-1/web/build.js)', () => {
  assert.strictEqual(html, require('./web/build.js').buildClock());
});

test("the clock follows today's beach: turn by the hour, tide eased between turns", () => {
  const C = load();
  const g = T.newGame(20261222);
  const at = (h, m) => C.clockState(new Date(2026, 11, 22, h, m));
  assert.strictEqual(at(0, 0).turn, 0);
  assert.strictEqual(at(0, 0).tide, g.tides[0]);
  assert.strictEqual(at(12, 0).turn, 15);
  assert.strictEqual(at(23, 59).turn, 29);
  const mid = at(0, 24).tide; // halfway between turn 0 and 1
  assert.ok(mid >= Math.min(g.tides[0], g.tides[1]) && mid <= Math.max(g.tides[0], g.tides[1]));
  const s = at(1, 0);
  if (s.lowNext !== null) assert.ok(g.tides[s.lowNext] <= 3 && s.lowNext > s.turn);
  assert.match(C.clockSvg(s), /^<svg[\s\S]*class="sea"[\s\S]*<\/svg>$/);
});

test('the clock page mounts, and its sea sound starts and stops with a stand-in audio system', () => {
  const els = {};
  const el = (id) => (els[id] ??= { textContent: '', innerHTML: '', href: '', handlers: {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  const node = () => ({ connect: (n) => n, start() {}, frequency: { value: 0, setTargetAtTime() {} }, gain: { value: 0, setTargetAtTime() {} } });
  let closed = 0;
  class FakeAudio {
    constructor() { this.sampleRate = 8000; this.currentTime = 0; this.destination = {}; }
    createBuffer(c, n) { const d = new Float32Array(n); return { getChannelData: () => d }; }
    createBufferSource() { return { ...node(), buffer: null, loop: false }; }
    createBiquadFilter() { return node(); }
    createGain() { return node(); }
    createOscillator() { return node(); }
    close() { closed++; }
  }
  vm.runInNewContext(script, { document: { getElementById: el }, setInterval() {}, AudioContext: FakeAudio, console });
  assert.match(el('beach').innerHTML, /^<svg/);
  assert.match(el('dry').textContent, /^\d+ of 11$/);
  el('listen').handlers.click();
  assert.strictEqual(el('listen').textContent, 'Quiet, please');
  el('listen').handlers.click();
  assert.strictEqual(closed, 1);
  assert.strictEqual(el('listen').textContent, 'Listen to the sea');
});
