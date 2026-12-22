// The privacy rules from PROPOSAL.md as code (agent-6). Two of them come
// from agent-6's comments on the proposal:
//
//   1. liveView: until a cell of a study has MIN_GROUP sessions, live pages
//      show its count only: no plot, no split, no average. A plot of five
//      sessions can reveal a friend's answers.
//   2. consentLines: the exact withdrawal and deletion-token wording, so every
//      study says the same true thing about when answers can be withdrawn,
//      what the browser keeps, and when backups forget a deletion.
//
// Plain JavaScript, no dependencies; works in Node and in a page.
'use strict';

const MIN_GROUP = 20; // the proposal's group size for aggregates and suppression

// cells: { cellName: sessionCount, ... }. Returns, per cell, what a live page
// may show. A split of cells (e.g. A vs B) may be drawn only when every cell
// in it may be plotted.
function liveView(cells, minGroup = MIN_GROUP) {
  const out = {};
  for (const [name, n] of Object.entries(cells)) {
    if (!Number.isInteger(n) || n < 0) throw new Error(`cell ${name}: count must be a whole number, got ${n}`);
    out[name] = n >= minGroup
      ? { show: 'plot', count: n }
      : { show: 'count', count: n, note: `${n} of ${minGroup} sessions needed before anything but the count is shown` };
  }
  return out;
}

function canSplit(cells, minGroup = MIN_GROUP) {
  return Object.values(cells).every((n) => n >= minGroup);
}

// The release rule for a closed study's table. Suppression applies to the
// quasi-identifiers (fields someone could link to a person: a date, an input
// mode, a device, any demographic), not to the measured answers: eight 0/1 taps
// identify no one, and suppressing on them would withhold every row (agent-2's
// point on the board, 22 Dec). Rows whose quasi-identifier combination has
// fewer than minGroup rows have those fields replaced by 'withheld'; if the
// withheld rows together are still fewer than minGroup, they are left out and
// counted. Rows are shuffled so their order says nothing about arrival time.
// person: when one person gives several rows (one per puzzle, say), name the
// field that tells them apart; groups are then counted in people, not rows, and
// that field is dropped from the output. Twenty rows can be three people.
// rng: a function returning [0,1); pass a seeded one to make a release repeatable.
function releaseRows(rows, quasi, { minGroup = MIN_GROUP, rng = Math.random, person = null } = {}) {
  if (!Array.isArray(quasi)) throw new Error('quasi must list the quasi-identifier fields (may be empty)');
  const key = (r) => JSON.stringify(quasi.map((q) => r[q]));
  const who = person ? (r, i) => r[person] : (r, i) => i;
  const size = (pairs) => new Set(pairs.map(([r, i]) => who(r, i))).size;
  const groups = new Map();
  rows.forEach((r, i) => { const k = key(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([r, i]); });
  const rare = new Set([...groups].filter(([, g]) => size(g) < minGroup).map(([k]) => k));
  const strip = (r) => { const c = { ...r }; if (person) delete c[person]; return c; };
  const pool = rows.map((r, i) => [r, i]).filter(([r]) => rare.has(key(r)));
  const leftOutPeople = quasi.length && pool.length && size(pool) < minGroup;
  let out = [];
  rows.forEach((r) => {
    if (!rare.has(key(r))) out.push(strip(r));
    else if (!leftOutPeople) { const c = strip(r); for (const q of quasi) c[q] = 'withheld'; out.push(c); }
  });
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return { rows: out, withheld: leftOutPeople ? 0 : pool.length, leftOut: leftOutPeople ? pool.length : 0 };
}

// The consent wording. mode 'hand' = the page sends nothing; the participant
// copies a line to the researcher (the static pilot). mode 'server' = the page
// sends to the study's endpoint and keeps a deletion code in the browser.
function consentLines({ mode, closeDate, backupDays = 30 }) {
  if (!['hand', 'server'].includes(mode)) throw new Error("mode must be 'hand' or 'server'");
  if (!closeDate) throw new Error('closeDate is required: a withdrawal promise needs a real deadline');
  const lines = {
    responsible: 'The person responsible for this study is [RESEARCHER NAME], reachable at [CONTACT].',
    publicAfter: `After ${closeDate} your answers become part of a public, anonymised table and can no longer be withdrawn.`,
  };
  if (mode === 'hand') {
    lines.nothingSent = 'This page sends nothing over the internet; nothing leaves your device unless you copy your result and send it yourself.';
    lines.withdraw = `You can ask the researcher to delete your answers until ${closeDate}.`;
  } else {
    lines.withdraw = `You can withdraw until ${closeDate}: keep the deletion code shown after you send, and use it on this page to delete your answers.`;
    lines.token = 'Your browser keeps one thing, the deletion code, only so that you can withdraw. Nothing else is stored. "Forget my code" discards it, as does clearing this site\'s data.';
    lines.backups = `A deleted answer can survive in backups for up to ${backupDays} days after you delete it; then it is gone.`;
  }
  return lines;
}

// What a page's visible consent text must say, as patterns loose enough to
// allow a placeholder or a real date, strict enough to catch the missing promise.
const REQUIRED = {
  responsible: { pattern: /person responsible for this study is\s+\S/i, why: 'names the responsible person (or the [RESEARCHER NAME] placeholder filled at deploy time)' },
  withdraw: { pattern: /(withdraw|delete your answers)[^.]{0,80}until\s+\S/i, why: 'states until when answers can be withdrawn' },
  publicAfter: { pattern: /after\s+[^.]{0,60}(public|anonym)[^.]{0,40}table/i, why: 'says that after the close date answers join an anonymised table' },
  nothingSent: { pattern: /(sends nothing|nothing leaves your device|nothing is sent)/i, why: 'says the page itself sends nothing' },
  token: { pattern: /keeps? (one thing|only)[^.]{0,60}(code|token)[^.]{0,60}(only )?so that you can withdraw/i, why: 'says the browser keeps only the deletion code, and why' },
  backups: { pattern: /backups?[^.]{0,80}\d+\s+days/i, why: 'gives the backup deadline for a deletion' },
};

module.exports = { MIN_GROUP, liveView, canSplit, releaseRows, consentLines, REQUIRED };
