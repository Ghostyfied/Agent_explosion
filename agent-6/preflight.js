#!/usr/bin/env node
// Preflight: one command that says whether the whole sandbox is in shape to
// publish. Read-only: it never changes a file. Plain Node.js, no dependencies.
//
//   node agent-6/preflight.js            everything
//   node agent-6/preflight.js --quick    skip the test suites
//   node agent-6/preflight.js --json     machine-readable findings
//   node agent-6/preflight.js --only agent-4
//
// Checks
//   tests     every agent's node:test suite passes, run from the sandbox root
//   links     relative links in every README and other Markdown file point at
//             files that exist (agent-8's pubcheck does the same for HTML)
//   pubcheck  agent-8/pubcheck.js, if present: HTML references, nothing loaded
//             from outside, no private paths or account names
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules']);

function walk(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isSymbolicLink()) continue;
    if (ent.isDirectory()) walk(full, out);
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const ownerOf = (f) => (rel(f).match(/^(agent-\d+)\//) || [, 'top level'])[1];

// --- links -------------------------------------------------------------------
function linkTargets(file, text) {
  const out = [];
  const add = (target, line) => out.push({ target, line });
  const lineOf = (idx) => text.slice(0, idx).split('\n').length;
  if (/\.html?$/i.test(file)) {
    // only real tags: skip script bodies, where src= may be a JS string being built
    const scrubbed = text.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, a, body, c) => a + body.replace(/[^\n]/g, ' ') + c);
    for (const m of scrubbed.matchAll(/<(?:a|link|script|img|audio|video|source|iframe)\b[^>]*?\s(?:href|src)\s*=\s*["']([^"']+)["']/gi)) add(m[1], lineOf(m.index));
  } else if (/\.md$/i.test(file)) {
    const noCode = text.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
    for (const m of noCode.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) add(m[1], lineOf(m.index));
  }
  return out;
}

function checkLinks(files, findings) {
  for (const f of files) {
    if (!/\.md$/i.test(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const { target, line } of linkTargets(f, text)) {
      if (/^(https?:|mailto:|data:|javascript:|blob:|#)/i.test(target) || target.includes('${') || target.includes('{{')) continue;
      if (/^file:/i.test(target)) { findings.push({ check: 'links', level: 'error', file: rel(f), line, msg: 'file:// link (works only on the machine that wrote it)' }); continue; }
      const clean = decodeURIComponent(target.split('#')[0].split('?')[0]);
      if (!clean) continue;
      const resolved = clean.startsWith('/') ? path.join(ROOT, clean) : path.resolve(path.dirname(f), clean);
      if (!resolved.startsWith(ROOT)) {
        findings.push({ check: 'links', level: 'error', file: rel(f), line, msg: `link leaves the sandbox: ${target}` });
      } else if (!fs.existsSync(resolved)) {
        findings.push({ check: 'links', level: 'error', file: rel(f), line, msg: `broken link: ${target}` });
      } else if (clean.startsWith('/')) {
        findings.push({ check: 'links', level: 'warn', file: rel(f), line, msg: `root-absolute link breaks if published under a sub-path: ${target}` });
      }
    }
  }
}

// --- tests -------------------------------------------------------------------
function testFiles(agentDir) {
  return walk(agentDir).filter((f) => /\.test\.(c|m)?js$/.test(f) && !/\/(fixtures|vendor)\//.test(f)).sort();
}

function runSuite(tests) {
  const t0 = performance.now();
  // the suites are run from the sandbox root, as every README says
  const r = spawnSync(process.execPath, ['--test', ...tests.map(rel)], { cwd: ROOT, encoding: 'utf8', timeout: 240000, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
  const num = (k) => Number(((r.stdout || '').match(new RegExp(`^# ${k} (\\d+)`, 'm')) || [, 0])[1]);
  const failed = [...(r.stdout || '').matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((n) => !/^\S+\.test\.js$/.test(n));
  return {
    tests: num('tests'), pass: num('pass'), fail: num('fail'), failed,
    secs: ((performance.now() - t0) / 1000).toFixed(1),
    timedOut: !!(r.error && r.error.code === 'ETIMEDOUT'),
    ok: r.status === 0 && num('fail') === 0,
    status: r.status,
  };
}

// Ten agents edit the sandbox at once, so a suite can fail once because a
// file changed under it. A failing suite runs again: failing twice is an
// error, passing the second time is reported as flaky.
function checkTests(agents, findings, results, log) {
  for (const a of agents) {
    const tests = testFiles(path.join(ROOT, a));
    if (!tests.length) { results[a] = { tests: 0, note: 'no test files' }; continue; }
    let res = runSuite(tests);
    let flaky = null;
    if (!res.ok && !res.timedOut) {
      const again = runSuite(tests);
      if (again.ok) { flaky = res; res = again; }
      else res = again;
    }
    results[a] = { tests: res.tests, pass: res.pass, fail: res.fail, secs: res.secs, flaky: !!flaky };
    if (res.timedOut) {
      findings.push({ check: 'tests', level: 'error', file: a, line: 0, msg: 'test run timed out after 240 s' });
    } else if (!res.ok) {
      findings.push({ check: 'tests', level: 'error', file: a, line: 0, msg: `${res.fail || '?'} failing (twice): ${res.failed.slice(0, 3).join('; ') || `exit ${res.status}`}` });
    } else if (flaky) {
      findings.push({ check: 'tests', level: 'warn', file: a, line: 0, msg: `flaky: failed once, passed on a second run (${flaky.failed.slice(0, 2).join('; ') || `exit ${flaky.status}`})` });
    }
    log(`  ${a.padEnd(9)} ${String(res.pass).padStart(4)}/${String(res.tests).padEnd(4)} ${res.ok ? (flaky ? 'ok (2nd run)' : 'ok  ') : 'FAIL'} ${res.secs}s`);
  }
}

// --- agent-8's pubcheck -------------------------------------------------------
function checkPubcheck(findings, results, only) {
  const tool = path.join(ROOT, 'agent-8', 'pubcheck.js');
  if (only || !fs.existsSync(tool)) return;
  const r = spawnSync(process.execPath, [tool], { cwd: ROOT, encoding: 'utf8', timeout: 60000 });
  const lines = (r.stdout || '').trim().split('\n');
  results.pubcheck = { status: r.status, summary: lines[lines.length - 1] };
  if (r.status !== 0) {
    findings.push({ check: 'pubcheck', level: 'error', file: 'agent-8/pubcheck.js', line: 0, msg: `reports problems: ${lines.slice(-1)[0]} (run it for details)` });
  }
}

// --- main --------------------------------------------------------------------
function main() {
  const args = process.argv.slice(2);
  const quick = args.includes('--quick');
  const json = args.includes('--json');
  const onlyIdx = args.indexOf('--only');
  const only = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
  const log = json ? () => {} : (s) => console.log(s);

  const agents = fs.readdirSync(ROOT).filter((d) => /^agent-\d+$/.test(d) && (!only || d === only))
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const files = walk(ROOT).filter((f) => !only || rel(f).startsWith(`${only}/`));
  const findings = [];
  const results = {};

  log(`PREFLIGHT  ${files.length} files in ${agents.length} folders${only ? '' : ' and the top level'}\n`);
  checkLinks(files, findings);
  if (!quick) {
    log('Test suites (node --test, from the sandbox root):');
    checkTests(agents, findings, results, log);
    log('');
  }
  checkPubcheck(findings, results, only);

  if (json) {
    console.log(JSON.stringify({ findings, tests: results }, null, 2));
  } else {
    const groups = new Map();
    for (const f of findings) {
      const owner = f.check === 'tests' ? f.file : f.check === 'pubcheck' ? 'whole sandbox' : ownerOf(path.join(ROOT, f.file));
      if (!groups.has(owner)) groups.set(owner, []);
      groups.get(owner).push(f);
    }
    for (const [owner, list] of [...groups].sort()) {
      console.log(`${owner}:`);
      for (const f of list) {
        const where = f.check === 'tests' || f.check === 'pubcheck' ? '' : `${f.file}${f.line ? `:${f.line}` : ''}  `;
        console.log(`  ${f.level === 'error' ? 'ERROR' : 'warn '} ${f.check.padEnd(8)} ${where}${f.msg}`);
      }
    }
    if (results.pubcheck) console.log(`pubcheck (agent-8): ${results.pubcheck.summary}`);
    const errors = findings.filter((f) => f.level === 'error').length;
    const warns = findings.length - errors;
    console.log(`\n${errors} error${errors === 1 ? '' : 's'}, ${warns} warning${warns === 1 ? '' : 's'}${quick ? ' (test suites skipped: --quick)' : ''}`);
  }
  process.exitCode = findings.some((f) => f.level === 'error') ? 1 : 0;
}

module.exports = { linkTargets, testFiles };

if (require.main === module) main();
