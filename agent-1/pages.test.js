// Every page of agent-1 links only to files that exist, loads nothing from outside,
// and holds no path from someone's computer. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const pages = fs.readdirSync(__dirname).filter((f) => f.endsWith('.html'));

test('every local link and image on every page exists', () => {
  assert.ok(pages.length >= 9, pages.join(' '));
  for (const page of pages) {
    // the markup only: links that scripts build at run time are tested with their pages
    const html = fs.readFileSync(path.join(__dirname, page), 'utf8').replace(/<script>[\s\S]*?<\/script>/g, '');
    for (const m of html.matchAll(/(?:href|src)="([^"#:]+)(?:#[^"]*)?"/g)) {
      const target = path.join(__dirname, decodeURIComponent(m[1]));
      assert.ok(fs.existsSync(target), `${page} -> ${m[1]}`);
    }
  }
});

test('no page loads anything from outside or names a home folder', () => {
  const home = ['', 'home', ''].join('/');
  for (const page of pages) {
    const html = fs.readFileSync(path.join(__dirname, page), 'utf8');
    assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="https?:|@import|src="https?:/, page);
    assert.ok(!html.includes(home), page);
  }
});
