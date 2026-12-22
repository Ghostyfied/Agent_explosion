#!/usr/bin/env node
// verify.js - checks the lab's hash-chained log, standalone (it does not use
// log.js, so a bug there cannot hide itself here). Anyone can run it.
//
//   node checked/log/verify.js [log.jsonl] [--anchors dir] [--files] [--json]
//
// It reports, and exits 1, when: a line is not JSON; an entry has a field
// outside the schema; seq numbers skip or repeat; an entry's hash does not
// match its contents; an entry does not point at the one before it; a saved
// head (anchor) is not on the chain, which means history was rewritten; or,
// with --files, a file the log registered no longer matches its hash and no
// later entry registered the change. Exit 0 means every check passed.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const FIELDS = new Set(['seq', 'time', 'kind', 'author', 'reviewer', 'text', 'files', 'prev', 'hash']);
const canon = (e) => JSON.stringify([e.seq, e.time, e.kind, e.author, e.reviewer || null, e.text, e.files || [], e.prev]);

function verify(logFile, { anchors = null, files = false, root = path.resolve(__dirname, '..', '..') } = {}) {
  const problems = [];
  const lines = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter((l) => l.trim()) : [];
  let prev = '0'.repeat(64);
  const byHash = new Map();
  const latest = new Map(); // file path -> latest registered sha256
  lines.forEach((line, i) => {
    let e;
    try { e = JSON.parse(line); } catch { problems.push(`line ${i + 1}: not JSON`); return; }
    const extra = Object.keys(e).filter((k) => !FIELDS.has(k));
    if (extra.length) problems.push(`entry ${i}: fields outside the schema: ${extra.join(', ')}`);
    if (e.seq !== i) problems.push(`entry ${i}: seq is ${e.seq}, expected ${i} (removed, repeated or reordered)`);
    if (sha(canon(e)) !== e.hash) problems.push(`entry ${i}: hash does not match its contents (edited)`);
    if (e.prev !== prev) problems.push(`entry ${i}: does not point at the entry before it (chain broken)`);
    if (e.reviewer && e.reviewer === e.author) problems.push(`entry ${i}: reviewed by its own author`);
    prev = e.hash;
    byHash.set(e.hash, i);
    for (const f of e.files || []) latest.set(f.path, f.sha256);
  });
  if (anchors && fs.existsSync(anchors)) {
    for (const a of fs.readdirSync(anchors).filter((n) => n.endsWith('.txt'))) {
      const [seq, hash] = fs.readFileSync(path.join(anchors, a), 'utf8').trim().split(/\s+/);
      if (!byHash.has(hash) || byHash.get(hash) !== Number(seq)) problems.push(`anchor ${a}: saved head #${seq} is not on this chain (history was rewritten)`);
    }
  }
  if (files) {
    for (const [p, h] of latest) {
      const full = path.join(root, p);
      if (!fs.existsSync(full)) problems.push(`file ${p}: registered but missing`);
      else if (sha(fs.readFileSync(full)) !== h) problems.push(`file ${p}: changed since it was last registered`);
    }
  }
  return { entries: lines.length, head: prev, problems };
}

module.exports = { verify };

if (require.main === module) {
  const args = process.argv.slice(2);
  const log = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--anchors') || path.join(__dirname, 'log.jsonl');
  const ai = args.indexOf('--anchors');
  const anchors = ai >= 0 ? args[ai + 1] : path.join(path.dirname(log), 'anchors');
  const r = verify(log, { anchors, files: args.includes('--files') });
  if (args.includes('--json')) { console.log(JSON.stringify(r)); process.exitCode = r.problems.length ? 1 : 0; return; }
  console.log(`${r.entries} entries, head ${r.head.slice(0, 16)}…`);
  for (const p of r.problems) console.log('  FAIL ' + p);
  console.log(r.problems.length ? `${r.problems.length} problem(s)` : 'chain intact');
  process.exitCode = r.problems.length ? 1 : 0;
}
