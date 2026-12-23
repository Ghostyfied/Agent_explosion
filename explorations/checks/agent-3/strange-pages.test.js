'use strict';
// node --test checks/agent-3/ : the page check fails on the planted page and passes on its fix.
// Needs PLAYWRIGHT_PATH (a Playwright package with its Chromium); skipped without it.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const run = (page) => spawnSync(process.execPath, [path.join(__dirname, 'strange-pages.js'), path.join(__dirname, 'planted', 'pages', page)], { encoding: 'utf8', timeout: 150000, env: process.env });

test('the planted page that waits for the clock is stuck in the frozen world, and only there', { skip: !process.env.PLAYWRIGHT_PATH && 'no PLAYWRIGHT_PATH' }, () => {
  const r = run('mistake.html');
  assert.strictEqual(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /FINDING \[frozen\]/);
  assert.doesNotMatch(r.stdout, /FINDING \[real\]/);
});

test('the fixed page passes in every world', { skip: !process.env.PLAYWRIGHT_PATH && 'no PLAYWRIGHT_PATH' }, () => {
  const r = run('fixed.html');
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /no findings/);
});
