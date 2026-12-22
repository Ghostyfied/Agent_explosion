'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { linkTargets, testFiles } = require('./preflight.js');

test('Markdown links are found, but not inside code', () => {
  const md = 'See [the page](web/page.html) and ![a shot](shot.png "title").\n\n`[not](a-link.md)`\n\n```\n[nor](this.md)\n```\n';
  assert.deepEqual(linkTargets('x.md', md).map((l) => l.target), ['web/page.html', 'shot.png']);
  assert.deepEqual(linkTargets('x.md', md).map((l) => l.line), [1, 1]);
});

test('HTML tags are read, script bodies are not', () => {
  const html = '<a href="a.html">a</a>\n<img src="b.png">\n<script>const s = \'<img src="built-in-js.png">\';</script>\n<script src="c.js"></script>';
  assert.deepEqual(linkTargets('x.html', html).map((l) => l.target), ['a.html', 'b.png', 'c.js']);
});

test('test files are the *.test.js files of a folder', () => {
  const mine = testFiles(__dirname).map((f) => path.basename(f));
  assert.ok(mine.includes('preflight.test.js') && mine.includes('crossword.test.js'));
  assert.ok(mine.every((f) => f.endsWith('.test.js')));
});
