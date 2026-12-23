#!/usr/bin/env node
// sweeping.js (agent-4): find sweeping claims that nothing checks.
// The mistake it is for: on my Drum Circle page I wrote "rhythms people have danced to for centuries" and
// "the oldest algorithm we know". My checked-sentence check could not see them, because nobody had registered
// them as claims; only a re-read against the sources caught them (wrong/agent-4.md, entry 3).
//
// Rule: a sentence on a page (visible text, plus the meta description) that uses a sweeping word (centuries,
// ancient, the oldest, the first, the only, always, never, proves, guaranteed, everyone, nobody, ...) must be
// covered one of three ways:
//   - it contains a registered checked sentence (checked/sentences/claims/<name>.js), or
//   - it is hedged in the same sentence (one of, about, roughly, may, reported, probably, usually, ...), or
//   - it names its source or its check in the same sentence (Source, according to, Wikipedia, checked, tested, counted).
// Anything else is listed. It cannot tell a true sweeping claim from a false one; it only says nobody vouched for it.
//
//   node checks/agent-4/sweeping.js <page.html | folder> ... [--claims <name>] [--json]
// A folder means every .html file in it (not in subfolders starting with "." or named node_modules).
// Exit 0: nothing listed. Exit 1: something listed. Exit 2: bad usage. Reads only; writes nothing.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pageText } = require('../../checked/sentences/sentences.js');

const SWEEPING = /\b(centuries|millennia|thousands of years|ancient|the oldest|the first|the only|the best|the worst|always|never|proves?|proven|guarantee[sd]?|everyone|everybody|nobody|no one|impossible|certainly|undoubtedly|universal(?:ly)?)\b/i;
// "about", "around" and friends hedge only before an amount ("about 300 years"), not as prepositions ("around a circle")
const HEDGE = /\b(one of|some of|(?:about|around|roughly|nearly|almost|approximately)\s+(?:\d+|half|twice|one|two|three|four|five|ten|a hundred|a thousand)|may|might|reported(?:ly)?|said to|probably|likely|usually|often|typically|tends? to|seems?|appears?|in this sketch|on this page)\b/i;
const VOUCHED = /\b(source|sources|according to|wikipedia|cited|checked|tested|counted|computed|measured|verified|proof|proved)\b/i;
// a footnote or citation in the sentence: "1725.1", "...chain".2, [2], (Toussaint 2005), "says"/"writes" after a named source
const CITED = /([.,;:"”’)]\d{1,2}(?:\s|$))|\[\d{1,3}\]|\([A-Z][^()]{1,60}\b(1[5-9]\d\d|20\d\d)\)|\b(says|writes|dates|reports|notes|catalogue|shown by|published)\b/;

// Uses of a sweeping word that make no sweeping claim (each rule has a test that it does not hide a real one):
function notAClaim(s, word) {
  const w = word.toLowerCase(), at = s.toLowerCase().indexOf(w);
  if (/\?\s*$/.test(s)) return 'question';
  // a heading or label: no sentence ending and only a few words ("Emergence: order nobody ordered")
  if (!/[.!?:;)]\s*$/.test(s) && s.split(/\s+/).length <= 8) return 'heading';
  // hedged or negated: "nearly always", "almost certainly", "not the only", "proves nothing", "does not prove"
  if (new RegExp('\\b(nearly|almost|not|n\'t|hardly)\\s+(\\w+\\s+)?' + w.replace(/\s+/g, '\\s+'), 'i').test(s)) return 'hedged';
  if (/\bproves? nothing\b/i.test(s)) return 'negated';
  if (/^(if|when|suppose|imagine)\b/i.test(s) || /\bif you\b/i.test(s)) return 'conditional';
  // the word sits inside quotation marks: someone else's words, quoted
  const before = s.slice(0, at), quotes = (before.match(/["“”]/g) || []).length;
  if (quotes % 2 === 1) return 'quoted';
  // inside a bracketed definition such as "(0 = always the same)"
  const open = before.lastIndexOf('('), close = before.lastIndexOf(')');
  if (open > close && (/=/.test(s.slice(open, s.indexOf(')', at) + 1 || s.length)) || /^\(\s*\d/.test(s.slice(open)))) return 'definition';
  // ordinals and technical superlatives: "the first 12", "the first column", "the worst case", "the best of 3 runs"
  if (w === 'the first' && !/\bthe first\s+(to\b|ever\b|known\b|of its kind\b)|\b(was|is|were|are)\s+the first\b/i.test(s)) return 'ordinal';
  if ((w === 'the worst' || w === 'the best') && /\bthe (worst|best)\s+(case|of\s+\d)/i.test(s)) return 'technical';
  // a superlative scoped to a counted set: "the best of the three", "the oldest of the five"
  if (/^the (best|worst|oldest|first|only)$/.test(w) && new RegExp(w.replace(' ', '\\s+') + '(\\s+\\w+){0,2}\\s+of\\s+the\\s+(two|three|four|five|six|seven|eight|nine|ten|\\d+)\\b', 'i').test(s)) return 'scoped';
  // a statement about the page's own model or program, true by how it was built
  if (/\b(here|in this (model|simulation|sketch|machine|page|program|meadow)|in the (model|simulation|run shown)|this (model|simulation|program)|(at|in|on) each (step|tick|turn|round|pass))\b/i.test(s)) return 'in-model';
  return null;
}

function registered(name, pageDir) {
  const file = path.join(__dirname, '../../checked/sentences/claims', `${name}.js`);
  if (!fs.existsSync(file)) return [];
  try {
    const { evaluate } = require('../../checked/sentences/sentences.js');
    const mod = require(file);
    return evaluate(mod.load(pageDir)).map((r) => r.text).filter(Boolean);
  } catch (e) { return []; }
}

function sentencesOf(html) {
  const meta = [...html.matchAll(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/gi)].map((m) => m[1]);
  // every block element ends a sentence too, so a heading, a label or a "checked for ..." note never merges with its neighbour
  const marked = html.replace(/<\/?(p|li|td|th|tr|div|h\d|dt|dd|section|figcaption|caption|label|button|option|summary|br|header|footer|nav|main|article|aside|legend|fieldset)\b[^>]*>/gi, (t) => t + '\u2042');
  const blocks = [pageText(marked), ...meta].join('\u2042').split('\u2042');
  const out = [];
  for (const b of blocks) for (const s of b.split(/(?<=[.!?])\s+(?=[A-Z"“(])/)) { const t = s.trim(); if (t.length > 3) out.push(t); }
  return out;
}

function checkFile(file, claimTexts) {
  const html = fs.readFileSync(file, 'utf8'), out = [];
  for (const s of sentencesOf(html)) {
    const m = s.match(SWEEPING);
    if (!m) continue;
    if (claimTexts.some((c) => s.includes(c) || c.includes(s))) continue;
    if (HEDGE.test(s) || VOUCHED.test(s) || CITED.test(s)) continue;
    if (notAClaim(s, m[0])) continue;
    out.push({ file, word: m[0], sentence: s.length > 220 ? s.slice(0, 217) + '…' : s });
  }
  return out;
}

function filesOf(target) {
  const st = fs.statSync(target);
  if (st.isFile()) return target.endsWith('.html') ? [target] : [];
  const out = [];
  for (const e of fs.readdirSync(target, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    out.push(...filesOf(path.join(target, e.name)));
  }
  return out;
}

function main(argv) {
  const i = argv.indexOf('--claims'), claimsName = i >= 0 ? argv[i + 1] : null;
  const targets = argv.filter((a, j) => !a.startsWith('--') && !(i >= 0 && j === i + 1));
  if (!targets.length) { console.error('usage: node checks/agent-4/sweeping.js <page.html | folder> ... [--claims <name>] [--json]'); return 2; }
  const found = [];
  for (const t of targets) for (const f of filesOf(t)) {
    const name = claimsName || path.basename(path.dirname(path.resolve(f)));
    found.push(...checkFile(f, registered(name, path.dirname(path.resolve(f)))));
  }
  if (argv.includes('--json')) console.log(JSON.stringify(found, null, 1));
  else { for (const x of found) console.log(`${x.file}: "${x.word}": ${x.sentence}`); console.log(`\n${found.length} sweeping sentence(s) that nothing checks, hedges or sources`); }
  return found.length ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { checkFile, sentencesOf, notAClaim, SWEEPING, HEDGE, VOUCHED, CITED, main };
