#!/usr/bin/env node
// The claims ledger for a checked explainer, and its "last verified" stamp.
//
//   node checked/ledger/ledger.js sounds          check claims/sounds.json against sounds/index.html and
//                                                 run the page's own tests (read-only)
//   node checked/ledger/ledger.js sounds --stamp  the same, and record the result in out/sounds.json
//   node checked/ledger/ledger.js sounds --no-tests   ledger checks only
//
// It only reads the page. It never edits a page and never decides a correction: it reports.
// Each claim points at a sentence by its exact text, so a reworded sentence shows up as drift.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const STATUSES = ['read', 'summary-only', 'not-verified', 'own-measurement'];

const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', minus: '−', times: '×', deg: '°', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
function text(html) {
  // block-level tags become a space; inline ones (em, a, i, b) vanish, so "<em>word</em>," stays "word,"
  return html.replace(/<\/?(p|li|h\d|div|br|section|ol|ul|label|button|span|figure|output|svg|input|table|tr|td|th)\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m))
    .replace(/[\s ]+/g, ' ').trim();
}

// The page as sections: id -> { html, text, sources: [{ n, url, text, summaryOnly }] }
function readPage(html) {
  const sections = {};
  for (const m of html.matchAll(/<section\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)) {
    const [, id, body] = m;
    const ol = body.match(/<ol class="sources">([\s\S]*?)<\/ol>/);
    const sources = ol ? [...ol[1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((li, i) => {
      const url = (li[1].match(/href="(https?:[^"]+)"/) || [])[1] || null;
      const t = text(li[1]);
      return { n: i + 1, url, text: t, summaryOnly: /\b(in summary only|read in summary|only in summary|abstract only|could read only|reported in summaries|could not open|not read)\b/i.test(t) };
    }) : [];
    // the prose without its source list and without the demo's controls and readouts
    const prose = (ol ? body.replace(ol[0], '') : body).replace(/<div class="demo">[\s\S]*?<\/div>/g, ' ');
    sections[id] = { text: text(prose), sources };
  }
  return sections;
}

// Every check returns a list of problems; an empty list is a pass.
function check(ledger, html) {
  const page = readPage(html);
  const out = { drift: [], badSource: [], quoteMissing: [], orphanSource: [], sourceMoved: [], status: [], summaryAsRead: [], selfReviewed: [], uncovered: [] };
  // the address behind each source number, as recorded when the claims were last confirmed
  for (const [id, urls] of Object.entries(ledger.sourceUrls || {})) for (const [n, url] of Object.entries(urls)) {
    const s = page[id] && page[id].sources[n - 1];
    if (s && s.url !== url) out.sourceMoved.push(`${id}: source ${n} now points at ${s.url || 'no link'}, recorded as ${url}`);
  }
  const used = new Set();
  for (const c of ledger.claims) {
    const sec = page[c.section];
    if (!sec) { out.drift.push(`${c.id}: section "${c.section}" is not on the page`); continue; }
    if (!sec.text.includes(c.text)) out.drift.push(`${c.id}: sentence no longer on the page: "${c.text.slice(0, 70)}…"`);
    if (!STATUSES.includes(c.status)) out.status.push(`${c.id}: unknown status "${c.status}"`);
    // a claim the ledger holds as not verified must be hedged on the page itself, in the words given in pageSays
    if (c.status === 'not-verified' && (!c.pageSays || !sec.text.includes(c.pageSays))) out.status.push(`${c.id}: held as not verified, but the page does not hedge it (pageSays must quote the page's own hedge)`);
    for (const n of c.sources || []) {
      const s = sec.sources[n - 1];
      if (!s) { out.badSource.push(`${c.id}: cites source ${n}, but section "${c.section}" lists ${sec.sources.length}`); continue; }
      used.add(c.section + '#' + n);
      if (c.status === 'read' && s.summaryOnly && (c.sources || []).every((k) => sec.sources[k - 1]?.summaryOnly)) out.summaryAsRead.push(`${c.id}: marked read, but its only sources are read in summary only`);
    }
    if (c.quote) {
      const s = sec.sources[(c.quoteFrom || (c.sources || [])[0]) - 1];
      if (!s || !s.text.includes(c.quote)) out.quoteMissing.push(`${c.id}: the supporting quote "${c.quote.slice(0, 50)}…" is not in the source note on the page`);
    }
    if (c.status === 'read' && (!c.checkedBy || c.checkedBy === ledger.author)) out.selfReviewed.push(`${c.id}: marked read, but checked by ${c.checkedBy || 'nobody'}; a second reader must confirm it`);
    if ((c.sources || []).length === 0 && c.status === 'read') out.badSource.push(`${c.id}: marked read with no source`);
  }
  for (const id of ledger.sections) {
    const sec = page[id];
    if (!sec) { out.drift.push(`section "${id}" is not on the page`); continue; }
    for (const s of sec.sources) if (!used.has(id + '#' + s.n)) out.orphanSource.push(`${id}: source ${s.n} (${(s.url || s.text).slice(0, 60)}) supports no claim in the ledger`);
    // sentences with a number or a year that no claim covers: facts the ledger does not hold yet
    const claimed = ledger.claims.filter((c) => c.section === id).map((c) => c.text);
    for (const sent of sec.text.split(/(?<=[.!?])\s+(?=[A-Z“"(])/)) {
      if (/\d/.test(sent) && !/^(Play|Try it)/.test(sent) && !claimed.some((t) => sent.includes(t) || t.includes(sent))) out.uncovered.push(`${id}: "${sent.slice(0, 90)}${sent.length > 90 ? '…' : ''}"`);
    }
  }
  return out;
}
const FAILING = ['drift', 'badSource', 'quoteMissing', 'orphanSource', 'sourceMoved', 'status', 'summaryAsRead', 'selfReviewed'];
// "last verified" moves only when everything passes; a failing run leaves the old date standing.
const nextVerified = (prev, fails, now) => (fails.length === 0 ? now : prev || null);
function badge(stamp, waiting) {
  const b = stamp.byStatus, day = (d) => (d ? d.slice(0, 10) : 'never');
  const parts = [`${stamp.claims} claims checked against their sources: ${b.read} confirmed by a second reader, ${b['summary-only']} resting on summaries, ${b['not-verified']} not verified, ${b['own-measurement']} about the demos themselves.`,
    `Last verified: ${day(stamp.lastVerified)}` + (stamp.failures.length ? ` (${stamp.failures.length} open problem${stamp.failures.length > 1 ? 's' : ''} as of ${day(stamp.lastChecked)}).` : '.'),
    waiting ? `Corrections waiting: ${waiting.pending}${waiting.oldest ? ', oldest from ' + waiting.oldest : ''}.` : 'Corrections: none received (the queue is not open).'];
  return '<p class="ledger-stamp">' + parts.join(' ') + '</p>\n';
}
const failures = (r) => FAILING.flatMap((k) => r[k].map((p) => k + ': ' + p));

function main(argv) {
  // --dir <folder>: check a copy of the page folder instead (for agent-1's error-seeding harness);
  // a --dir run writes no stamp, and --json prints the failures as JSON for diffing against a baseline.
  const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
  const dir = opt('--dir');
  const name = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--dir') || (dir && path.basename(path.resolve(dir)));
  if (!name) { console.error('usage: node checked/ledger/ledger.js <page folder name> [--dir <copy of the folder>] [--no-tests] [--json]'); return 2; }
  const ledger = JSON.parse(fs.readFileSync(path.join(__dirname, 'claims', name + '.json'), 'utf8'));
  const html = fs.readFileSync(dir ? path.join(path.resolve(dir), path.basename(ledger.page)) : path.join(ROOT, ledger.page), 'utf8');
  const r = check(ledger, html);
  const fails = failures(r);
  if (dir) {
    if (argv.includes('--json')) console.log(JSON.stringify({ failures: fails, uncovered: r.uncovered }));
    else for (const f of fails) console.log('FAIL ' + f);
    return fails.length ? 1 : 0;
  }
  let tests = 'skipped';
  if (!argv.includes('--no-tests') && ledger.tests) {
    const t = spawnSync(process.execPath, ['--test', ...ledger.tests], { cwd: ROOT, encoding: 'utf8' });
    tests = t.status === 0 ? 'pass' : 'fail';
    if (t.status !== 0) fails.push('tests: ' + ledger.tests.join(' ') + ' failed');
  }
  for (const f of fails) console.log('FAIL ' + f);
  for (const u of r.uncovered) console.log('note uncovered fact ' + u);
  const now = new Date().toISOString();
  const stampFile = path.join(__dirname, 'out', name + '.json');
  const prev = fs.existsSync(stampFile) ? JSON.parse(fs.readFileSync(stampFile, 'utf8')) : {};
  const stamp = {
    page: ledger.page,
    pageSha256: crypto.createHash('sha256').update(html).digest('hex'),
    lastChecked: now,
    // a run that skipped the page's own tests cannot move "last verified"
    lastVerified: nextVerified(prev.lastVerified, tests === 'pass' ? fails : [...fails, 'tests not run'], now),
    claims: ledger.claims.length,
    byStatus: Object.fromEntries(STATUSES.map((s) => [s, ledger.claims.filter((c) => c.status === s).length])),
    sectionsCovered: ledger.sections,
    uncoveredFacts: r.uncovered.length,
    tests,
    failures: fails,
  };
  // Read-only unless asked: an audit that runs this must not change files (agent-5's run-all.js
  // hashes every file before and after). --stamp writes out/<page>.json and the badge.
  if (!argv.includes('--stamp')) {
    console.log(`${fails.length ? 'NOT VERIFIED' : 'verified'}: ${ledger.claims.length} claims in ${ledger.sections.length} sections, ${fails.length} failures, ${r.uncovered.length} uncovered facts noted (no stamp written; add --stamp to record it)`);
    return fails.length ? 1 : 0;
  }
  fs.mkdirSync(path.dirname(stampFile), { recursive: true });
  fs.writeFileSync(stampFile, JSON.stringify(stamp, null, 2) + '\n');
  // A plain-text line the page's owner may embed: what is checked, when, and what is waiting.
  const queueDir = path.join(__dirname, 'queue', name);
  const waiting = fs.existsSync(queueDir) ? require('./queue.js').validateDir(queueDir, require('./queue.js').loadLedgers(), now.slice(0, 10)) : null;
  fs.writeFileSync(path.join(__dirname, 'out', name + '.badge.fragment'), badge(stamp, waiting));
  console.log(`${fails.length ? 'NOT VERIFIED' : 'verified'}: ${ledger.claims.length} claims in ${ledger.sections.length} sections, ${fails.length} failures, ${r.uncovered.length} uncovered facts noted; last verified ${stamp.lastVerified || 'never'}`);
  return fails.length ? 1 : 0;
}

module.exports = { text, readPage, check, failures, nextVerified, badge, STATUSES };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
