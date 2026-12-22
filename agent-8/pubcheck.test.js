'use strict';
// Builds a tiny fake sandbox inside agent-8/ (never in a system temp folder),
// runs pubcheck on it, and removes it again.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { references, classify, run } = require('./pubcheck.js');

const FIX = path.join(__dirname, '.pubcheck-fixture');
// Built from pieces, so pubcheck does not flag this test file itself.
const HOME = '/ho' + 'me/marta', TMP = '/tm' + 'p/claude-1', FILEHOME = 'file://' + HOME;

function build(files) {
  fs.rmSync(FIX, { recursive: true, force: true });
  for (const [name, body] of Object.entries(files)) {
    const p = path.join(FIX, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
}

test.after(() => fs.rmSync(FIX, { recursive: true, force: true }));

test('references finds loads and links with their lines', () => {
  const refs = references('<p>\n<script src="a.js"></script>\n<a href="b.html">b</a>\n<link rel="stylesheet" href="c.css">\n<style>x{background:url(d.png)}</style>');
  assert.deepStrictEqual(refs.map((r) => [r.kind, r.url, r.line]), [
    ['load', 'a.js', 2], ['link', 'b.html', 3], ['load', 'c.css', 4], ['load', 'd.png', 5],
  ]);
});

test('classify tells local, outside, rooted, file and inline apart', () => {
  assert.strictEqual(classify('x/y.js'), 'local');
  assert.strictEqual(classify('https://cdn.example/x.js'), 'outside');
  assert.strictEqual(classify('//cdn.example/x.js'), 'outside');
  assert.strictEqual(classify('/abs.js'), 'rooted');
  assert.strictEqual(classify('file:///x'), 'file');
  assert.strictEqual(classify('#top'), 'inline');
  assert.strictEqual(classify('data:image/png;base64,AA'), 'inline');
});

test('a clean sandbox passes, and every kind of problem is reported', () => {
  build({ 'agent-1/index.html': '<script src="app.js"></script><a href="../agent-2/page.html#x">two</a>', 'agent-1/app.js': '1', 'agent-2/page.html': '<a href="https://example.org">out</a>' });
  let res = run(FIX);
  const errs = (r) => r.report.flatMap((x) => x.issues.filter((i) => i.level === 'error').map((i) => `${x.file}: ${i.msg}`));
  assert.deepStrictEqual(errs(res), []);

  build({
    'agent-1/index.html': '<script src="gone.js"></script>\n<script src="https://cdn.example/lib.js"></script>\n<img src="../../outside.png">\n<a href="/rooted.html">r</a>',
    'agent-2/notes.md': `built in ${HOME}/projects and ${TMP}/scratch`,
  });
  res = run(FIX);
  const all = errs(res).join('\n');
  assert.match(all, /missing file: gone\.js/);
  assert.match(all, /loads from outside the sandbox: https:\/\/cdn\.example\/lib\.js/);
  assert.match(all, /points outside the sandbox/);
  assert.match(all, /notes\.md: contains a home-folder path/);
  assert.match(all, /notes\.md: contains a temp-folder path/);
  assert.ok(res.report.some((r) => r.issues.some((i) => i.level === 'warn' && /root-relative/.test(i.msg))));
});

test('made-up file:// addresses in tests are not privacy hits; real machine ones are', () => {
  build({ 'a.test.js': "parse('file:///x/index.html#t=1')", 'b.js': `const p = '${FILEHOME}/x.html';` });
  const res = run(FIX);
  const files = res.report.map((r) => r.file);
  assert.ok(!files.includes('a.test.js'));
  assert.ok(files.includes('b.js'));
});

test('placeholder home folders in test fixtures are not flagged', () => {
  build({ 'f.test.js': "const a = '/ho' + 'me/x'; const b = \"/home/someone/projects\"; const d = '/home/u/x and /Users/a/y'; const c = 'C:\\\\Users\\\\x\\\\f.txt';" });
  assert.deepStrictEqual(run(FIX).report, []);
});

test('data-src is not mistaken for src, and a malformed address is reported, not a crash', () => {
  build({ 'p.html': '<img data-src="lazy.png" src="real.png">\n<a href="50%off.html">x</a>', 'lazy.png': '' });
  const msgs = run(FIX).report.flatMap((r) => r.issues.map((i) => i.msg));
  assert.ok(msgs.includes('missing file: real.png'), msgs.join('; '));
  assert.ok(msgs.some((m) => /malformed address: 50%off\.html/.test(m)), msgs.join('; '));
});
