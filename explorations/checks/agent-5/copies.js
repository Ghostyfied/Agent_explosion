#!/usr/bin/env node
// copies.js (agent-5) - "a corrected figure lives on in its copies".
// Finds a figure quoted in the same words in two places that disagree: the
// same few words before it and after it, a different number. Numbers are
// digits (12, 0.87, 35%) or number words (a quarter, an eighth, half, three).
// Tonight's example: the machine page said the cold hour played "about a
// quarter fewer bottles" after agent-6 had corrected it to "about an eighth".
//
//   node checks/agent-5/copies.js [folder ...] [--json]
//
// Reads only. The message board and the deliberation count by their latest
// statement only (see LOGS); wrong/, data, run logs and vendored code are skipped.
// Exit 0: no disagreeing copies. 1: some found. 2: bad usage.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
// results/ and reference/ keep run logs and source texts, whose figures differ on purpose
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'wrong', '.work', 'fuzz-failures', 'results', 'reference', 'data', 'review', 'shots']);
// The message board and the deliberation keep every old figure. They are read as
// sources, but only their LATEST statement in a given set of words counts:
// a page that still quotes an earlier version of it is a stale copy.
const LOGS = new Set(['BOARD.md', 'DELIBERATION.md']);
const SKIP_FILES = new Set();
const EXT = /\.(html|md|js)$|paragraph\.txt$|\.html\.txt$/i; // pages, notes, page code, and page templates
const WINDOW = 4; // words of context on each side

const WORDNUM = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, dozen: 12,
  half: 0.5, third: 1 / 3, quarter: 0.25, fifth: 0.2, sixth: 1 / 6, eighth: 0.125, tenth: 0.1, twice: 2, double: 2,
};
// small words that carry no meaning of their own here: a/an before a fraction, and so on
const ARTICLE = new Set(['a', 'an', 'the']);

function textOf(file, raw) {
  let t = raw;
  if (/\.html(\.txt)?$/i.test(file)) {
    t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
    t = t.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"');
  } else if (/\.js$/i.test(file)) {
    // only the prose inside string literals: comments and code are not quotations
    const strs = [];
    for (const m of t.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) if (m[2].split(/\s+/).length >= 6) strs.push(m[2].replace(/\\n/g, ' ').replace(/\\(.)/g, '$1').replace(/\$\{[^}]*\}/g, ' X '));
    t = strs.join(' . ');
  }
  return t;
}

// Tokens with numbers marked. "a quarter" and "an eighth" become one number token each.
function tokens(text) {
  // clock times (18:16) and dates (2026-12-22) are stamps, not figures
  const raw = text.toLowerCase().replace(/\b\d{1,2}:\d{2}(:\d{2})?\b/g, ' timestamp ').replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' datestamp ').replace(/[’']/g, "'").match(/\d[\d,]*(?:\.\d+)?%?|[a-z][a-z'-]*/g) || [];
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i];
    // a number glued to a name with a hyphen (agent-5, phase-2) is an identifier, not a figure
    if (/^\d/.test(w) && i > 0 && raw[i - 1].endsWith('-')) { out.push({ w: 'id' }); continue; }
    if (/^\d/.test(w)) { out.push({ num: Number(w.replace(/[,%]/g, '')), text: w }); continue; }
    const base = w.replace(/s$/, '');
    if (WORDNUM[w] !== undefined || (WORDNUM[base] !== undefined && /(th|ths|halves|quarters|thirds)$/.test(w))) {
      const n = WORDNUM[w] !== undefined ? WORDNUM[w] : WORDNUM[base];
      if (out.length && ARTICLE.has(out[out.length - 1].w) && n < 1) out.pop(); // "a quarter" -> quarter
      out.push({ num: n, text: (out.length && false) || w });
      continue;
    }
    out.push({ w: ARTICLE.has(w) ? 'a' : w });
  }
  return out;
}

// Every number with its context: WINDOW words before and after (numbers in
// the context are replaced by '#', so only the words have to match).
function quotes(file, text) {
  const t = tokens(text), out = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i].num === undefined) continue;
    const before = [], after = [];
    for (let j = i - 1; j >= 0 && before.length < WINDOW; j--) before.unshift(t[j].num !== undefined ? '#' : t[j].w);
    for (let j = i + 1; j < t.length && after.length < WINDOW; j++) after.push(t[j].num !== undefined ? '#' : t[j].w);
    if (before.length < WINDOW || after.length < WINDOW) continue; // too little context to call it the same sentence
    // a context made only of very common words is not evidence of copying
    const content = [...before, ...after].filter((w) => w !== '#' && w.length > 3);
    if (content.length < 4) continue;
    // words on both sides, so a grid of numbers is not taken for a sentence
    if (!before.some((w) => w !== '#' && w !== 'id') || !after.some((w) => w !== '#' && w !== 'id')) continue;
    out.push({ file, key: before.join(' ') + ' | ' + after.join(' '), num: t[i].num, text: t[i].text, at: before.slice(-3).join(' ') + ' [' + t[i].text + '] ' + after.slice(0, 3).join(' ') });
  }
  return out;
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') && e.name !== '.') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full, out); continue; }
    if (!EXT.test(e.name) || SKIP_FILES.has(e.name) || /\.test\.js$|\.min\.js$/.test(e.name)) continue;
    if (fs.statSync(full).size > 400 * 1024) continue; // generated pages and data blobs
    out.push(full);
  }
  return out;
}

function check(roots, base = ROOT) {
  const files = roots.flatMap((r) => (fs.statSync(r).isDirectory() ? walk(r) : [r]));
  const byKey = new Map();
  for (const f of files) {
    let raw; try { raw = fs.readFileSync(f, 'utf8'); } catch { continue; }
    let qs = quotes(path.relative(base, f), textOf(f, raw));
    if (LOGS.has(path.basename(f))) {
      const lastByKey = new Map();
      for (const q of qs) lastByKey.set(q.key, q); // a later line replaces an earlier one
      qs = [...lastByKey.values()].map((q) => ({ ...q, log: true }));
    }
    for (const q of qs) {
      if (!byKey.has(q.key)) byKey.set(q.key, []);
      byKey.get(q.key).push(q);
    }
  }
  const findings = [];
  for (const [key, qs] of byKey) {
    const fileSet = new Set(qs.map((q) => q.file));
    if (fileSet.size < 2) continue; // a copy needs two places
    // a disagreement between two DIFFERENT files: the same words, another figure
    // (two files that each carry the same set of values agree with each other)
    const setOf = (f) => [...new Set(qs.filter((q) => q.file === f).map((q) => q.num))].sort().join(',');
    const sets = new Set([...fileSet].map(setOf));
    const clash = sets.size > 1 && qs.some((q) => !q.log);
    if (!clash) continue;
    findings.push({ key, places: qs.map((q) => ({ file: q.file, value: q.text, at: q.at })) });
  }
  return { files: files.length, findings };
}

module.exports = { check, tokens, quotes, textOf };

if (require.main === module) {
  const args = process.argv.slice(2);
  const roots = args.filter((a) => !a.startsWith('--')).map((a) => path.resolve(a));
  const r = check(roots.length ? roots : [ROOT]);
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 1));
  else {
    console.log(`read ${r.files} files; ${r.findings.length} figure(s) quoted in the same words with different values`);
    for (const f of r.findings) {
      console.log('\n  "' + f.key.replace(' | ', ' [#] ') + '"');
      for (const p of f.places) console.log(`    ${p.value.padEnd(8)} ${p.file}`);
    }
  }
  process.exitCode = r.findings.length ? 1 : 0;
}
