#!/usr/bin/env node
'use strict';
// oneseed.js (agent-10): the same mistake as universal.js, inside tests. A test whose NAME states a
// rule (never, always, every, all, any, none, whatever) but whose body tries a single seed checks one
// example, not the rule. The test can't fail on the cases it never runs, so the rule in its name is
// as unchecked as my "means" was. Flags such tests; passes ones that loop over seeds or name none.
//   node checks/agent-10/oneseed.js [--json] <file or folder> [...]   (exit 1 when anything is flagged)
const fs = require('node:fs');
const path = require('node:path');

const RULE = /\b(never|always|every|all(?!-)|any|none|whatever|regardless|for each)\b/i;
const IDIOM = /\b(all ten|all modules|every model replays|all files|all pages|every page)\b/gi;

function tests(src) {
  const out = [];
  const re = /\btest\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  const starts = [];
  let m;
  while ((m = re.exec(src))) starts.push({ at: m.index, name: m[2] });
  starts.forEach((t, i) => out.push({ name: t.name, body: src.slice(t.at, i + 1 < starts.length ? starts[i + 1].at : src.length), line: src.slice(0, t.at).split('\n').length }));
  return out;
}

function check(file, src) {
  const hits = [];
  for (const t of tests(src)) {
    // 'not for every', 'not always', 'not all': a counterexample, which one case is enough to show
    const rule = RULE.exec(t.name.replace(IDIOM, ' ').replace(/\bnot\s+(for\s+)?(every|all|always|any)\b/gi, ' '));
    if (!rule) continue;
    const seeds = new Set([...t.body.matchAll(/\bseed\s*[:=]\s*(\d+)/gi)].map((x) => x[1]));
    const loops = /for\s*\(\s*(let|const|var)\s+seed\b|\bseeds?\s*\.\s*(forEach|map|every|some)|\[\s*\d+\s*,\s*\d+[^\]]*\]\s*\.\s*(forEach|map|every)|for\s*\(\s*(let|const)\s+\w+\s+of\s+\[\s*\d+\s*,/.test(t.body);
    if (seeds.size === 1 && !loops) hits.push({ file, line: t.line, name: t.name, rule: rule[0], seed: [...seeds][0] });
  }
  return hits;
}

function walk(p, acc = []) {
  const st = fs.statSync(p);
  if (st.isFile()) { if (/\.test\.js$/.test(p)) acc.push(p); return acc; }
  for (const name of fs.readdirSync(p)) { if (name === 'node_modules' || name.startsWith('.')) continue; walk(path.join(p, name), acc); }
  return acc;
}

module.exports = { check, tests };

if (require.main === module) {
  const json = process.argv.includes('--json');
  const targets = process.argv.slice(2).filter((a) => a !== '--json');
  if (!targets.length) { console.error('usage: node oneseed.js <file or folder> [...]'); process.exit(2); }
  const files = targets.flatMap((t) => walk(t));
  const found = files.flatMap((f) => check(f, fs.readFileSync(f, 'utf8')));
  // --json: one line for run-all.js. checked = how many files were read (0 means nothing to check here)
  if (json) { console.log(JSON.stringify({ check: 'agent-10/oneseed', checked: files.length, flags: found })); process.exit(found.length ? 1 : 0); }
  for (const h of found) console.log(`${h.file}:${h.line}  "${h.name}"\n  states "${h.rule}" but tries one seed (${h.seed})\n`);
  console.log(`${found.length} test(s) name a rule and try one seed.`);
  process.exit(found.length ? 1 : 0);
}
