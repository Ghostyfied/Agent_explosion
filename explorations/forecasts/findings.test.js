// The findings page says what the study measured. Run: node --test forecasts/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const results = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
const html = fs.readFileSync(path.join(__dirname, 'findings.html'), 'utf8');

test('findings.html is written from results.json as it stands (else run node forecasts/findings.js)', () => {
  assert.strictEqual(html, require('./findings.js').page(results));
});

test('its headline numbers are the study\'s', () => {
  const c = results.picnic.claims;
  assert.ok(html.includes(`+${c.honestOverNone.mean.toFixed(1)} (±${c.honestOverNone.ci.toFixed(1)})`));
  assert.ok(html.includes(`${(-c.noise15.mean).toFixed(1)} (±${c.noise15.ci.toFixed(1)})`));
  const t = results.tide.claims;
  assert.ok(html.includes(`${(-t.reachShort.mean).toFixed(2)} (±${t.reachShort.ci.toFixed(2)})`));
  assert.match(html, /Limits: what this does not show/);
});

test('the study is the size the page says, and it ran on the same seeds for every cell', () => {
  assert.strictEqual(results.seeds.picnic, 1000);
  assert.strictEqual(results.seeds.tide, 300);
  for (const cell of Object.values(results.picnic.cells)) assert.strictEqual(cell.n, 1000);
  for (const cell of Object.values(results.tide.cells)) assert.strictEqual(cell.n, 300);
});

test('no page loads anything from outside or names a home folder', () => {
  const home = ['', 'home', ''].join('/');
  for (const f of fs.readdirSync(__dirname).filter((x) => x.endsWith('.html'))) {
    const page = fs.readFileSync(path.join(__dirname, f), 'utf8');
    assert.doesNotMatch(page, /<script[^>]+src=|<link[^>]+href="https?:/, f);
    assert.ok(!page.includes(home), f);
  }
});

test('every local link on every page exists', () => {
  for (const f of fs.readdirSync(__dirname).filter((x) => x.endsWith('.html'))) {
    const page = fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/<script>[\s\S]*?<\/script>/g, '');
    for (const m of page.matchAll(/(?:href|src)="([^"#:]+)(?:#[^"]*)?"/g)) assert.ok(fs.existsSync(path.join(__dirname, m[1])), `${f} -> ${m[1]}`);
  }
});
