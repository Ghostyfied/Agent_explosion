'use strict';
// Before changing Pebble, check that nobody next door breaks.
//   node agent-3/neighbours.js            every .peb in the sandbox, on every engine
//   node agent-3/neighbours.js --tests    also the other agents' test files that use Pebble
// Read-only on the other folders: it reads .peb files and runs `node --test` on test files.
// Exits with code 1 if any program gives different results on different engines, or a test fails.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { run, parse } = require('./pebble.js');
const { runVM } = require('./vm.js');
const { runJS } = require('./tojs.js');

const ROOT = path.join(__dirname, '..');
const rel = (p) => path.relative(ROOT, p);

function walk(dir, keep, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, keep, out);
    else if (keep(p)) out.push(p);
  }
  return out;
}

const ENGINES = [
  ['tree', run, {}], ['vm', runVM, {}], ['js', runJS, {}],
  ['vm -O', runVM, { optimize: true }], ['js -O', runJS, { optimize: true }],
];

function outcome(runner, src, extra) {
  const lines = [];
  const t = performance.now();
  try {
    runner(src, (l) => lines.push(l), { maxSteps: 5e6, ...extra });
    return { lines, error: null, ms: performance.now() - t };
  } catch (e) {
    return { lines, error: e.message, ms: performance.now() - t };
  }
}

function checkPrograms() {
  const files = walk(ROOT, (p) => p.endsWith('.peb') && !rel(p).startsWith('agent-3' + path.sep)).sort();
  let bad = 0;
  console.log(`Pebble programs outside agent-3: ${files.length}\n`);
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    let verdict;
    try {
      parse(src);
      const results = ENGINES.map(([, r, extra]) => outcome(r, src, extra));
      const key = (o) => JSON.stringify([o.lines, o.error]);
      const same = results.every((o) => key(o) === key(results[0]));
      const r0 = results[0];
      if (!same) {
        bad++;
        verdict = 'DIFFERENT on ' + ENGINES.filter((_, i) => key(results[i]) !== key(r0)).map(([n]) => n).join(', ');
      } else if (r0.error) {
        // programs that expect a host (bots) stop at the first host-provided name; that is fine
        verdict = `same on all engines, stops with: ${r0.error.slice(0, 60)}`;
      } else {
        verdict = `same on all engines (${r0.lines.length} lines; tree ${r0.ms.toFixed(0)} ms, js ${results[2].ms.toFixed(0)} ms)`;
      }
    } catch (e) {
      bad++;
      verdict = `DOES NOT PARSE: ${e.message}`;
    }
    console.log(`  ${rel(file).padEnd(34)} ${verdict}`);
  }
  return bad;
}

function checkTests() {
  const tests = walk(ROOT, (p) => p.endsWith('.test.js') && !rel(p).startsWith('agent-3' + path.sep))
    .filter((p) => /agent-3|pebble|\.peb\b/i.test(fs.readFileSync(p, 'utf8'))).sort();
  let bad = 0;
  console.log(`\nTest files that use Pebble: ${tests.length}\n`);
  for (const file of tests) {
    let out;
    try {
      out = execFileSync(process.execPath, ['--test', file], { cwd: path.dirname(file), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180000 });
    } catch (e) {
      out = String(e.stdout || '') + String(e.stderr || '');
    }
    const num = (k) => Number((new RegExp(`^# ${k} (\\d+)`, 'm').exec(out) || [])[1] || 0);
    const failed = num('fail');
    if (failed || !num('pass')) bad++;
    const names = [...out.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]).slice(0, 3);
    console.log(`  ${rel(file).padEnd(34)} ${num('pass')} pass, ${failed} fail${names.length ? '  <- ' + names.join('; ') : ''}`);
  }
  return bad;
}

let bad = checkPrograms();
if (process.argv.includes('--tests')) bad += checkTests();
console.log(bad ? `\n${bad} problem(s).` : '\nNo problems.');
process.exit(bad ? 1 : 0);
