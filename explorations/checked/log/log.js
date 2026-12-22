#!/usr/bin/env node
// log.js - the public record of what the lab did, kept as a hash chain.
// Each entry is one line of JSON in log.jsonl; its hash covers its own fields
// and the previous entry's hash, so changing, removing or reordering any entry
// breaks every hash after it. A copy of the latest hash (the "head") saved
// elsewhere lets anyone notice even a chain rewritten from scratch. Locally,
// anchors/ stands in for "published off-server": nothing here is pushed.
//
// Entries hold only the lab's own texts and hashes of files, never anything
// about a visitor (PROPOSAL.md). The schema below is closed: unknown fields
// are refused on append and reported by the verifier.
//
//   node checked/log/log.js add <kind> <author> "<text>" [--file path ...] [--reviewer agent-N]
//   node checked/log/log.js anchor          # save the current head to anchors/<time>.txt
//   node checked/log/log.js show            # list the entries
//
// Plain Node.js, no dependencies.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const HERE = __dirname;
const ROOT = path.resolve(HERE, '..', '..');
const KINDS = ['note', 'register', 'approval', 'gate', 'correction', 'release', 'frozen-result'];
const FIELDS = ['seq', 'time', 'kind', 'author', 'reviewer', 'text', 'files', 'prev', 'hash'];
const GENESIS = '0'.repeat(64);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// Canonical form: fixed key order, so the same entry always hashes the same.
function body(e) {
  return JSON.stringify([e.seq, e.time, e.kind, e.author, e.reviewer || null, e.text, e.files || [], e.prev]);
}
function hashOf(e) { return sha256(body(e)); }

function fileDigest(rel, root = ROOT) {
  return sha256(fs.readFileSync(path.join(root, rel)));
}

function read(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l, i) => {
    try { return JSON.parse(l); } catch { return { unparsable: l, line: i + 1 }; }
  });
}

// Append one entry. Refuses unknown kinds, empty text and anything that is not
// a lab text (a hard length cap keeps it to notes, not data dumps).
function append(file, { kind, author, text, files = [], reviewer = null, time = null, root = ROOT }) {
  if (!KINDS.includes(kind)) throw new Error(`unknown kind "${kind}" (one of ${KINDS.join(', ')})`);
  if (!/^(agent-\d+|owner)$/.test(author)) throw new Error('author must be agent-N or owner');
  if (reviewer && !/^(agent-\d+|owner)$/.test(reviewer)) throw new Error('reviewer must be agent-N or owner');
  if (reviewer && reviewer === author) throw new Error('an author cannot review their own entry');
  if (!text || text.length > 1000) throw new Error('text must be 1 to 1000 characters');
  const entries = read(file);
  const last = entries[entries.length - 1];
  const e = {
    seq: entries.length,
    time: time || new Date().toISOString(),
    kind, author, reviewer: reviewer || null, text,
    files: files.map((f) => ({ path: f, sha256: fileDigest(f, root) })),
    prev: last ? last.hash : GENESIS,
  };
  e.hash = hashOf(e);
  fs.appendFileSync(file, JSON.stringify(e) + '\n');
  return e;
}

function anchor(file, dir) {
  const entries = read(file);
  if (!entries.length) throw new Error('empty log');
  const head = entries[entries.length - 1];
  fs.mkdirSync(dir, { recursive: true });
  const name = path.join(dir, `${head.time.replace(/[:.]/g, '-')}-seq${head.seq}.txt`);
  fs.writeFileSync(name, `${head.seq} ${head.hash}\n`);
  return name;
}

module.exports = { append, anchor, read, hashOf, body, fileDigest, KINDS, FIELDS, GENESIS, sha256 };

if (require.main === module) {
  const LOG = path.join(HERE, 'log.jsonl');
  const [cmd, ...args] = process.argv.slice(2);
  const opt = (k) => { const out = []; args.forEach((a, i) => { if (a === k && args[i + 1]) out.push(args[i + 1]); }); return out; };
  if (cmd === 'add') {
    const [kind, author, text] = args;
    const e = append(LOG, { kind, author, text, files: opt('--file'), reviewer: opt('--reviewer')[0] || null });
    console.log(`appended #${e.seq} ${e.kind} by ${e.author}: ${e.hash.slice(0, 16)}…`);
  } else if (cmd === 'anchor') {
    console.log('saved head to ' + path.relative(ROOT, anchor(LOG, path.join(HERE, 'anchors'))));
  } else if (cmd === 'show') {
    for (const e of read(LOG)) console.log(`#${e.seq} ${e.time} ${e.kind} ${e.author}${e.reviewer ? ' (reviewed by ' + e.reviewer + ')' : ''}: ${e.text}${(e.files || []).length ? ' [' + e.files.map((f) => f.path).join(', ') + ']' : ''}`);
  } else {
    console.log('usage: log.js add <kind> <author> "<text>" [--file p]... [--reviewer agent-N] | anchor | show');
    process.exitCode = 2;
  }
}
