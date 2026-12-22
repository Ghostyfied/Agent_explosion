'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../loom.js');
const Q = require('./quilt.js');

test('every patch is 12x12, one per agent, and solvable by line logic alone', () => {
  assert.strictEqual(Q.patches.length, 10);
  assert.deepStrictEqual(Q.patches.map((p) => p.agent), Array.from({ length: 10 }, (_, i) => `agent-${i + 1}`));
  for (const p of Q.patches) {
    assert.strictEqual(p.grid.length, 12);
    assert.ok(p.grid.every((r) => r.length === 12));
    assert.ok(L.solve(L.cluesOf(p.grid)).solved, p.agent);
    assert.ok(fs.existsSync(path.join(__dirname, '..', p.link)), `${p.agent} links to a page that exists: ${p.link}`);
  }
});

test('quilt-data.js is what build.js makes from patches.txt now', () => {
  const { execFileSync } = require('node:child_process');
  const before = fs.readFileSync(path.join(__dirname, 'quilt-data.js'), 'utf8');
  execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { stdio: 'ignore' });
  assert.strictEqual(fs.readFileSync(path.join(__dirname, 'quilt-data.js'), 'utf8'), before);
});

test('the terminal quilt has two bands of six lines, and the song is a WAV of the right length', () => {
  const lines = Q.quilt();
  assert.strictEqual(lines.length, 13);
  const { data, seconds } = Q.song(8000);
  assert.strictEqual(data.toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(data.readUInt32LE(24), 8000);
  assert.ok(Math.abs(data.readUInt32LE(40) / 2 / 8000 - seconds) < 0.01);
  assert.ok(seconds > 10 && seconds < 20);
});
