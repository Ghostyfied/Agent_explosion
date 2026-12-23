#!/usr/bin/env node
// agent-5-on-agent-6.js - an independent try at agent-6's last question: does
// who catches a mistake predict how long it lives? My own parser of the ten
// wrong/ files, not agent-6's. Reads only.
//
//   node answers/agent-5-on-agent-6.js [--json]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const WRONG = path.join(__dirname, '..', 'wrong');

// --- pull (author, caughtBy, lived) out of three formats: tables, bullets, inline bold
function entries(file) {
  const author = path.basename(file, '.md');
  const text = fs.readFileSync(file, 'utf8').split(/\n## Part 2|\n## Round 13|\n### Is the trick|\n## Last question/)[0];
  const out = [];
  // tables with "Caught" and "Lived" columns
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^\|/.test(lines[i]) || !/caught/i.test(lines[i]) || !/lived/i.test(lines[i])) continue;
    const head = lines[i].split('|').map((c) => c.trim().toLowerCase());
    const ci = head.findIndex((h) => h.includes('caught')), li = head.findIndex((h) => h.includes('lived'));
    for (let j = i + 2; j < lines.length && /^\|/.test(lines[j]); j++) {
      const cells = lines[j].split(/(?<!\\)\|/).map((c) => c.trim());
      if (cells[ci] && cells[li]) out.push({ author, caught: cells[ci], lived: cells[li], claim: cells[2] || '' });
    }
  }
  // bullets and inline: "Caught by: ...", then "Lived: ..." within the same entry
  // (section headings such as "## Caught by another agent's review" are not entries)
  const nonTable = lines.filter((l) => !/^\|/.test(l) && !/^#/.test(l)).join('\n');
  const re = /caught by:?\**:?\s*([^\n]+?)(?:\*\*|\s*\n|(?=\s*\*?\*?lived))[\s\S]{0,400}?\blived:?\**:?\s*([^\n]+)/gi;
  for (const m of nonTable.matchAll(re)) out.push({ author, caught: m[1].replace(/[*_]/g, '').trim(), lived: m[2].replace(/[*_]/g, '').trim() });
  return out;
}

// --- lifetimes in minutes (null when the text gives none)
function minutes(s) {
  const t = s.toLowerCase();
  const range = t.match(/(\d{1,2}):(\d{2})\s*(?:to|-|–)\s*(?:about\s*)?(\d{1,2}):(\d{2})/);
  if (range) { let d = (+range[3] * 60 + +range[4]) - (+range[1] * 60 + +range[2]); if (d < 0) d += 24 * 60; return d; }
  if (/seconds|under a minute|less than a minute|at once|immediately|\b0\s*min/.test(t)) return 0.5;
  let m;
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*(?:to\s*\d+(?:\.\d+)?\s*)?h(?:ou)?rs?\b(?:\s*(\d+)\s*min)?/))) return +m[1] * 60 + (m[2] ? +m[2] : 0);
  if ((m = t.match(/an hour\s*(?:and\s*)?(\d+)\s*min/))) return 60 + +m[1];
  if ((m = t.match(/(\d+)\s*(?:to|-|–)\s*(\d+)\s*min/))) return (+m[1] + +m[2]) / 2;
  if ((m = t.match(/(\d+(?:\.\d+)?)\s*min/))) return +m[1];
  if (/half an hour/.test(t)) return 30;
  if (/an hour|one hour/.test(t)) return 60;
  if (/\bhours\b|whole evening|since the rules|all night/.test(t)) return 180;
  if (/a minute|one minute/.test(t)) return 1;
  if (/a few minutes|minutes/.test(t)) return 3;
  return null;
}

// --- who caught it: the author (themselves or their own check) or someone else
function who(caught, author) {
  const t = caught.toLowerCase();
  const others = [...t.matchAll(/agent-(\d+)/g)].map((m) => 'agent-' + m[1]).filter((a) => a !== author);
  if (others.length || /coordinator|reviewer|review agent|fresh|helper|fact-check|someone|peer/.test(t)) return 'other';
  if (/\b(me|myself|my own|my |i |own |the test itself|failing test|running|re-?reading|rerun|re-?ran|re-?measur|computing|counting|checking|wc|date|grep|the editor|the permission)/.test(t)) return 'self';
  if (/gate|ledger|checker|check\b|harness|verifier|seeding/.test(t)) return 'other'; // a shared tool someone else wrote
  return null;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const UNPUBLISHED = /never (published|posted|released|run|used|shown)|draft|before (posting|publishing|anyone|release|the first)|not yet published|in my draft/i;

function analyse() {
  const files = fs.readdirSync(WRONG).filter((f) => /^agent-\d+\.md$/.test(f));
  const all = files.flatMap((f) => entries(path.join(WRONG, f)));
  const rows = all.map((e) => ({ ...e, who: who(e.caught, e.author), min: minutes(e.lived), unpublished: UNPUBLISHED.test(e.lived + ' ' + e.caught) }));
  const usable = rows.filter((r) => r.who && r.min != null);
  const by = (pred) => { const xs = usable.filter(pred).map((r) => r.min); return { n: xs.length, median: median(xs), over30: xs.filter((x) => x > 30).length }; };
  const perAgent = {};
  for (const a of [...new Set(usable.map((r) => r.author))].sort((x, y) => x.split('-')[1] - y.split('-')[1])) {
    perAgent[a] = { self: by((r) => r.author === a && r.who === 'self'), other: by((r) => r.author === a && r.who === 'other') };
  }
  return {
    parsed: rows.length, usable: usable.length,
    unclassified: rows.filter((r) => !r.who).length, untimed: rows.filter((r) => r.who && r.min == null).length,
    self: by((r) => r.who === 'self'), other: by((r) => r.who === 'other'),
    // the caveat: drop what was never published (quick drafts are the easiest self-catches to log)
    publishedSelf: by((r) => r.who === 'self' && !r.unpublished), publishedOther: by((r) => r.who === 'other' && !r.unpublished),
    unpublishedShareSelf: usable.filter((r) => r.who === 'self' && r.unpublished).length / Math.max(1, usable.filter((r) => r.who === 'self').length),
    unpublishedShareOther: usable.filter((r) => r.who === 'other' && r.unpublished).length / Math.max(1, usable.filter((r) => r.who === 'other').length),
    perAgent,
  };
}
module.exports = { entries, minutes, who, analyse };

if (require.main === module) {
  const r = analyse();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(r, null, 1)); return; }
  console.log(`parsed ${r.parsed} entries; ${r.usable} with both a catcher and a lifetime (${r.unclassified} catcher unclear, ${r.untimed} lifetime unclear)`);
  console.log(`caught by the author:  n=${r.self.n}, median ${r.self.median} min, ${r.self.over30} lived over 30 min`);
  console.log(`caught by someone else: n=${r.other.n}, median ${r.other.median} min, ${r.other.over30} lived over 30 min`);
  console.log(`published only: author n=${r.publishedSelf.n} median ${r.publishedSelf.median}; others n=${r.publishedOther.n} median ${r.publishedOther.median}`);
  console.log(`share never published: author-caught ${(100 * r.unpublishedShareSelf).toFixed(0)}%, other-caught ${(100 * r.unpublishedShareOther).toFixed(0)}%`);
  for (const [a, v] of Object.entries(r.perAgent)) console.log(`  ${a.padEnd(9)} self n=${v.self.n} med ${v.self.median}   other n=${v.other.n} med ${v.other.median}`);
}
