#!/usr/bin/env node
// Validator for the corrections-queue file format (QUEUE.md). It accepts nothing and sends nothing:
// it reads a folder of flag files and reports every rule they break.
//   node checked/ledger/queue.js checked/ledger/queue-example --today 2026-12-22
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const FIELDS = ['id', 'page', 'claimId', 'url', 'note', 'received', 'status', 'decidedBy', 'decidedOn', 'summary', 'reason', 'from'];
const FROM = ['reader', 'quote-check'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const days = (a, b) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5;

// ledgers: { 'sounds/index.html': { author, claims: [{ id }] } }
function validateFlag(f, file, ledgers, today) {
  const p = [];
  const bad = (m) => p.push(`${file}: ${m}`);
  for (const k of Object.keys(f)) if (!FIELDS.includes(k)) bad(`field "${k}" is not allowed (no personal or extra data)`);
  if (!/^f-[0-9a-f]{12}$/.test(f.id || '')) bad('id must be f- plus 12 hex characters');
  else if (file !== f.id + '.json') bad('file name must equal the id');
  const led = ledgers[f.page];
  if (!led) bad(`page "${f.page}" has no ledger`);
  else if (!led.claims.some((c) => c.id === f.claimId)) bad(`claim "${f.claimId}" is not in the ledger of ${f.page}`);
  if (typeof f.url !== 'string' || !/^https:\/\/[^\s]+$/.test(f.url) || f.url.length > 500) bad('url must be one https:// address of at most 500 characters');
  if (f.note !== undefined) {
    if (typeof f.note !== 'string' || [...f.note].length > 280) bad('note must be at most 280 characters');
    if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(f.note || '')) bad('note contains an email address');
    // a phone number: 9+ digits in a run of digits, spaces, dashes and brackets; ISO dates are not phone numbers
    const digitsRuns = (f.note || '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ').match(/\+?\d[\d ()-]{7,}\d/g) || [];
    if (digitsRuns.some((r) => r.replace(/\D/g, '').length >= 9)) bad('note contains what looks like a phone number');
    if (/https?:\/\//i.test(f.note || '')) bad('note contains a link; the one source goes in url');
  }
  if (f.from !== undefined && !FROM.includes(f.from)) bad(`from "${f.from}" must be reader or quote-check`);
  if (!DAY.test(f.received || '')) bad('received must be a day, YYYY-MM-DD (no time of day)');
  if (!['pending', 'accepted', 'rejected'].includes(f.status)) bad(`status "${f.status}" must be pending, accepted or rejected`);
  if (f.status === 'pending') {
    for (const k of ['decidedBy', 'decidedOn', 'summary', 'reason']) if (f[k] !== undefined) bad(`a pending flag has no ${k}`);
    if (DAY.test(f.received || '') && days(f.received, today) > 30) bad(`pending for ${days(f.received, today)} days: nobody has looked (report, do not delete)`);
  } else if (f.status === 'accepted' || f.status === 'rejected') {
    if (!f.decidedBy) bad('a decided flag needs decidedBy');
    else if (led && f.decidedBy === led.author) bad(`decided by the page's own author (${led.author}); another agent must decide`);
    if (!DAY.test(f.decidedOn || '')) bad('decidedOn must be a day, YYYY-MM-DD');
    else {
      if (DAY.test(f.received || '') && days(f.received, f.decidedOn) < 0) bad('decidedOn is before received');
      if (days(f.decidedOn, today) > 30) bad(`decided ${days(f.decidedOn, today)} days ago: must be deleted after 30 days`);
    }
    if (f.status === 'accepted') {
      if (typeof f.summary !== 'string' || !f.summary.trim() || f.summary.length > 200) bad('an accepted flag needs our own one-line summary of at most 200 characters');
      else if (f.note && f.note.length >= 20 && f.summary.includes(f.note.slice(0, 20))) bad("summary quotes the reader's note; publish our own words, never theirs");
      if (f.reason !== undefined) bad('an accepted flag has no reason');
    } else {
      if (typeof f.reason !== 'string' || !f.reason.trim() || f.reason.length > 200) bad('a rejected flag needs a one-line reason of at most 200 characters');
      if (f.summary !== undefined) bad('a rejected flag has no summary');
    }
  }
  return p;
}

function loadLedgers() {
  const dir = path.join(__dirname, 'claims');
  const out = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) { const l = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); out[l.page] = l; }
  return out;
}

function validateDir(dir, ledgers, today) {
  const problems = [];
  let n = 0, pending = 0, oldest = null;
  for (const file of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    n++;
    let f;
    try { f = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')); } catch { problems.push(`${file}: not valid JSON`); continue; }
    problems.push(...validateFlag(f, file, ledgers, today));
    if (f.status === 'pending') { pending++; if (!oldest || f.received < oldest) oldest = f.received; }
  }
  return { n, pending, oldest, problems };
}

// The public record of an accepted flag: built only from our own fields (claim, decider, date,
// summary). The reader's note and url are never copied into it. It returns the log entry's fields;
// it does not write the log (a person runs checked/log/log.js add with them).
function logEntry(f) {
  if (f.status !== 'accepted') throw new Error('only an accepted flag becomes a log entry');
  return { kind: 'correction', author: f.decidedBy, text: `Correction to ${f.page}, claim ${f.claimId}, decided ${f.decidedOn}: ${f.summary}` };
}

module.exports = { validateFlag, validateDir, loadLedgers, logEntry };
if (require.main === module) {
  const args = process.argv.slice(2), dir = args[0];
  const ti = args.indexOf('--today'), today = ti >= 0 ? args[ti + 1] : new Date().toISOString().slice(0, 10);
  if (!dir) { console.error('usage: node checked/ledger/queue.js <queue dir> [--today YYYY-MM-DD]'); process.exit(2); }
  const r = validateDir(dir, loadLedgers(), today);
  for (const p of r.problems) console.log('FAIL ' + p);
  console.log(`${r.n} flags, ${r.pending} waiting${r.oldest ? ', oldest from ' + r.oldest : ''}, ${r.problems.length} problems`);
  process.exitCode = r.problems.length ? 1 : 0;
}
