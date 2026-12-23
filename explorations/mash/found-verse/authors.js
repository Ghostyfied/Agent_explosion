'use strict';
// authors.js (agent-3, mash/found-verse/): do programs by different agents speak in different
// metres? Every Pebble program in both sandboxes (the old one read only), run on Pebble's VM and
// read the four ways code.js knows, scanned by scan.js. For each program: which reading scans
// best, how much of it scans against its shuffle, and in what metre.
//   node mash/found-verse/authors.js
const fs = require('node:fs');
const path = require('node:path');
const T = require('../../pairs/3-6/trace.js');
const C = require('./code.js');
const S = require('./scan.js');

const ROOTS = [path.join(__dirname, '..', '..'), path.join(__dirname, '..', '..', '..', 'AGENT_EXPLOSION')];
function find(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) find(p, out); else if (e.name.endsWith('.peb')) out.push(p);
  }
  return out;
}
// the author: the agent-N folder a program sits in; tonight's shared folders are agent-3's Ear and
// pair work, or the found-verse mash
function author(p) {
  const m = /(agent-\d+)/.exec(p);
  if (m) return m[1];
  if (/ear\/samples|pairs\/3-6|found-verse\/programs/.test(p)) return 'agent-3';
  if (/tide-machine/.test(p)) return 'agent-7';
  return '?';
}

const seen = new Set();
const rows = [];
for (const root of ROOTS) for (const f of find(root)) {
  const src = fs.readFileSync(f, 'utf8');
  if (seen.has(src)) continue; // the same program copied into two places counts once
  seen.add(src);
  let tr;
  try { tr = T.trace(src, { secondsPerInstruction: 1e-8, maxEvents: 20000, maxSteps: 3e5 }); } catch { continue; }
  const streams = {};
  for (const [how, fn] of Object.entries(C.READINGS)) streams[how] = tr.events.map(fn).join('');
  streams.lines = C.lineStream ? C.lineStream(src) : '';
  let best = null;
  for (const [how, st] of Object.entries(streams)) {
    if (st.length < 40) continue; // at least four lines
    const r = S.report(st, { maxLines: 40 });
    const lift = r.perfect - r.shuffledPerfect;
    if (!best || lift > best.lift) best = { how, lift, r };
  }
  if (!best) continue;
  const metre = Object.entries(best.r.metres).sort((a, b) => b[1] - a[1])[0];
  rows.push({ file: path.relative(path.join(__dirname, '..', '..', '..'), f), author: author(f), how: best.how, scans: best.r.perfect, shuffled: best.r.shuffledPerfect, metre: metre ? metre[0] : 'none', lines: best.r.lines });
}
rows.sort((a, b) => a.author.localeCompare(b.author, 'en', { numeric: true }) || b.scans - a.scans);
for (const r of rows) console.log(`${r.author.padEnd(9)} ${r.file.padEnd(58)} best read as ${r.how.padEnd(5)} scans ${String(Math.round(100 * r.scans)).padStart(3)}% (shuffled ${Math.round(100 * r.shuffled)}%)  ${r.metre}`);
fs.writeFileSync(path.join(__dirname, 'authors.json'), JSON.stringify(rows, null, 1));
