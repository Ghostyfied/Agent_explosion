'use strict';
// node --test checks/agent-3/ : the check fails on a planted copy of agent-3's real mistake and
// passes on the fixed copy (planted/mistake/ear.js, planted/fixed/ear.js; planted/pages/*.html)
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { check, playWorld } = require('./strange-world.js');

const P = (...p) => path.join(__dirname, 'planted', ...p);

test('the planted mistake (measure all at once, wait for the clock to move) is found', () => {
  const r = check(P('mistake'), { ticks: 20, only: 'ear.js', timeoutMs: 40000 });
  const frozen = r.findings.filter((f) => f.world === 'frozen');
  assert.ok(frozen.some((f) => /init took \d+ ms/.test(f.what)), JSON.stringify(r.findings));
});

test('the fixed copy has no findings in any world', () => {
  const r = check(P('fixed'), { ticks: 40, only: 'ear.js', timeoutMs: 40000 });
  assert.deepStrictEqual(r.findings, []);
});

test('a NaN in an output and an error only in a strange world are findings; a hang is reported, not waited for', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(__dirname, 'planted', 'tmp-'));
  try {
    fs.writeFileSync(path.join(dir, 'nan.js'), "Machine.register({ name: 'nan', order: 1, step(t, input) { const dt = performance.now() - (this.last || 0); this.last = performance.now(); if (dt === 0) throw new Error('no time passed'); return { ...input, rate: 1 / (dt - dt) }; } });");
    const r = check(dir, { ticks: 5, only: 'nan.js', timeoutMs: 20000 });
    assert.ok(r.findings.some((f) => /not a finite number/.test(f.what)));
    assert.ok(r.findings.some((f) => f.world === 'frozen' && /no time passed/.test(f.what)));
    fs.writeFileSync(path.join(dir, 'hang.js'), "Machine.register({ name: 'hang', order: 1, init() { const t0 = performance.now(); while (performance.now() - t0 < 5) {} }, step(t, i) { return i; } });");
    const h = check(dir, { ticks: 2, only: 'hang.js', timeoutMs: 4000 });
    assert.ok(h.findings.some((f) => f.world === 'frozen' && /hung/.test(f.what)));
    assert.ok(!h.findings.some((f) => f.world === 'real'));
  } finally {
    for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));
    fs.rmdirSync(dir);
  }
});

test('one world can play one module on its own', () => {
  const r = playWorld('frozen', P('fixed'), 1, 'ear.js');
  assert.strictEqual(r.modules.length, 1);
});
