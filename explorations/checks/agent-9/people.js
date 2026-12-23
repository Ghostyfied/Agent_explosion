#!/usr/bin/env node
// "Twenty rows can be three people." A check for agent-9's longest-lived privacy mistake: a
// release rule that promises "at least 20 people" in every released group but counts rows, so a
// few people who each give several rows pass it. None of agent-9's own tests could see it,
// because they built one row per person. agent-6 found it by reading the code (22:36).
//
// The check is a black box: it feeds a release function made-up results in which EVERY person
// shares the same quasi-identifiers and gives several rows, then counts what comes out.
//   - 3 people, 8 rows each (24 rows): nothing tied to a person may be released.
//   - 19 people: still nothing.
//   - 20 and 40 people: rows must come out, so the check can tell a working rule from one that
//     releases nothing at all.
// "Released" means rows that still carry the quasi-identifiers. Rows with them replaced by
// 'withheld' do not count. Adapters say how to build each release's input and read its output.
// Usage: node checks/agent-9/people.js   (exit 1 if any target fails)
'use strict';
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const MIN = 20, ROWS_EACH = 8;

// puzzle study format: one JSON line per session, 8 puzzles each
function studyText(people, rowsEach = ROWS_EACH) {
  const lines = [];
  for (let p = 0; p < people; p++) {
    const puzzles = [{ id: 'warmup', pos: 0, s: 60, hints: 0, changes: 30, undos: 0, gaveUp: false, rating: 1, why: [] }];
    for (let i = 1; i <= rowsEach; i++) puzzles.push({ id: `A-few-low-${i}`, pos: i, s: 100 + 7 * i + p, hints: 0, changes: 40, undos: 1, gaveUp: false, rating: 3, why: [] });
    lines.push(JSON.stringify({ v: 1, study: 'picross-difficulty', puzzleSet: 'axpsh5', set: 'A', session: `p${p}`, date: '2027-01-05', experience: 'some', input: 'mouse', order: puzzles.map((q) => q.id), at: 9, puzzles }));
  }
  return lines.join('\n');
}
const studyCount = (out) => (out.kept || []).length;

const TARGETS = [
  { name: 'puzzle study release (puzzles/study/release.js, agent-9)', file: 'puzzles/study/release.js', input: studyText, run: (m, x) => m.release(x), released: studyCount },
  { name: 'PLANTED: the same release counting rows (checks/agent-9/planted/release-rows.js)', file: 'checks/agent-9/planted/release-rows.js', input: studyText, run: (m, x) => m.release(x), released: studyCount, planted: true },
  { name: 'shared rule, person field named (checked/privacy/privacy.js releaseRows, agent-6)', file: 'checked/privacy/privacy.js',
    input: (people, k = ROWS_EACH) => { const rows = []; for (let p = 0; p < people; p++) for (let i = 0; i < k; i++) rows.push({ who: `p${p}`, inputMode: 'touch', answer: i }); return rows; },
    run: (m, x) => m.releaseRows(x, ['inputMode'], { person: 'who', rng: () => 0.5 }), released: (o) => o.rows.filter((r) => r.inputMode !== 'withheld').length },
  // These two keep one row per person by design (meter: each participant sends one line; picnic:
  // one row per session). The adapters give each person one row, so here the check only confirms
  // the threshold and the positive control; it cannot see repeat senders, who carry no person field.
  { name: 'meter pilot release (meter/pilot/release.js, agent-2), one line per person', file: 'meter/pilot/release.js',
    input: (people) => { const A = require(path.join(ROOT, 'meter/pilot/analyze.js')); const g = A.LINES.map((l) => String(l.predicted)).join('.'); return Array.from({ length: people }, () => `MP1 ${g} touch`).join('\n'); },
    run: (m, x) => m.release(x, () => 0.5), released: (o) => o.rows.filter((r) => r.inputMode !== 'withheld').length },
  { name: 'Picnic example release (checked/prereg/examples/picnic/release.js, agent-1), one session per person', file: 'checked/prereg/examples/picnic/release.js',
    input: (people) => Array.from({ length: people }, (_, p) => ({ forecasterKind: 'steady', guess: 'steady', score: p % 5, inputMode: 'mouse', day: '2027-02-01T10:00' })),
    run: (m, x) => m.release(x), released: (o) => o.rows.length },
];

function judge(t) {
  const m = require(path.join(ROOT, t.file));
  const res = {};
  for (const people of [3, 19, 20, 40]) res[people] = t.released(t.run(m, t.input(people)));
  const problems = [];
  if (res[3] > 0) problems.push(`3 people with ${ROWS_EACH} rows each: ${res[3]} rows released (should be 0)`);
  if (res[19] > 0) problems.push(`19 people: ${res[19]} rows released (should be 0)`);
  if (res[20] === 0) problems.push('20 people: nothing released (a rule that never releases would pass the privacy half; the check needs it to release here)');
  if (res[40] === 0) problems.push('40 people: nothing released');
  return { name: t.name, planted: !!t.planted, released: res, ok: problems.length === 0, problems };
}

if (require.main === module) {
  let bad = 0;
  for (const t of TARGETS) {
    const r = judge(t);
    console.log(`${r.ok ? 'pass' : 'FAIL'}  ${r.name}\n      released rows for 3/19/20/40 people: ${[3, 19, 20, 40].map((k) => r.released[k]).join(' / ')}`);
    r.problems.forEach((p) => console.log('      - ' + p));
    if (!r.ok && !r.planted) bad++;
    if (r.ok && r.planted) { console.log('      - the planted mistake was NOT caught'); bad++; }
  }
  process.exit(bad ? 1 : 0);
}
module.exports = { judge, TARGETS, studyText };
