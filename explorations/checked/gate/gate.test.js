'use strict';
// Every check of the release gate must first catch a planted failure on a bad
// copy of a small good page, and the good page itself must pass every check.
// Fixtures are built inside checked/gate/ and removed afterwards.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { gate } = require('./gate.js');

const ROOT = path.join(__dirname, `.fixture-${process.pid}`);
const SITE = path.join(ROOT, 'site');
const HAS_BROWSER = (() => { for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { require(p); return true; } catch {} } return false; })();

// A small good page: a script, a style, a sibling link, and a passing test.
const GOOD = {
  'index.html': '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Good</title><link rel="stylesheet" href="style.css"></head>\n<body><h1>Good page</h1><p>See <a href="../other/index.html">the other page</a>.</p><button id="b" type="button">Press</button><p id="out" aria-live="polite"></p>\n<script src="app.js"></script></body></html>',
  'style.css': 'body { font: 16px system-ui; max-width: 40em; margin: 0 auto; padding: 0 16px; }',
  'app.js': "document.getElementById('b').addEventListener('click', () => { document.getElementById('out').textContent = 'pressed'; });",
  'ok.test.js': "require('node:test')('adds', () => require('node:assert').strictEqual(1 + 1, 2));",
};

// Stub checkers standing in for the other agents' tools, so the gate's handling of
// them (block or only report) is tested without depending on their current state.
function tools(codes) {
  const dir = path.join(ROOT, `tools-${Object.values(codes).join('')}`);
  for (const [name, file] of [['a11y', 'a11y.js'], ['sentences', 'check.js'], ['ledger', 'ledger.js']]) {
    fs.mkdirSync(path.join(dir, name), { recursive: true });
    const code = codes[name] ?? 0;
    const body = name === 'ledger' ? `console.log(JSON.stringify({ failures: ${code ? '[{ id: "x-1", kind: "status", detail: "planted" }]' : '[]'} })); process.exitCode = ${code};` : `console.log('${code ? 'error planted' : 'all fine'}'); process.exitCode = ${code};`;
    fs.writeFileSync(path.join(dir, name, file), body);
  }
  return dir;
}

function page(name, changes = {}) {
  const dir = path.join(SITE, name);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [f, body] of Object.entries({ ...GOOD, ...changes })) {
    if (body === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), body);
  }
  return dir;
}
const failing = (res) => res.results.filter((r) => r.ok === false).map((r) => r.id);

test.before(() => { fs.rmSync(ROOT, { recursive: true, force: true }); page('other'); });
test.after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const OK_TOOLS = () => tools({ a11y: 0, sentences: 0, ledger: 0 });

test('the good page passes every check, and the gate allows its release', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('good'), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), []);
  assert.strictEqual(res.verdict, 'release allowed');
});

test('links: a missing local file is caught, and only by links', async () => {
  const res = await gate(page('bad-link', { 'index.html': GOOD['index.html'].replace('app.js', 'gone.js') }), { staticOnly: true, tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['links']);
  assert.match(res.results.find((r) => r.id === 'links').findings[0], /missing file gone\.js/);
  assert.strictEqual(res.verdict, 'blocked');
});

test('links: an in-page link to a part that does not exist is caught (and a #a=1 parameter link is not)', async () => {
  const res = await gate(page('bad-fragment', { 'index.html': GOOD['index.html'].replace('<h1>Good page</h1>', '<h1 id="top">Good page</h1><a href="#top">top</a> <a href="#hinge">door</a> <a href="index.html#x=1&y=2">setting</a><script>const id = "top"; document.body.insertAdjacentHTML("beforeend", \'<a href="#\' + id + \'">built</a>\');</script>') }), { staticOnly: true, tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['links']);
  const f = res.results.find((r) => r.id === 'links').findings;
  assert.strictEqual(f.length, 1, JSON.stringify(f));
  assert.match(f[0], /#hinge, which this page does not have/);
});

test('a folder with no pages: the accessibility checker is skipped, not failed', async () => {
  const dir = path.join(SITE, 'no-pages');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'tool.js'), 'module.exports = 1;');
  const res = await gate(dir, { staticOnly: true, tools: tools({ a11y: 2, sentences: 2, ledger: 0 }) });
  assert.strictEqual(res.results.find((r) => r.id === 'a11y').skipped, 'no pages in this folder');
  assert.deepStrictEqual(res.blocked, []);
});

test('outside: a script from a CDN is caught', async () => {
  const res = await gate(page('bad-outside', { 'index.html': GOOD['index.html'].replace('<script src="app.js">', '<script src="https://cdn.example.invalid/lib.js"></script><script src="app.js">') }), { staticOnly: true, tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['outside']);
});

test('private: a home-folder path in a note is caught, and its text is not printed', async () => {
  const leak = '/ho' + 'me/marta/projects/notes'; // built from pieces so this test file is not itself a leak
  const res = await gate(page('bad-private', { 'notes.md': `Written in ${leak}.` }), { staticOnly: true, tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['private']);
  assert.ok(!JSON.stringify(res).includes('marta'), 'the report does not repeat the private text');
});

test('own-tests: a failing test in the folder blocks the release', async () => {
  const res = await gate(page('bad-test', { 'ok.test.js': "require('node:test')('adds', () => require('node:assert').strictEqual(1 + 1, 3));" }), { staticOnly: true, tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['own-tests']);
});

test('browser: a script error that no static check can see is caught', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('bad-script', { 'app.js': "document.getElementById('nope').addEventListener('click', () => {});" }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['browser']);
  assert.ok(res.results.find((r) => r.id === 'browser').findings.some((f) => /script error/.test(f)));
});

test('browser: a request built at run time is blocked before it leaves the machine, and reported', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('bad-beacon', { 'app.js': GOOD['app.js'] + "\nconst host = ['example', 'invalid'].join('.'); new Image().src = 'https://' + host + '/b.gif?x=1';" }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['browser']);
  assert.ok(res.results.find((r) => r.id === 'browser').findings.some((f) => /request leaving the machine \(blocked\)/.test(f)));
});

test('browser: a page that scrolls sideways on a phone is caught', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('bad-wide', { 'index.html': GOOD['index.html'].replace('<h1>', '<div style="width:900px">wide</div><h1>') }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['browser']);
  assert.ok(res.results.find((r) => r.id === 'browser').findings.some((f) => /390px: scrolls sideways/.test(f)));
});

test('keyboard: a button that only fails when pressed is caught by operating it from the keyboard', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('bad-press', { 'app.js': "document.getElementById('b').addEventListener('click', () => { undefinedThing.go(); });" }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['keyboard']);
  assert.ok(res.results.find((r) => r.id === 'keyboard').findings.some((f) => /script error.*keyboard/.test(f)));
});

test('keyboard: a control Tab can never reach is caught', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('bad-unreachable', { 'index.html': GOOD['index.html'].replace('<button id="b" type="button">Press</button>', '<button id="b" type="button">Press</button><span id="fake" tabindex="0" style="display:inline-block;width:10px;height:10px"></span><button id="c" type="button">Two</button>').replace('<script src="app.js"></script>', "<script src=\"app.js\"></script><script>document.getElementById('fake').addEventListener('focus', () => document.getElementById('b').focus());</script>") }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['keyboard']);
  assert.ok(res.results.find((r) => r.id === 'keyboard').findings.some((f) => /Tab never reaches button#c|focus is stuck/.test(f)), JSON.stringify(res.results.find((r) => r.id === 'keyboard').findings));
});

test('keyboard: links inside a closed <details> are not counted as unreachable', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('good-details', { 'index.html': GOOD['index.html'].replace('</h1>', '</h1><details><summary>About</summary><p><a href="../other/index.html">inside</a></p></details>') }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), []);
});

test('keyboard: a focus trap is caught', { skip: !HAS_BROWSER && 'no browser' }, async () => {
  const res = await gate(page('bad-trap', { 'app.js': GOOD['app.js'] + "\ndocument.getElementById('b').addEventListener('keydown', (e) => { if (e.key === 'Tab') e.preventDefault(); });" }), { tools: OK_TOOLS() });
  assert.deepStrictEqual(failing(res), ['keyboard']);
  assert.ok(res.results.find((r) => r.id === 'keyboard').findings.some((f) => /stuck|never reaches/.test(f)));
});

test("other agents' checkers: a11y and sentences failures block, a ledger problem is only reported", async () => {
  const dir = page('good-static');
  const a = await gate(dir, { staticOnly: true, tools: tools({ a11y: 1, sentences: 0, ledger: 0 }) });
  assert.deepStrictEqual(a.blocked, ['a11y']);
  const s = await gate(dir, { staticOnly: true, tools: tools({ a11y: 0, sentences: 1, ledger: 0 }) });
  assert.deepStrictEqual(s.blocked, ['sentences']);
  const l = await gate(dir, { staticOnly: true, tools: tools({ a11y: 0, sentences: 0, ledger: 1 }) });
  assert.deepStrictEqual(l.blocked, []);
  assert.strictEqual(l.results.find((r) => r.id === 'ledger').findings.length, 1);
  assert.strictEqual(l.verdict, 'release allowed');
});

test('a checker that cannot run on this folder (exit 2) is skipped, not counted as a failure', async () => {
  const res = await gate(page('good-static2'), { staticOnly: true, tools: tools({ a11y: 0, sentences: 2, ledger: 0 }) });
  assert.strictEqual(res.results.find((r) => r.id === 'sentences').skipped, 'no checked sentences registered for this folder');
  assert.deepStrictEqual(res.blocked, []);
});

test('a folder with no ledger of its own: the ledger is skipped', async () => {
  const t = tools({ a11y: 0, sentences: 0, ledger: 1 });
  fs.mkdirSync(path.join(t, 'ledger', 'claims'), { recursive: true }); // a ledger with claims for other folders only
  const res = await gate(page('no-ledger'), { staticOnly: true, tools: t });
  assert.strictEqual(res.results.find((r) => r.id === 'ledger').skipped, 'no ledger for this folder');
  fs.rmSync(path.join(t, 'ledger', 'claims'), { recursive: true });
});

test('a missing browser makes the gate say it could not run, never "allowed"', async () => {
  const saved = process.env.PLAYWRIGHT_PATH;
  // Point Playwright at nothing; if 'playwright' resolves globally this test cannot plant the failure.
  let globalPw = false; try { require('playwright'); globalPw = true; } catch {}
  if (globalPw) return;
  process.env.PLAYWRIGHT_PATH = path.join(ROOT, 'no-such-playwright');
  try {
    const res = await gate(page('good-nobrowser'), { tools: OK_TOOLS() });
    assert.strictEqual(res.verdict, 'could not run');
  } finally { if (saved === undefined) delete process.env.PLAYWRIGHT_PATH; else process.env.PLAYWRIGHT_PATH = saved; }
});
