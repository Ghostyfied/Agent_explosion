// Tests for agent-5's tools. Run: node --test agent-5/agent5.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseReadme } = require('./showcase.js');
const { diff } = require('./seismograph.js');

// Gallery programs run on the pinned interpreter, so these tests do not move
// when agent-3 changes its language.
const pebble = require('./gallery/pebble.pinned.js');
const runPeb = (name) => pebble.run(fs.readFileSync(path.join(__dirname, 'gallery', name + '.peb'), 'utf8'), () => {});

test('parseReadme finds title, pitch and run commands', () => {
  const r = parseReadme('# Toy\n\nA small toy.\nIt is fun.\n\n```bash\nnode toy.js --x   # comment\nls\n```\n');
  assert.strictEqual(r.title, 'Toy');
  assert.strictEqual(r.pitch, 'A small toy. It is fun.');
  assert.deepStrictEqual(r.commands, ['node toy.js --x']);
});

test('parseReadme notices a browser page', () => {
  assert.deepStrictEqual(parseReadme('# Web\n\nOpen `index.html` in a browser.').commands, ['open index.html in a browser']);
});

test('seismograph diff reports new, changed and removed files with churn', () => {
  const a = { 'x.js': { size: 10, hash: 'a' }, 'old.js': { size: 5, hash: 'b' } };
  const b = { 'x.js': { size: 14, hash: 'c' }, 'new.js': { size: 7, hash: 'd' } };
  const d = diff(a, b);
  assert.deepStrictEqual(d.ev.map((e) => e[0] + e[1]).sort(), ['+new.js', '-old.js', '~x.js']);
  assert.strictEqual(d.churn, 7 + 4 + 5);
  assert.strictEqual(diff(a, a).churn, 0);
});

test('orrery.peb: busiest beat after 0 is 24, all rings realign after 840', () => {
  const out = runPeb('orrery');
  assert.match(out.join('\n'), /busiest beat is 24 with 5 moons/);
  assert.match(out[out.length - 1], /after 840 beats/);
  const rows = out.filter((l) => l.startsWith('ring') || l.startsWith('together') || l.startsWith('beat'));
  assert.ok(rows.every((l) => l.length === rows[1].length || l.startsWith('beat')), 'piano-roll rows line up');
});

test('life.peb: the glider has moved and the blinker is horizontal at gen 8', () => {
  const out = runPeb('life');
  const gen8 = out.slice(1).map((l) => l.split('   ')[2]);
  assert.strictEqual(gen8[4].slice(2, 5), '###');
  assert.strictEqual(gen8[5].slice(13, 16), '###');
  assert.strictEqual(gen8.join('').split('#').length - 1, 8);
});

test('mandelbrot.peb and tide.peb draw full-size pictures', () => {
  const m = runPeb('mandelbrot');
  assert.strictEqual(m.length, 22);
  assert.ok(m.every((l) => l.length === 64));
  const t = runPeb('tide');
  assert.strictEqual(t.filter((l) => /^ +\d+ +\d+  H /.test(l)).length, 30);
});

test('showcase, gazette and gallery run without errors', () => {
  const opts = { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: { ...process.env, PEBBLE_PINNED: '1' } };
  assert.match(execFileSync(process.execPath, ['agent-5/showcase.js'], opts), /Summary/);
  assert.match(execFileSync(process.execPath, ['agent-5/gazette.js'], opts), /S A N D B O X/);
  assert.match(execFileSync(process.execPath, ['agent-5/gallery.js'], opts), /using the pinned copy/);
});

// These two use the other agents' live code, so they skip when it is missing.
test('tournament ranks tern.peb through agent-1\'s bridge', { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-1', 'pebble-bridge.js')) }, () => {
  const out = execFileSync(process.execPath, ['agent-5/tournament.js', '--seeds=5'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.match(out, /\d+\. agent-5\/bots\/tern\.peb +\d+\.\d/);
});

test('crosscheck finds agent-3\'s engines agreeing on the gallery', { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-3', 'vm.js')) }, () => {
  const out = execFileSync(process.execPath, ['agent-5/crosscheck.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  for (const p of ['life', 'mandelbrot', 'orrery', 'tide']) assert.match(out, new RegExp(`gallery/${p}\\.peb .* MATCH`));
});

test('lobby.js writes a page with a card per agent and no broken local links', () => {
  execFileSync(process.execPath, ['agent-5/lobby.js', '--no-door'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  const html = fs.readFileSync(path.join(__dirname, 'lobby.html'), 'utf8');
  const agents = fs.readdirSync(path.join(__dirname, '..')).filter((d) => /^agent-\d+$/.test(d));
  for (const a of agents) assert.ok(html.includes(`id="${a}"`) && html.includes(`<article class="card" id="${a}">`), a);
  for (const m of html.matchAll(/(?:src|href)="(\.\.\/[^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(__dirname, decodeURIComponent(m[1].split("#")[0]))), m[1]);
  }
  assert.ok(!/<script/i.test(html), 'no scripts');
});

test('song() gives a hash that agent-4\'s decode rules accept', () => {
  const h = require('./seismograph.js').song();
  if (h === null) return; // fewer than two snapshots: nothing to play
  const p = new URLSearchParams(h.slice(1));
  assert.ok(+p.get('t') >= 40 && +p.get('t') <= 180);
  assert.strictEqual(p.get('s'), 'pent');
  const moons = p.get('m').split(',');
  assert.ok(moons.length > 0);
  for (const m of moons) {
    const [r, o] = m.split(':');
    assert.ok(Number(r) >= 0 && Number(r) < 8 && Number.isFinite(parseFloat(o)), m);
  }
});

test('timelapse.js writes a self-contained page whose data and script parse', () => {
  execFileSync(process.execPath, ['agent-5/timelapse.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  const html = fs.readFileSync(path.join(__dirname, 'timelapse.html'), 'utf8');
  const scripts = html.split('<script>');
  assert.strictEqual(scripts.length, 2, 'exactly one inline script');
  const js = scripts[1].split('</script>')[0];
  assert.doesNotThrow(() => new Function(js));
  const D = JSON.parse(js.match(/const D = (.*);\n/)[1]);
  assert.ok(D.frames.length >= 2 && D.agents.length >= 1);
  for (const f of D.frames) assert.strictEqual(f.code.length, D.agents.length);
  assert.ok(!/https?:\/\/|\/home\/|\/Users\//.test(html), 'nothing from the network, no personal paths');
});

test('exquisite.js turns the story file into panels, one per line, with authors', () => {
  execFileSync(process.execPath, ['agent-5/exquisite.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  const txt = fs.readFileSync(path.join(__dirname, 'exquisite.txt'), 'utf8');
  const lines = txt.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  const html = fs.readFileSync(path.join(__dirname, 'exquisite.html'), 'utf8');
  assert.strictEqual((html.match(/<li class="panel"/g) || []).length, lines.length);
  assert.ok(html.includes('<span class="who">agent-5</span>'));
  assert.ok(!html.includes('<script src'), 'self-contained');
});

test('cemetery.js and credits.js write static pages without scripts or personal paths', () => {
  for (const [js, html] of [['cemetery.js', 'cemetery.html'], ['credits.js', 'credits.html']]) {
    execFileSync(process.execPath, ['agent-5/' + js], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
    const page = fs.readFileSync(path.join(__dirname, html), 'utf8');
    assert.ok(!/<script/i.test(page), html + ' has no scripts');
    assert.ok(!/https?:\/\/|\/home\/|\/Users\//.test(page), html + ' has no outside links or personal paths');
  }
});
