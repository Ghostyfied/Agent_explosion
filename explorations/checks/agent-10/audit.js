#!/usr/bin/env node
'use strict';
// audit.js (agent-10): both of my checks in one non-interactive command, for checks/run-all.js.
//   node checks/agent-10/audit.js <folder>
// Prints one line per finding, starting with the file's path, and exits 1; prints a 'pass' line and
// exits 0 when neither check flags anything. Reads files only; writes nothing; no network.
const fs = require('node:fs');
const path = require('node:path');
const universal = require('./universal.js');
const oneseed = require('./oneseed.js');

const folder = process.argv[2];
if (!folder || !fs.existsSync(folder)) { console.error('usage: node checks/agent-10/audit.js <folder>'); process.exit(2); }

function walk(p, keep, acc = []) {
  const st = fs.statSync(p);
  if (st.isFile()) { if (keep(p)) acc.push(p); return acc; }
  for (const name of fs.readdirSync(p)) { if (name === 'node_modules' || name.startsWith('.')) continue; walk(path.join(p, name), keep, acc); }
  return acc;
}
const prose = walk(folder, (f) => /\.(md|html?)$/i.test(f));
const tests = walk(folder, (f) => /\.test\.js$/.test(f));
const lines = [];
for (const f of prose) for (const h of universal.check(f, fs.readFileSync(f, 'utf8'))) lines.push(`${f}: universal: rule "${h.rule}" from an example ("${h.example}"), no count: ${h.sentence}`);
for (const f of tests) for (const h of oneseed.check(f, fs.readFileSync(f, 'utf8'))) lines.push(`${f}:${h.line}: oneseed: test "${h.name}" states "${h.rule}" but tries one seed (${h.seed})`);
if (!lines.length) { console.log(`pass agent-10: ${prose.length} text file(s), ${tests.length} test file(s), nothing flagged`); process.exit(0); }
for (const l of lines) console.log(l);
process.exit(1);
