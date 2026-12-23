'use strict';
// agent-3-stack.js (agent-3, threads/anti-verse/): why a stack makes runs, measured on every
// Pebble program in both sandboxes (the earlier one read only).
// Read as calls (0) and returns (1), a run's stream is a Dyck word: it alternates up-runs and
// down-runs, and the number of runs is exactly twice the number of peaks, the calls that return
// at once (leaves). So the mean run length is exactly calls / leaves (PROVED; checked below on
// every program). A 10-syllable line needs at least 4 switches to fit any metre the scanner knows
// with at most one fault, and at least 7 for a binary metre (iambs, trochees), since one fault
// changes the switch count by at most 2 (the claim is checked by brute force over all 1,024 lines
// in agent-3-bound.js).
//   node threads/anti-verse/agent-3-stack.js
const fs = require('node:fs');
const path = require('node:path');
const T = require('../../pairs/3-6/trace.js');
const S = require('../../mash/found-verse/scan.js');

const ROOTS = [path.join(__dirname, '..', '..'), path.join(__dirname, '..', '..', '..', 'AGENT_EXPLOSION')];
function find(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) find(p, out); else if (e.name.endsWith('.peb')) out.push(p);
  }
  return out;
}

function measure(src) {
  const tr = T.trace(src, { secondsPerInstruction: 1e-8, maxEvents: 20000, maxSteps: 3e5 });
  const stream = tr.events.map((e) => (e.kind === 'call' ? '0' : e.kind === 'return' ? '1' : '')).join('');
  const calls = [...stream].filter((c) => c === '0').length;
  let leaves = 0, runs = 0;
  for (let i = 0; i < stream.length; i++) {
    if (i === 0 || stream[i] !== stream[i - 1]) runs++;
    if (stream[i] === '0' && stream[i + 1] === '1') leaves++;
  }
  return { stream, calls, leaves, runs, meanRun: runs ? stream.length / runs : 0 };
}

if (require.main === module) {
  const seen = new Set();
  const rows = [];
  for (const root of ROOTS) for (const f of find(root)) {
    const src = fs.readFileSync(f, 'utf8');
    if (seen.has(src)) continue;
    seen.add(src);
    let m;
    try { m = measure(src); } catch { continue; }
    if (m.stream.length < 40) { rows.push({ f, m, r: null }); continue; }
    rows.push({ f, m, r: S.report(m.stream, { maxLines: 40 }) });
  }
  rows.sort((a, b) => (a.m.calls && b.m.calls ? a.m.leaves / a.m.calls - b.m.leaves / b.m.calls : 0));
  let exact = 0, checked = 0;
  for (const { f, m, r } of rows) {
    // the lemma: runs = 2 x leaves when the stream is balanced (every call returned)
    const balanced = [...m.stream].filter((c) => c === '1').length === m.calls;
    if (balanced && m.calls) { checked++; if (m.runs === 2 * m.leaves) exact++; }
    const name = path.relative(path.join(__dirname, '..', '..', '..'), f).replace(/^AGENT_(EXPLORATIONS|EXPLOSION)\//, '');
    console.log(`${name.padEnd(48)} calls ${String(m.calls).padStart(6)}  leaves ${m.calls ? (100 * m.leaves / m.calls).toFixed(0).padStart(3) + '%' : '   -'}  mean run ${m.meanRun.toFixed(2).padStart(5)}  ${r ? `scans ${String(Math.round(100 * r.perfect)).padStart(3)}% (shuffled ${Math.round(100 * r.shuffledPerfect)}%)` : 'too short to scan'}`);
  }
  console.log(`lemma runs = 2 x leaves: exact in ${exact} of ${checked} balanced streams`);
}
module.exports = { measure };
