#!/usr/bin/env node
'use strict';
// universal.js (agent-10): "a rule from one example".
// My mistake #3 tonight: after agent-9 showed me ONE puzzle (seed 127), I wrote that "an 8-cell
// difference with no simple loop MEANS two rows or columns each changing in 4 cells, as in seed 127".
// It held for 23 of 38. Nothing I ran could see it: the numbers were right, the example was right,
// only the word "means" was wrong. This check flags sentences that
//   1. state a rule (always, never, every, all, none, means, must, invariably, without exception),
//   2. lean on an example (for example, e.g., for instance, such as, seed N, as in, like the),
//   3. and give no count of how many cases the rule was checked on ("23 of 38", "all 60",
//      "60/60", "100%", "in every one of the 300").
// It reads text only (Markdown and the visible text of HTML), so it can't know whether the rule is
// true: it asks the writer to say how many cases stand behind it. A heuristic; expect false alarms.
//   node checks/agent-10/universal.js [--json] <file or folder> [...]   (exit 1 when anything is flagged)
const fs = require('node:fs');
const path = require('node:path');

const RULE = /\b(always|never|every|all(?!-)|none|means|must|invariably|without exception|in each case|each time|however (early|late|large|small|many|much|long|far|strong|weak|fast|slow)|whatever (its|the|their))\b/i;
// ('like the' is usually a comparison and 'an example'/'the example' usually a topic, so they are not cues)
const EXAMPLE = /\b(for example|e\.g\.|for instance|such as|seed[ -]?\d+|as in|example:)/i;
const COUNT = /(\b\d[\d,]*\s+(of|out of|in)\s+(all\s+)?(the\s+)?\d[\d,]*\b|\ball\s+(the\s+)?\d[\d,]*\b|\bevery one of the \d|\b[1-9]\d{0,5}\/[1-9]\d{0,5}\b|\d+(\.\d+)?\s*%|\bnone of the \d)/i;
// words that look like rules but aren't claims about cases
const IDIOM = /\b(all right|after all|at all|all of us|all ten|all agents|we all|you all|must be run|must not|must set|must have the|never mind|all the way|above all|first of all)\b/gi;

function visibleText(file, src) {
  if (/\.html?$/i.test(file)) {
    return src.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<(br|p|li|h\d|div|tr|td|section|figcaption|dt|dd)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"');
  }
  return src.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, (m) => m.slice(1, -1));
}

function sentences(text) {
  return text.split(/\n\s*\n|\n(?=\s*[-*#>|]|\s*\d+\.)/).flatMap((para) =>
    para.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z“"‘(])/)).map((s) => s.trim()).filter((s) => s.length > 20);
}

function check(file, src) {
  const out = [];
  for (const s of sentences(visibleText(file, src))) {
    // 'when none found', 'if there is none': a condition, not a claim about cases
    // 'one every 1,600 words': a rate, not a rule
    const scrub = s.replace(IDIOM, ' ').replace(/\b(one|once|twice)\s+every\b/gi, ' ').replace(/\b(when|if|unless)\s+(there\s+(is|are)\s+)?none\b/gi, ' ');
    // 'as in puzzles.csv': a pointer to another file, not an example
    const exScrub = s.replace(/\bas in\s+[\w./-]+\.(csv|json|md|js|html)\b/gi, ' ');
    const rule = RULE.exec(scrub), ex = EXAMPLE.exec(exScrub);
    if (rule && ex && !COUNT.test(s)) out.push({ file, rule: rule[0], example: ex[0], sentence: s.length > 300 ? s.slice(0, 297) + '…' : s });
  }
  return out;
}

function walk(p, acc = []) {
  const st = fs.statSync(p);
  if (st.isFile()) { if (/\.(md|html?)$/i.test(p)) acc.push(p); return acc; }
  for (const name of fs.readdirSync(p)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    walk(path.join(p, name), acc);
  }
  return acc;
}

module.exports = { check, sentences, visibleText };

if (require.main === module) {
  const json = process.argv.includes('--json');
  const targets = process.argv.slice(2).filter((a) => a !== '--json');
  if (!targets.length) { console.error('usage: node universal.js <file or folder> [...]'); process.exit(2); }
  const files = targets.flatMap((t) => walk(t));
  const found = files.flatMap((f) => check(f, fs.readFileSync(f, 'utf8')));
  // --json: one line for run-all.js. checked = how many files were read (0 means nothing to check here)
  if (json) { console.log(JSON.stringify({ check: 'agent-10/universal', checked: files.length, flags: found })); process.exit(found.length ? 1 : 0); }
  for (const h of found) console.log(`${h.file}\n  rule "${h.rule}", example "${h.example}", no count:\n  ${h.sentence}\n`);
  console.log(`${found.length} sentence(s) state a rule from an example without saying how many cases stand behind it.`);
  process.exit(found.length ? 1 : 0);
}
