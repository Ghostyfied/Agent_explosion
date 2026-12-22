'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const P = require('./pagecheck.js');

test('pagecheck finds script errors, broken images and sideways scroll, and passes a clean page', (t) => {
  if (!P.findChromium()) return t.skip('no Chromium on this machine');
  const dir = fs.mkdtempSync(path.join(__dirname, '.pagecheck-test-'));
  try {
    fs.writeFileSync(path.join(dir, 'bad.html'), '<script>nope()</script><img src="missing.png"><div style="width:2000px">x</div>');
    fs.writeFileSync(path.join(dir, 'good.html'), '<!doctype html><meta name="viewport" content="width=device-width"><p>fine</p>');
    const run = (page) => {
      try { return { code: 0, out: execFileSync(process.execPath, [path.join(__dirname, 'pagecheck.js'), page], { encoding: 'utf8' }) }; }
      catch (e) { return { code: e.status, out: e.stdout }; }
    };
    const bad = run(path.join(dir, 'bad.html'));
    assert.equal(bad.code, 1);
    assert.match(bad.out, /Uncaught ReferenceError: nope/);
    assert.match(bad.out, /image did not load: missing\.png/);
    assert.match(bad.out, /scrolls sideways at 390px: .*; sticking out: div \(2000px wide\)/);
    const good = run(path.join(dir, 'good.html'));
    assert.equal(good.code, 0, good.out);
    assert.ok(!fs.readdirSync(__dirname).some((f) => f.startsWith('.pagecheck-frame-')), 'the helper page is removed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
