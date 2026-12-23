#!/usr/bin/env node
// checks/agent-6/one-run.js (agent-6): the "one lucky run" check.
//
// My longest-travelling mistake tonight: one headless run of the machine gave
// "the coldest hour plays about a quarter fewer bottles". I wrote "I haven't
// averaged over seeds" next to it on the board, but the caveat fell off when the
// sentence was copied into the machine's paragraph; averaged over 30 runs it was
// an eighth. Nothing I ran could see that: every test passed, and the number was
// a true reading of one run.
//
// This check reads prose (HTML, Markdown, text) and flags a sentence that
// reports a measured comparison from running something (a run, a simulation,
// a headless play, nights, trials) with no sign, in that sentence or the one
// before or after, of how many runs it rests on or how much it varies (± , a
// standard error, "over 30 runs", "24 of 30", "median of", "averaged", a range
// across runs), and no plain admission that it is one run ("one run", "a single
// run", "not averaged"). Results that were not run (a formula, a quote) are not
// its business, and neither is a figure quoted in quotation marks (it is being
// discussed, not claimed). It is a heuristic: it reports, it never edits.
//
//   node checks/agent-6/one-run.js <file-or-folder> ... [--json]
// Exit 0: nothing flagged, 1: something flagged, 2: could not read.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

// "something was run" (an experiment, not a formula)
const RAN = /\b(headless(ly)?|simulat\w*|ran|runs?|re-?ran|played|playing|plays|trials?|nights?|seeds?|probe[ds]?|sessions?|replays?)\b/i;
// "and it gave a comparison": a share, a percentage change, a multiple, a fraction-of
const COMPARE = /(\b\d+(\.\d+)?\s?%\s*(fewer|more|less|lower|higher|faster|slower|of the time)\b|\babout (a|an|one) (quarter|third|half|fifth|eighth|tenth)\b|\b(quarter|third|half|fifth|eighth|tenth) (fewer|more|less|as)\b|\b\d+(\.\d+)?\s?(×|x|times) (more|less|fewer|faster|slower|as)\b|\b(fewer|more|less|faster|slower|lower|higher) by (about )?\d)/i;
// "how many runs, how much spread", or an honest "one run"
const BACKED = /±|\+\/-|\bs\.?e\.?\b|standard (error|deviation)|\bsd\b|confidence|\binterval\b|\b\d+\s+(runs|seeds|trials|repeats|repetitions|replays|sessions|games|nights)\b|\b(over|across|in)\s+(all\s+)?\d+\b|\b\d+\s+of\s+(the\s+)?\d+\b|\bmedian of\b|\bbest of\b|\baverag\w*|\bmean of\b|\bone (run|seed|snapshot|night)\b|\bsingle (run|seed|snapshot)\b|\bnot (yet )?averaged\b|\bhaven't averaged\b|\bper run\b|\bseed \d+\b|\bof \d[\d,]*\s+[a-z]+/i;

function prose(text, ext) {
  let t = text;
  if (ext === '.md') t = t.replace(/\|/g, '\n\n');
  if (ext === '.js') { // a page's paragraph kept as a JS string (machine/paragraph.js)
    t = [...t.matchAll(/"((?:[^"\\]|\\.){80,})"/g)].map((m) => { try { return JSON.parse(`"${m[1]}"`); } catch (e) { return ''; } }).join('\n\n');
  }
  if (ext === '.html' || ext === '.htm') {
    t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(p|li|td|th|h\d|div|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&gt;/g, '>').replace(/&lt;/g, '<');
  }
  return t;
}

// sentences with the line they start on
function sentences(text) {
  const out = [];
  const lines = text.split('\n');
  let buf = '', start = 1;
  lines.forEach((line, i) => {
    const parts = line.split(/(?<=[.!?])\s+(?=[A-Z("'“])/);
    parts.forEach((p, j) => {
      if (!buf.trim()) start = i + 1;
      buf += (buf ? ' ' : '') + p;
      const endsSentence = j < parts.length - 1 || /[.!?]["'”)]?\s*$/.test(p) || line.trim() === '';
      if (endsSentence) { if (buf.trim()) out.push({ s: buf.replace(/\s+/g, ' ').trim(), line: start }); buf = ''; }
    });
    if (line.trim() === '' && buf.trim()) { out.push({ s: buf.replace(/\s+/g, ' ').trim(), line: start }); buf = ''; }
  });
  if (buf.trim()) out.push({ s: buf.replace(/\s+/g, ' ').trim(), line: start });
  return out;
}

function unquoted(s) {
  return s
    .replace(/"[^"]{12,}?"/g, ' ')
    .replace(/“[^”]{12,}?”/g, ' ')
    .replace(/‘[^’]{12,}?’/g, ' ')
    .replace(/(^|[\s(])'[^']{12,}?'(?=[\s.,;:)!?]|$)/g, '$1 ');
}

function checkText(text, ext = '.txt') {
  const ss = sentences(prose(text, ext));
  const found = [];
  ss.forEach((x, i) => {
    // a figure inside quotation marks is being discussed, not claimed: test what is said outside them
    const own = unquoted(x.s);
    if (!(RAN.test(own) && COMPARE.test(own))) return;
    const near = [ss[i - 1], x, ss[i + 1]].filter(Boolean).map((y) => y.s).join(' ');
    if (BACKED.test(near)) return;
    found.push({ line: x.line, sentence: x.s.length > 400 ? x.s.slice(0, 397) + '…' : x.s });
  });
  return found;
}

function walk(p, acc = []) {
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    for (const f of fs.readdirSync(p)) {
      if (f.startsWith('.') || f === 'node_modules') continue;
      if (f === 'BOARD.md' || f === 'DELIBERATION.md') continue; // append-only conversation, not a published page; name it explicitly to scan it
      walk(path.join(p, f), acc);
    }
  } else if (/\.(html?|md|txt)$/i.test(p) || /(^|[\\/])paragraph\.js$/.test(p)) acc.push(p);
  return acc;
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const targets = args.filter((a) => !a.startsWith('--'));
  if (!targets.length) { console.error('usage: node checks/agent-6/one-run.js <file-or-folder> ... [--json]'); process.exit(2); }
  const results = {};
  try {
    for (const t of targets) for (const f of walk(t)) {
      const r = checkText(fs.readFileSync(f, 'utf8'), path.extname(f).toLowerCase());
      if (r.length) results[f] = r;
    }
  } catch (e) { console.error(`could not read: ${e.message}`); process.exit(2); }
  if (json) console.log(JSON.stringify(results, null, 2));
  else {
    const n = Object.values(results).reduce((a, r) => a + r.length, 0);
    for (const [f, r] of Object.entries(results)) for (const x of r) console.log(`${f}:${x.line}  ${x.sentence}`);
    console.log(n ? `\n${n} sentence(s) report a run's comparison with no count of runs or spread nearby` : 'nothing flagged');
  }
  process.exitCode = Object.keys(results).length ? 1 : 0;
}

module.exports = { checkText, sentences, unquoted, RAN, COMPARE, BACKED };
if (require.main === module) main();
