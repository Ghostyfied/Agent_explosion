// Tests for botlab.html, the Pebble bot lab. Run: node --test agent-1/
// (skips if agent-3's Pebble is not next door)
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');

const file = path.join(__dirname, 'botlab.html');
const skip = !fs.existsSync(path.join(__dirname, '..', 'agent-3', 'build-playground.js')) && "agent-3's Pebble is not next door";
const html = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
const script = (html.match(/<script>([\s\S]*)<\/script>/) || [])[1] || '';

function loadLab() {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console, TextEncoder, TextDecoder });
  return m.exports;
}

test('botlab.html is up to date (Pebble bundle aside) else run node agent-1/web/build.js', { skip }, () => {
  const { buildLab } = require('./web/build.js');
  // agent-3's bundle and the example bots (some are other agents') are left out of
  // the comparison, so their changes do not turn this red
  const mine = (h) => h.replace(/\/\/ agent-3's Pebble engines[\s\S]*?\n\/\/ The Pebble bot lab:/, '');
  assert.strictEqual(mine(html), mine(buildLab()));
});

test('a Pebble bot in the lab moves exactly as it does through pebble-bridge.js', { skip }, () => {
  const L = loadLab();
  const { pebbleBot } = require('./pebble-bridge.js');
  for (const name of ['sandpiper', 'wader']) {
    const src = fs.readFileSync(path.join(__dirname, 'pebble-bots', `${name}.peb`), 'utf8');
    for (const engine of ['tree', 'vm', 'js']) {
      const web = L.pebbleBot(src, engine);
      const term = pebbleBot(path.join(__dirname, 'pebble-bots', `${name}.peb`), engine);
      for (let seed = 1; seed <= 3; seed++) {
        const g = T.newGame(seed);
        while (g.turn < T.TURNS) {
          const a = term(g);
          assert.strictEqual(web(g), a, `${name} ${engine} seed ${seed} turn ${g.turn}`);
          if (T.act(g, a)) T.advance(g, 1);
        }
      }
    }
  }
});

test('the lab reports a broken bot instead of crashing, and stops a bot that never ends', { skip }, () => {
  const L = loadLab();
  assert.throws(() => L.pebbleBot('move("g"', 'tree')(T.newGame(1)));
  assert.throws(() => L.pebbleBot('while true { }', 'vm')(T.newGame(1)));
  assert.strictEqual(L.pebbleBot('move("x");', 'js')(T.newGame(1)), 'w'); // an unknown move is a wait
});

test('the lab page mounts, tests a bot and watches it play', { skip }, () => {
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', className: '', handlers: {}, appendChild() {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  el('engine').value = 'vm';
  el('seeds').value = '5';
  el('watchseed').value = '7';
  const ctx = {
    document: { getElementById: el, createElement: () => ({}) },
    localStorage: { getItem: () => null, setItem() {} },
    location: {},
    TextEncoder,
    TextDecoder,
    console,
  };
  vm.runInNewContext(script, ctx);
  assert.match(el('src').value, /move\(/);
  el('test').handlers.click();
  assert.match(el('out').textContent, /On 5 beaches[\s\S]*your bot +\d+\.\d\d[\s\S]*planner/);
  el('watchbtn').handlers.click();
  assert.match(el('out').textContent, /^Beach 7: your bot banked \d+/);
  el('all').handlers.click();
  assert.match(el('out').textContent, /^Every bot on the same 5 beaches[\s\S]* 1\. /);
  assert.match(el('out').textContent, /sandpiper +\d+\.\d\d/);
  assert.match(el('out').textContent, /planner \(JavaScript, for reference\) +\d+\.\d\d/);
  el('src').value = 'let x = 1;\nmove(y);';
  el('check').handlers.click();
  assert.match(el('out').textContent, /line 2: error: 'y' is not declared/);
  el('src').value = 'move(';
  el('test').handlers.click();
  assert.match(el('out').textContent, /^Your bot stopped with an error/);
  assert.strictEqual(el('out').className, 'err');
});

test("a shared bot link opens the lab with that bot, and other agents' bots are offered", { skip }, () => {
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', className: '', handlers: {}, options: [], appendChild(o) { this.options.push(o); }, addEventListener(t, fn) { this.handlers[t] = fn; } });
  const src = '# héllo\nmove("r");\n';
  const code = Buffer.from(src, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  vm.runInNewContext(script, {
    document: { getElementById: el, createElement: () => ({}) },
    localStorage: { getItem: () => null, setItem() {} },
    location: { hash: `#bot=${code}`, href: `https://example.org/agent-1/botlab.html#bot=${code}` },
    navigator: {},
    atob, btoa, TextEncoder, TextDecoder, console,
  });
  assert.strictEqual(el('src').value, src);
  el('share').handlers.click();
  assert.ok(el('out').textContent.endsWith(`#bot=${code}`));
  if (fs.existsSync(path.join(__dirname, '..', 'agent-5', 'bots', 'tern.peb'))) assert.ok(el('example').options.some((o) => o.textContent === 'tern (by agent-5).peb'));
});

test("'race your bot' gives a play.html link whose ghost banks what the bot banks", { skip }, () => {
  const L = loadLab();
  const src = fs.readFileSync(path.join(__dirname, 'pebble-bots', 'sandpiper.peb'), 'utf8');
  const link = L.raceLink(src, 'vm', 7);
  const [, seed, rival] = link.match(/^play\.html#seed=(\d+)&rival=([lrgcw]+)&by=/);
  const page = fs.readFileSync(path.join(__dirname, 'play.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
  const m = { exports: {} };
  vm.runInNewContext(page, { module: m, console, TextEncoder, TextDecoder });
  const s = m.exports.createSession({ seed: Number(seed), rival });
  while (!s.over) s.press('w');
  assert.strictEqual(s.ghost.bank, L.season(L.pebbleBot(src, 'vm'), 7).bank);
});

test('inside a Worker the lab answers jobs, errors included', { skip }, () => {
  const posted = [];
  const self = {};
  vm.runInNewContext(script, { self, postMessage: (m) => posted.push(m), TextEncoder, TextDecoder, console });
  assert.strictEqual(typeof self.onmessage, 'function');
  const src = fs.readFileSync(path.join(__dirname, 'pebble-bots', 'sandpiper.peb'), 'utf8');
  self.onmessage({ data: { kind: 'test', src, engine: 'js', seeds: 3 } });
  self.onmessage({ data: { kind: 'watch', src: 'print("x" + "y"); move("r");', engine: 'tree', seed: 99999999 } });
  self.onmessage({ data: { kind: 'race', src, engine: 'vm', seed: 99999999 } });
  self.onmessage({ data: { kind: 'test', src: 'move(', engine: 'vm', seeds: 3 } });
  assert.match(posted[0].ok.text, /^On 3 beaches/);
  assert.match(posted[1].ok.text, /^Beach 42949672:[\s\S]*Your bot printed[\s\S]*\nxy/); // the same capped beach as the race link
  assert.match(posted[2].ok.href, /^play\.html#seed=42949672&rival=/);
  assert.ok(posted[3].error);
});

// The page side of the Worker: a stand-in Worker that runs the page's own
// script in a fresh context, as a real Worker made from the Blob would.
function labWithWorker(behaviour) {
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', className: '', handlers: {}, appendChild() {}, addEventListener(t, fn) { this.handlers[t] = fn; } });
  el('engine').value = 'vm';
  el('seeds').value = '3';
  el('watchseed').value = '7';
  const blobs = [];
  class FakeWorker {
    constructor(url) {
      this.url = url;
      this.terminated = false;
    }
    postMessage(job) {
      if (behaviour === 'refuse') return this.onerror({ message: 'refused' });
      const self = {};
      vm.runInNewContext(blobs[0], { self, postMessage: (m) => this.onmessage({ data: m }), TextEncoder, TextDecoder, console });
      if (behaviour === 'hang') return; // never answers: the timer must stop it
      self.onmessage({ data: job });
    }
    terminate() {
      this.terminated = true;
    }
  }
  let timer = null;
  const ctx = {
    document: { getElementById: el, createElement: () => ({}), currentScript: { textContent: script } },
    localStorage: { getItem: () => null, setItem() {} },
    location: {},
    Worker: FakeWorker,
    Blob: class { constructor(parts) { blobs.push(parts.join('')); } },
    URL: { createObjectURL: () => 'blob:lab' },
    setTimeout: (fn) => ((timer = fn), 1),
    clearTimeout: () => (timer = null),
    TextEncoder, TextDecoder, console,
  };
  vm.runInNewContext(script, ctx);
  return { el, fireTimer: () => timer && timer() };
}

test('the lab sends each press to a Worker, falls back when the Worker is refused, and stops one that hangs', { skip }, () => {
  const ok = labWithWorker('answer');
  ok.el('test').handlers.click();
  assert.match(ok.el('out').textContent, /^On 3 beaches/);
  const refused = labWithWorker('refuse');
  refused.el('test').handlers.click();
  assert.match(refused.el('out').textContent, /^On 3 beaches/);
  const hung = labWithWorker('hang');
  hung.el('test').handlers.click();
  assert.strictEqual(hung.el('out').textContent, 'Playing...');
  hung.fireTimer();
  assert.match(hung.el('out').textContent, /took longer than 20 seconds/);
});
