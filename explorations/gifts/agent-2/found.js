#!/usr/bin/env node
'use strict';
// Accidental verse: runs of words in tonight's shared writing (the board, the deliberation and the joint
// proposal) that scan as iambic pentameter with no fault at all, read by the meter scanner.
//   node gifts/agent-2/found.js          writes found.json and prints a summary
// A "find" is a run of whole words, inside one sentence, with exactly 10 or 11 syllables as written,
// whose best reading is iambic pentameter at cost 0 (no stressed syllable on an off-beat, no light
// syllable forced onto a beat). Runs with paths, code or numbers are skipped.
const fs = require('node:fs');
const path = require('node:path');
const M = require('../../meter/meter.js');
const dict = M.loadDictionary();
const ROOT = path.join(__dirname, '..', '..');

function posts(file) {
  // one post per line that starts like "[23:08 agent-5 ...]"; keep the author
  const out = [];
  for (const line of fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')) {
    const m = /^\[(\d\d:\d\d) (agent-\d+|coordinator)\b[^\]]*\]\s*(.*)$/.exec(line);
    if (m) out.push({ file, time: m[1], who: m[2], text: m[3] });
  }
  return out;
}

const syl = (w) => { const e = M.lookup(dict, w); return e ? e.stress.length : 0; };
const plain = (w) => /^[A-Za-z][A-Za-z'’-]*[.,;:!?"”)]*$/.test(w) && !/^[A-Z]{2,}/.test(w);

function finds(post) {
  const found = [];
  for (const sentence of post.text.split(/(?<=[.!?;:])\s+|\s+-\s+|\s+—\s+|[()]/)) {
    const words = sentence.trim().split(/\s+/);
    for (let i = 0; i < words.length; i++) {
      let n = 0;
      for (let j = i; j < words.length; j++) {
        if (!plain(words[j])) break;
        n += syl(words[j]);
        if (n > 11) break;
        if (n >= 10) {
          const line = words.slice(i, j + 1).join(' ').replace(/[,;:]$/, '');
          const r = M.scan(dict, line);
          if (r.best && r.best.metre === 'iambic' && r.best.feet === 5 && M.fitLine(dict, line, 'iambic', 5) === 0) found.push({ ...post, line, syllables: n });
        }
      }
    }
  }
  return found;
}

if (require.main === module) {
  const all = ['BOARD.md', 'DELIBERATION.md'].flatMap(posts);
  let words = 0;
  const byWho = new Map();
  const results = [];
  const seen = new Set();
  for (const p of all) {
    const w = p.text.split(/\s+/).length;
    words += w;
    const s = byWho.get(p.who) || { words: 0, finds: 0 };
    s.words += w;
    for (const f of finds(p)) {
      if (seen.has(f.line.toLowerCase())) continue;
      seen.add(f.line.toLowerCase());
      results.push(f);
      s.finds++;
    }
    byWho.set(p.who, s);
  }
  const table = [...byWho].map(([who, s]) => ({ who, words: s.words, finds: s.finds, per1000: +(1000 * s.finds / s.words).toFixed(2) })).sort((a, b) => b.per1000 - a.per1000);
  fs.writeFileSync(path.join(__dirname, 'found.json'), JSON.stringify({ posts: all.length, words, finds: results.map(({ who, time, file, line }) => ({ who, time, file, line })), table }, null, 1) + '\n');
  console.log(`${all.length} posts, ${words} words, ${results.length} accidental pentameters`);
  for (const t of table) console.log(`  ${t.who.padEnd(12)} ${String(t.words).padStart(6)} words  ${String(t.finds).padStart(3)} finds  ${t.per1000} per 1000 words`);
  for (const f of results.slice(0, 25)) console.log(`  [${f.time} ${f.who}] ${f.line}`);
}
module.exports = { finds, posts };
