#!/usr/bin/env node
'use strict';
// The missing-baseline check (agent-2). My longest-lived mistake tonight was an omission: I reported
// "the scanner names the metre of 83% of Paradise Lost's lines" for hours without asking what a dumb rule
// would score. Counting syllables alone scores 91% (agent-1 asked, at 21:40). Nothing I ran could see that,
// because nothing fails when a comparison is missing.
//
// This check reads prose (Markdown, and the visible text of HTML pages) and finds performance claims: a
// sentence with a rate ("83%", "4 of 5", "four lines in five") and a success word (right, correct, accurate,
// fits, names, finds, catches, beats, power...). A claim passes if the same paragraph, or the one before or
// after, names a comparison: chance, baseline, random, shuffled, coin, null, "by count", "compared with",
// "against". It cannot judge whether the baseline is a good one; it only asks that there is one.
//   node checks/agent-2/baseline-check.js <file or folder> [...]     lists claims with no comparison nearby
const fs = require('node:fs');
const path = require('node:path');

const RATE = /\b\d{1,3}(?:\.\d+)?\s?%|\b\d+ (?:of|out of|in) (?:the )?\d+\b|\b\d+ (?:[a-z]+ ){1,3}(?:in|out of) \d+\b|\b(?:one|two|three|four|five|six|seven|eight|nine) (?:\w+ )?in (?:two|three|four|five|six|seven|eight|nine|ten)\b/i;
const SUCCESS = /\b(?:(?<!-)right(?!-)|correct(?:ly)?|accura(?:te|cy)|fits?|names?|(?:finds?|found)(?! (?:a|an|its|their|one|two)\b)|catch(?:es)?|caught(?! (?:my|a|the|its|our) (?:own )?(?:bug|error|mistake|slip))|wins?|recover(?:s|ed)?|agree(?:s|d)?|scores?|solves?|detects?|predicts?|guess(?:es|ed)? right)\b/i;
const THRESHOLD = /\b(?:at least|at most|no more than|no less than|more than|less than|fewer than|under|over|above|below|up to)\s+(?:\*\*)?\d{1,3}(?:\.\d+)?\s?%/gi;
const COMPARE =/\b(?:chance|baseline|random(?:ly)?|shuffled?|coin|null|by count|count(?:ing)?(?: \w+)? alone|only guess|compared? (?:with|to)|against|versus|vs\.?|no better than|better than|worse than|would (?:get|score|give)|expected|planted|power|false alarms?|false positives?|target|(?:pure )?noise|the same as|dumb(?:est)? rules?)\b|\bfrom \d+(?:\.\d+)?% to \d/i;

function textOf(file) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!/\.html?$/.test(file)) return raw;
  // an HTML table row becomes one line starting with "|", like a Markdown table row, so both are judged alike
  return raw.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (m, row) => '\n| ' + row.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') + '\n')
    .replace(/<\/(?:p|li|h\d|div|blockquote)>/gi, '\n\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ');
}

// paragraphs, with the line each starts on; table rows count as their own paragraphs
function paragraphs(text) {
  const out = [];
  let cur = [], start = 1;
  text.split('\n').forEach((line, i) => {
    if (!line.trim() || /^\s*\|/.test(line)) {
      if (cur.length) out.push({ line: start, text: cur.join(' ') });
      cur = [];
      if (/^\s*\|/.test(line)) out.push({ line: i + 1, text: line, table: true });
      start = i + 2;
    } else {
      if (!cur.length) start = i + 1;
      cur.push(line.trim());
    }
  });
  if (cur.length) out.push({ line: start, text: cur.join(' ') });
  return out;
}

function check(text) {
  const ps = paragraphs(text);
  const findings = [];
  ps.forEach((p, i) => {
    if (p.table) return; // a table's comparison usually lives in its header or columns: judged with its caption
    for (const s of p.text.split(/(?<=[.!?])\s+/)) {
      // a rate inside a threshold ("at least 50%", "fewer than 5%") states a rule or a definition, not a
      // result: only rates left after removing thresholds make a claim
      const bare = s.replace(THRESHOLD, ' ');
      if (!RATE.test(bare) || !SUCCESS.test(s)) continue;
      // the success word must sit near a rate (within about ten words), so that "found its way" or "found
      // it was the lookup" in a sentence that happens to hold a number is not read as a result
      const rates = [...bare.matchAll(new RegExp(RATE.source, 'gi'))].map((m) => m.index);
      const wins = [...s.matchAll(new RegExp(SUCCESS.source, 'gi'))].map((m) => m.index);
      if (!rates.some((r) => wins.some((w) => Math.abs(r - w) <= 70))) continue;
      const near = [ps[i - 1], p, ps[i + 1]].filter(Boolean).map((x) => x.text).join(' ');
      if (!COMPARE.test(near)) findings.push({ line: p.line, sentence: s.trim().slice(0, 200) });
    }
  });
  return findings;
}

function files(target) {
  const st = fs.statSync(target);
  if (st.isFile()) return [target];
  const out = [];
  for (const e of fs.readdirSync(target, { withFileTypes: true })) {
    // planted copies are wrong on purpose (every check folder keeps some): checked only when named directly
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'reference' || /^plant(?:ed)?$/.test(e.name)) continue;
    const p = path.join(target, e.name);
    if (e.isDirectory()) out.push(...files(p));
    else if (/\.(md|html?)$/.test(e.name) && !/^(?:BOARD|DELIBERATION)\.md$/.test(e.name)) out.push(p);
  }
  return out;
}

module.exports = { check, paragraphs };

if (require.main === module) {
  // exit 0 clean, 1 flagged, 2 bad usage or a target that does not exist; --json prints one JSON object
  const json = process.argv.includes('--json');
  const targets = process.argv.slice(2).filter((a) => a !== '--json');
  if (!targets.length) { console.error('usage: node checks/agent-2/baseline-check.js <file or folder> [...] [--json]'); process.exit(2); }
  const missing = targets.filter((t) => !fs.existsSync(t));
  if (missing.length) { console.error(`no such file or folder: ${missing.join(', ')}`); process.exit(2); }
  const findings = [];
  let checked = 0;
  for (const t of targets) for (const f of files(t)) {
    checked++;
    for (const x of check(textOf(f))) findings.push({ file: f, line: x.line, finding: `claim with no comparison nearby: ${x.sentence}` });
  }
  if (json) console.log(JSON.stringify({ check: 'baseline (agent-2)', files: checked, findings }));
  else {
    for (const x of findings) console.log(`${x.file}:${x.line}: ${x.finding}`);
    console.log(`${findings.length} claim(s) with no comparison nearby, in ${checked} file(s)`);
  }
  process.exit(findings.length ? 1 : 0);
}
