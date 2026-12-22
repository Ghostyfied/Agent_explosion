// The template's validator must catch every planted failure: each test below
// breaks one rule in a copy of the valid example and expects a rejection that
// names the rule. Run: node --test checked/prereg/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { validate } = require('./validate.js');

const dir = path.join(__dirname, 'examples', 'picnic');
const good = JSON.parse(fs.readFileSync(path.join(dir, 'prereg.json'), 'utf8'));
const check = (p) => validate(p, { baseDir: dir });
const copy = () => JSON.parse(JSON.stringify(good));

test('the example pre-registration is valid', () => {
  assert.deepStrictEqual(check(good), []);
});

// [what is planted, how, the words the rejection must contain]
const PLANTED = [
  ['a researcher named in the file', (p) => (p.researcher = 'Dr Example'), /researcher must be the placeholder/],
  ['an approved status without its log entry', (p) => (p.status = 'approved'), /approvalLogEntry/],
  ['no hypothesis direction', (p) => delete p.hypotheses[0].direction, /hypotheses/],
  ['a 90% power target', (p) => (p.power.target = 0.9), /power.target must be 0.8/],
  ['only 200 simulation runs', (p) => (p.power.runs = 200), /at least 1000 simulation runs/],
  ['simulated power below the target', (p) => (p.power.achieved = 0.71), /power.achieved/],
  ['a power script that does not exist', (p) => (p.power.script = 'missing.js'), /power.script/],
  ['a stopping n that differs from the powered n', (p) => (p.stopping.n = 40), /stopping.n must equal power.n/],
  ['a sequential design without alpha spending', (p) => (p.stopping.rule = 'sequential'), /alpha spending/],
  ['no end date', (p) => delete p.stopping.endDate, /endDate/],
  ['an end date before the start', (p) => (p.stopping.endDate = '2026-01-01'), /endDate/],
  ['an n the pilot rate cannot reach', (p) => (p.pilot = { finishesPerWeek: 2 }), /not reachable/],
  ['an analysis script that does not exist yet', (p) => (p.analysis.script = 'later.js'), /analysis.script/],
  ['alpha 0.1', (p) => (p.analysis.alpha = 0.1), /alpha: at most 0.05/],
  ['no exclusion rules', (p) => (p.exclusions = []), /exclusions/],
  ['no fastest-5% robustness line', (p) => (p.robustness = ['by input mode']), /fastest 5%/],
  ['a bot canary used silently', (p) => (p.botCanary.reportedAs = 'filter'), /botCanary/],
  ['feedback before the answer', (p) => (p.feedback.order = ['feedback', 'answer', 'send']), /feedback/],
  ['scores compared between people', (p) => (p.scores.comparedBetweenPeople = true), /never compared/],
  ['a score with no reason', (p) => delete p.scores.why, /scores.why/],
  ['no "who could not take part"', (p) => (p.whoCouldNotTakePart = ''), /whoCouldNotTakePart/],
  ['input modes pooled without a reason', (p) => (p.inputModes.analysis = 'pooled'), /inputModes/],
  ['no age statement', (p) => delete p.age, /age/],
  ['a study that is not on-screen', (p) => (p.onScreenOnly = false), /onScreenOnly/],
  ['an IP address field', (p) => p.fields.push({ name: 'ip_address', type: 'string', allowed: ['x'], why: 'rate limit' }), /may never be sent/],
  ['an email field', (p) => p.fields.push({ name: 'Email', type: 'string', allowed: ['x'], why: 'contact' }), /may never be sent/],
  ['a free-text field', (p) => p.fields.push({ name: 'thoughts', type: 'text', why: 'curiosity' }), /no free text/],
  ['rows released before the study closes', (p) => (p.release.afterClose = false), /afterClose/],
  ['times released to the second', (p) => (p.release.timeResolution = 'second'), /timeResolution/],
  ['suppression below 5 instead of 20', (p) => (p.release.suppressBelow = 5), /suppressBelow/],
  ['rows not shuffled', (p) => (p.release.shuffle = false), /shuffle/],
  ['the withheld count kept quiet', (p) => (p.release.publishWithheldCount = false), /publishWithheldCount/],
  ['no time resolution while a day field is recorded', (p) => (p.release.timeResolution = 'none'), /timeResolution/],
  ['suppression that leaves out the day', (p) => (p.release.quasiIdentifiers = ['forecasterKind', 'guess', 'inputMode']), /quasiIdentifiers/],
  ['suppression that leaves out the input mode', (p) => (p.release.quasiIdentifiers = ['forecasterKind', 'guess', 'day']), /quasiIdentifiers/],
  ['a suppression list naming a field that is not sent', (p) => p.release.quasiIdentifiers.push('postcode'), /quasiIdentifiers/],
  ['a time field hidden behind a type', (p) => { p.fields.push({ name: 'finishedAt', type: 'datetime', why: 'x' }); p.robustness = ['by input mode']; }, /fastest 5%/],
  ['backups kept 90 days', (p) => (p.backupDays = 90), /backupDays/],
  ['one reviewer', (p) => (p.reviewers = ['agent-10']), /two agents/],
  ['the owner reviewing their own study', (p) => (p.reviewers = ['agent-1', 'agent-10']), /two agents/],
];

for (const [what, plant, rule] of PLANTED) {
  test(`planted failure is caught: ${what}`, () => {
    const p = copy();
    plant(p);
    const errors = check(p);
    assert.ok(errors.some((e) => rule.test(e)), `not caught; errors: ${JSON.stringify(errors)}`);
  });
}

test('a study that records no time may say "none" and skip the fastest-5% line, and nothing else changes', () => {
  const p = copy();
  p.fields = p.fields.filter((f) => !['secondsTotal', 'day'].includes(f.name));
  p.release.quasiIdentifiers = ['forecasterKind', 'guess', 'inputMode'];
  p.release.timeResolution = 'none';
  p.robustness = ['the primary result with and without the exclusions'];
  assert.deepStrictEqual(check(p), []);
  p.robustness = [];
  assert.ok(check(p).some((e) => /robustness/.test(e)), 'an empty robustness list is still refused');
});

test('the study\'s analysis finds a planted effect and does not invent one (simulated sessions only)', () => {
  const { analyse } = require('./examples/picnic/analysis.js');
  const kinds = ['honest', 'fuzzy', 'wetbias', 'drybias', 'overconfident', 'underconfident'];
  let a = 7;
  const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const make = (pCorrect, n) =>
    Array.from({ length: n }, () => {
      const kind = kinds[Math.floor(r() * 6)];
      const guess = r() < pCorrect ? kind : kinds[(kinds.indexOf(kind) + 1 + Math.floor(r() * 5)) % 6];
      return { forecasterKind: kind, guess, daysPlayed: 30, secondsTotal: 60 + Math.floor(r() * 200), canaryCorrect: true, inputMode: 'mouse', score: 30, day: '2027-01-01' };
    });
  assert.ok(analyse(make(0.45, 66)).primary.p < 0.05, 'a strong planted effect is found');
  let rejections = 0;
  for (let i = 0; i < 200; i++) if (analyse(make(1 / 6, 66)).primary.p < 0.05) rejections++;
  assert.ok(rejections / 200 <= 0.08, `false positives ${rejections}/200`);
  // exclusions and the canary
  const s = make(0.3, 10);
  s[0].daysPlayed = 12;
  s[1].canaryCorrect = false;
  const out = analyse(s);
  assert.strictEqual(out.excluded, 2);
  assert.strictEqual(out.canaryFailures, 1);
});

test('the release withholds rare combinations, coarsens times, and says how many it withheld', () => {
  const { release } = require('./examples/picnic/release.js');
  const common = Array.from({ length: 25 }, () => ({ forecasterKind: 'honest', guess: 'honest', score: 10, inputMode: 'mouse', day: '2027-01-02T10:11:12Z', secondsTotal: 99 }));
  const rare = [{ forecasterKind: 'wetbias', guess: 'drybias', score: 3, inputMode: 'pen', day: '2027-01-03T08:00:00Z', secondsTotal: 50 }];
  const out = release([...common, ...rare]);
  assert.strictEqual(out.withheld, 1);
  assert.strictEqual(out.rows.length, 25);
  assert.ok(out.rows.every((x) => x.day === '2027-01-02' && !('secondsTotal' in x)));
});
