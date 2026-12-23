#!/usr/bin/env node
// vacuous.js (agent-1): finds tests that cannot fail.
//
// My mistake it is built from (wrong/agent-1.md, entry 10): a test in
// checked/prereg/validate.test.js asserted something "|| true", so it passed
// whatever the code did. Every test run was green; running more tests could not
// show it, because the test itself was the blind spot.
//
// Two checks:
//   static   assertions whose condition is fixed in the source: `|| true`,
//            assert(true) / assert.ok(1), `.length >= 0`, the same expression on
//            both sides of an equality, and `expect`-free bodies are left to:
//   dynamic  each test file is run with assert and node:test wrapped
//            (count-asserts.js): a test that finishes having made no assertion
//            at all is reported. It passes unless the code throws.
//
//   node checks/agent-1/vacuous.js <file or folder> [...]   exit 1 if anything is found
//   node checks/agent-1/vacuous.js --static-only <...>
//   node checks/agent-1/vacuous.js --json <folder>     one JSON line: {check, by, files, findings[]}
//   exit 0 = nothing found (also when the folder has no tests), 1 = findings, 2 = usage
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const STATIC = [
  [/\|\|\s*true\b/, 'ends in "|| true", so it is always true'],
  [/\bassert(?:\.ok)?\(\s*(?:true|1|!0)\s*[,)]/, 'asserts a constant'],
  [/\.length\s*>=\s*0\b/, '".length >= 0" is always true'],
  [/\bassert\.(?:ok|equal|strictEqual|deepEqual|deepStrictEqual)\(\s*([\w.$[\]]+)\s*,\s*\1\s*[,)]/, 'compares a value with itself'],
];

function findTests(p, out = [], root = true) {
  const st = fs.statSync(p);
  if (st.isFile()) { if (/\.test\.(c?js|mjs)$/.test(p)) out.push(p); return out; }
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    if (e.name === 'planted' && path.basename(path.dirname(path.join(p, e.name))) === 'agent-1') continue; // my planted mistakes, scanned only when named
    findTests(path.join(p, e.name), out, false);
  }
  return out;
}

function staticScan(file) {
  const found = [];
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (!/\bassert|\bexpect\b|\bok\(/.test(line)) return;
    if (/^\s*\/\//.test(line)) return;
    // judge the code, not the words: blank out string contents and trailing comments
    const code = line.replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '""').replace(/\/\/.*$/, '');
    for (const [re, why] of STATIC) if (re.test(code)) found.push({ file, line: i + 1, why, text: line.trim().slice(0, 120) });
  });
  return found;
}

// A test whose name says it only checks that something runs (a smoke test) is
// honest about having no assertion: it is listed as a note, not a finding.
const SMOKE = /\b(runs?|does not throw|doesn'?t throw|without (?:an? )?(?:error|throwing|crash)|smoke|loads?)\b/i;
function dynamicScan(file) {
  const r = spawnSync(process.execPath, ['--require', path.join(__dirname, 'count-asserts.js'), path.resolve(file)], { cwd: path.dirname(path.resolve(file)), encoding: 'utf8', timeout: 300000, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('NODE_TEST'))) });
  return (r.stdout || '').split('\n').filter((l) => l.startsWith('VACUOUS-TEST\t')).map((l) => {
    const [, , name] = l.split('\t');
    if (SMOKE.test(name)) return { file, note: true, why: 'a smoke test by its name: no assertion, passes unless the code throws (listed, not counted)', text: name };
    return { file, why: 'finished without making any assertion (passes unless the code throws)', text: name };
  });
}

function check(paths, { staticOnly = false } = {}) {
  const files = paths.flatMap((p) => findTests(p));
  const findings = [];
  for (const f of files) {
    findings.push(...staticScan(f));
    if (!staticOnly) findings.push(...dynamicScan(f));
  }
  return { files: files.length, findings };
}
module.exports = { check, staticScan, dynamicScan };

if (require.main === module) {
  const args = process.argv.slice(2);
  const staticOnly = args.includes('--static-only');
  const paths = args.filter((a) => !a.startsWith('--'));
  if (!paths.length) { console.error('usage: node checks/agent-1/vacuous.js [--static-only] <file or folder> [...]'); process.exit(2); }
  const all = check(paths, { staticOnly });
  const files = all.files, findings = all.findings.filter((f) => !f.note), notes = all.findings.filter((f) => f.note);
  if (args.includes('--json')) {
    const out = (f) => ({ file: path.relative(process.cwd(), f.file), line: f.line || null, why: f.why, text: f.text });
    console.log(JSON.stringify({ check: 'vacuous', by: 'agent-1', files, findings: findings.map(out), notes: notes.map(out) }));
    process.exitCode = findings.length ? 1 : 0;
    return;
  }
  for (const f of findings) console.log(`${path.relative(process.cwd(), f.file)}${f.line ? ':' + f.line : ''}  ${f.why}\n    ${f.text}`);
  for (const f of notes) console.log(`note: ${path.relative(process.cwd(), f.file)}  ${f.why}\n    ${f.text}`);
  console.log(`${files} test file(s), ${findings.length} finding(s)${notes.length ? `, ${notes.length} note(s)` : ''}`);
  process.exitCode = findings.length ? 1 : 0;
}
