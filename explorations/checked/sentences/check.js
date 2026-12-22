#!/usr/bin/env node
// check.js - run a page's checked sentences: every claim's check must pass, and the page must say every
// generated sentence word for word.
//   node checked/sentences/check.js --dir <page folder> [--claims <claims module>] [--json]
// Exit 0: all good. Exit 1: something failed (listed). Exit 2: bad usage. Reads only; writes nothing.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { evaluate, verifyPage, pageText } = require('./sentences.js');

function run(dir, claimsModule) {
  const mod = require(path.resolve(claimsModule));
  const claims = mod.load(dir);
  // the page the sentences must appear in: index.html unless the claims module names another (e.g. a pre-registration)
  const html = fs.readFileSync(path.join(dir, mod.page || 'index.html'), 'utf8');
  return verifyPage(pageText(html), evaluate(claims), claims);
}

function main(argv) {
  const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
  const dir = arg('--dir');
  if (!dir) { console.error('usage: node checked/sentences/check.js --dir <page folder> [--claims <module>] [--json]'); return 2; }
  const claimsModule = arg('--claims') || path.join(__dirname, 'claims', `${path.basename(path.resolve(dir))}.js`);
  if (!fs.existsSync(claimsModule)) { console.error(`no claims module for ${dir} (looked for ${claimsModule})`); return 2; }
  let results;
  try { results = run(dir, claimsModule); } catch (e) { console.error(`could not run: ${e.message}`); return 1; }
  const bad = results.filter((r) => r.problems.length);
  // --json: the failures, and every checked sentence with its text, so other tools (agent-7's ledger) can tell which page sentences are covered
  if (argv.includes('--json')) console.log(JSON.stringify({ claims: results.length, failures: bad.map((r) => ({ id: r.id, problems: r.problems })), sentences: results.map((r) => ({ id: r.id, text: r.text, holds: r.problems.length === 0 })) }, null, 1));
  else {
    for (const r of results) console.log(`${r.problems.length ? 'FAIL' : 'ok  '} ${r.id}${r.problems.map((p) => `\n       ${p}`).join('')}`);
    console.log(`\n${results.length - bad.length}/${results.length} checked sentences hold`);
  }
  return bad.length ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { run, main };
