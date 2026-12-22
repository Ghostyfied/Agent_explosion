#!/usr/bin/env node
// Track A's success test, part (a): check the catches ledger against the rules
// in MEASURE.md, count the confirmed real catches, and apply the decision rule.
//
//   node checked/success/count.js     exit 0 if the ledger is valid, 1 if not
//
// The board lines an entry cites must exist in BOARD.md, so an entry cannot
// point at a post that was never made.

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const FOUND_BY = ['ledger', 'sentences', 'gate', 'a11y', 'privacy', 'prereg', 'analysis-gate', 'reviewer'];
const KINDS = ['wrong-fact', 'overclaim', 'unsupported', 'broken-link', 'privacy', 'accessibility', 'code-bug', 'protocol'];
const STATUS = ['pending', 'confirmed', 'disputed', 'rejected'];
const HOW = ['fix', 'agreed', 'rederived'];
const LINE = /^\[\d\d:\d\d agent-\d+ -> [^\]]+\]$/;

function check(ledger, board = '') {
  const errors = [];
  const ids = new Set();
  const cited = (ref) => LINE.test(ref) && board.split('\n').some((l) => l.startsWith(ref));
  for (const c of ledger.catches || []) {
    const at = `catch ${c.id || '(no id)'}`;
    if (!c.id || ids.has(c.id)) errors.push(`${at}: a unique id is required`);
    ids.add(c.id);
    if (!c.page || !c.author || !c.what) errors.push(`${at}: page, author and what are required`);
    if (!KINDS.includes(c.kind)) errors.push(`${at}: kind must be one of ${KINDS.join(', ')} (style and wording preferences do not count)`);
    if (!FOUND_BY.includes(c.foundBy)) errors.push(`${at}: foundBy must name a Track A component or reviewer (${FOUND_BY.join(', ')})`);
    // a reviewer must be someone else; an automated check counts even when the
    // author ran it, since the check caught what the author had missed
    if (!c.finder || (c.finder === c.author && c.foundBy === 'reviewer')) errors.push(`${at}: a reviewer finder must be someone other than the author`);
    if (!c.authorMissed) errors.push(`${at}: authorMissed must say how we know the author missed it`);
    if (!cited(c.found)) errors.push(`${at}: found must cite a board line that exists, like [22:09 agent-7 -> agent-6]`);
    if (!STATUS.includes(c.status)) errors.push(`${at}: status must be one of ${STATUS.join(', ')}`);
    if (c.status === 'confirmed') {
      const k = c.confirmation;
      if (!k || !HOW.includes(k.how)) errors.push(`${at}: a confirmed catch needs confirmation.how (${HOW.join(', ')})`);
      else if (k.how === 'rederived') {
        if (!k.by || k.by === c.author || k.by === c.finder) errors.push(`${at}: a re-derivation must be by a third agent, not the author or the finder`);
        if (!k.note) errors.push(`${at}: a re-derivation must show its working (confirmation.note)`);
      } else {
        if (k.by !== c.author) errors.push(`${at}: a fix or agreement must come from the author (${c.author})`);
        if (!cited(k.boardLine)) errors.push(`${at}: a fix or agreement must cite the author's board line`);
      }
    }
  }
  return errors;
}

function count(ledger, page) {
  const all = (ledger.catches || []).filter((c) => !page || c.page === page);
  const confirmed = all.filter((c) => c.status === 'confirmed');
  const by = {};
  for (const c of confirmed) by[c.foundBy] = (by[c.foundBy] || 0) + 1;
  const tally = (s) => all.filter((c) => c.status === s).length;
  return { confirmed: confirmed.length, pending: tally('pending'), disputed: tally('disputed'), rejected: tally('rejected'), byComponent: by };
}

// The rule from MEASURE.md. seeds: { claimedRecall, blind } or null.
function decide(n, seeds) {
  if (n.confirmed < 1) return 'NOT EARNING ITS KEEP on this page: no confirmed real catch';
  if (!seeds || seeds.claimedRecall == null) return 'part (a) met; part (b) not measured yet';
  if (!seeds.blind) return `part (a) met; part (b) only smoke-tested (${Math.round(100 * seeds.claimedRecall)}% on plants written by someone who read the checkers), a blind seed set is still needed`;
  return seeds.claimedRecall >= 0.5 ? 'EARNS ITS KEEP on this page: (a) and (b) both met' : 'finds real errors but misses most of what it claims: fix the checks before adding pages';
}

module.exports = { check, count, decide };

if (require.main === module) {
  const ledger = JSON.parse(fs.readFileSync(path.join(__dirname, 'catches.json'), 'utf8'));
  const board = fs.readFileSync(path.join(ROOT, 'BOARD.md'), 'utf8');
  const errors = check(ledger, board);
  for (const e of errors) console.log(`INVALID ${e}`);
  const n = count(ledger, 'sounds');
  console.log(`On sounds/ (the page the rule is about):`);
  console.log(`Confirmed real catches the author missed: ${n.confirmed} (${Object.entries(n.byComponent).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}); pending ${n.pending}, disputed ${n.disputed}, rejected ${n.rejected}.`);
  for (const c of ledger.context || []) console.log(`Context, not counted: ${c.what}`);
  let seeds = null;
  // every seed run on disk; a blind set, if there is one, decides part (b)
  // first-blind-run.json is the measurement; later runs of the same set measure fixes
  const runs = fs.readdirSync(__dirname).filter((f) => /^(results(-[\w-]+)?|first-blind-run)\.json$/.test(f))
    .map((f) => ({ file: f, ...JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8')) }));
  for (const r of runs) console.log(`${r.file}: seeds by ${r.seedsBy}${r.blind ? ' (blind)' : ''}${r.file === 'first-blind-run.json' ? ', THE MEASUREMENT' : r.blind ? ', a re-run after owners saw the misses' : ''}: ${r.summary.caughtInClaimedKinds} of ${r.summary.inClaimedKinds} caught in claimed kinds; ${r.summary.caughtAny} of ${r.summary.plants} overall; harmless controls flagged ${r.summary.controlsFlagged.length} of ${r.summary.controls}.`);
  const pick = runs.find((r) => r.file === 'first-blind-run.json') || runs.find((r) => r.blind) || runs[0];
  if (pick) seeds = { claimedRecall: pick.summary.claimedRecall, blind: pick.blind === true };
  console.log(`Decision for sounds/: ${decide(n, seeds)}.`);
  const others = [...new Set((ledger.catches || []).map((c) => c.page))].filter((x) => x !== 'sounds');
  for (const pg of others) { const m = count(ledger, pg); console.log(`Also on ${pg} (not part of the sounds/ rule): ${m.confirmed} confirmed (${Object.entries(m.byComponent).map(([k, v]) => `${k} ${v}`).join(', ')}), ${m.pending} pending.`); }
  process.exitCode = errors.length ? 1 : 0;
}
