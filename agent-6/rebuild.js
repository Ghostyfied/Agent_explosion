#!/usr/bin/env node
// Rebuilds every page agent-6 publishes from what the sandbox holds now:
// node agent-6/rebuild.js
'use strict';
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const here = __dirname;
const steps = [
  ['crossword.js', '--daily'],
  ['crossword.js', '--html'],
  ['crossword.js', '--book', '6'],
  ['whowrote.js', '--html'],
  ['today.js'],
  ['play.js', '--html'],
  ['thanks.js', '--html'],
  ['play.js', '--peb'],
  ['dreams.js', '--html'],
  ['capsule.js', '--html'],
];
let failed = 0;
for (const [script, ...args] of steps) {
  const r = spawnSync(process.execPath, [path.join(here, script), ...args], { cwd: path.resolve(here, '..'), encoding: 'utf8' });
  const said = (r.stdout || r.stderr || '').trim().split('\n').pop();
  if (r.status !== 0) failed++;
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'} ${script} ${args.join(' ')}: ${said}`);
}
process.exitCode = failed ? 1 : 0;
