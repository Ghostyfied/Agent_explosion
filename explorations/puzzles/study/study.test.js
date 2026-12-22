'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./deduce.js');
const { parseResults, analyze } = require('./analyze.js');
const { simulate } = require('./simulate.js');
const U = -1, E = 0, F = 1;

test('deduction kinds follow their definitions', () => {
  assert.strictEqual(D.kindOf([3, 1], [U, U, U, U, U], 5), 'exact');      // 3 + 1 + 1 gap = 5
  assert.strictEqual(D.kindOf([], [U, U, U], 3), 'exact');                 // clue 0
  assert.strictEqual(D.kindOf([4], [U, U, U, U, U, U], 6), 'overlap');     // nothing known yet
  assert.strictEqual(D.kindOf([2], [U, F, F, U, U], 5), 'finish');         // both filled cells found
  assert.strictEqual(D.kindOf([3], [U, E, U, U, U], 5), 'reason');         // needs another line's empty
  // and the line solver agrees with them
  assert.deepStrictEqual(D.solveLine([4], [U, U, U, U, U, U]), [U, U, F, F, U, U]);
  assert.deepStrictEqual(D.solveLine([2], [U, F, F, U, U]), [E, F, F, E, E]);
});

test('step-by-step solving decides every cell of a fair puzzle and counts kinds', () => {
  const g = [[1, 1, 0, 1], [0, 1, 1, 1], [1, 0, 0, 0], [1, 1, 1, 1]];
  const s = D.steps(D.cluesOf(g));
  assert.ok(s.solved);
  assert.deepStrictEqual(s.grid, g);
  assert.strictEqual(s.steps.length, Object.values(s.counts).reduce((a, b) => a + b));
  // steps prefer the easiest kind available: all exact lines come before anything else
  const kinds = s.steps.map((x) => x.kind);
  assert.ok(kinds.lastIndexOf('exact') < kinds.indexOf('reason'));
});

test('puzzles.js is what build.js makes, and the design cells really differ', () => {
  require('./puzzles.js');
  const S = globalThis.STUDY;
  assert.strictEqual(S.puzzles.length, 16);
  for (const set of S.sets) {
    const mine = S.puzzles.filter((p) => p.set === set);
    assert.strictEqual(mine.length, 8, `set ${set} has eight puzzles`);
    for (const cell of ['few-low', 'few-high', 'many-low', 'many-high']) assert.strictEqual(mine.filter((p) => p.cell === cell).length, 2, `${set} ${cell}`);
  }
  assert.strictEqual(new Set(S.puzzles.map((p) => p.rows.join())).size, 16, 'no puzzle appears twice');
  const { choose } = require('./build.js');
  const again = choose();
  assert.deepStrictEqual(again.puzzles.map((p) => p.grid.map((r) => r.join(''))), S.puzzles.map((p) => p.rows));
  const t = S.thresholds;
  for (const p of S.puzzles) {
    const grid = p.rows.map((r) => [...r].map(Number));
    assert.ok(D.features(grid).solved, `${p.id} is fair`);
    if (p.cell.startsWith('few')) assert.ok(p.steps <= t.fewMax); else assert.ok(p.steps >= t.manyMin);
    if (p.cell.endsWith('low')) assert.ok(p.reasonShare <= t.lowMax); else assert.ok(p.reasonShare >= t.highMin);
  }
});

test('analyze.js finds results inside pasted text, once per session', () => {
  const [one, two] = simulate(2, 1, 0);
  const text = `hi! here are mine: ${JSON.stringify(one)}\nthanks\n${JSON.stringify(one)} and a {broken one\n${JSON.stringify(two)} {"other":"json"}`;
  const found = parseResults(text);
  assert.deepStrictEqual(found.map((s) => s.session), [one.session, two.session]);
});

test('analyze.js recovers a planted effect as a time ratio, and finds none when none is planted', () => {
  const planted = analyze(simulate(30, 1.0, 0));
  // planted: log time rises 1.0 per unit of reasoning share; the cells differ by about 0.33
  const ratio = Math.exp(planted.design.time.reason.estimate);
  assert.ok(ratio > 1.25 && ratio < 1.55, `about 39% slower, got ${ratio}`);
  assert.ok(planted.design.time.reason.ci90[0] > 0);
  assert.ok(Math.abs(planted.design.time.steps.estimate) < 0.12, 'no steps effect was planted');
  const none = analyze(simulate(30, 0, 0, 99));
  for (const k of ['steps', 'reason']) {
    const [lo, hi] = none.design.time[k].ci90;
    assert.ok(lo < 0.1 && hi > -0.1, `${k}: ${lo}..${hi} should sit around 0`);
  }
});

test('give-ups cannot hide an effect: the rank check counts them as the slowest', () => {
  // slow solvers give up on puzzles that take them more than 1.6 times their usual time
  const sessions = simulate(30, 2.0, 0, 5, 1.6);
  assert.ok(sessions.some((s) => s.puzzles.some((r) => r.gaveUp)), 'some give-ups were simulated');
  const a = analyze(sessions);
  assert.ok(a.design.rank.reason.ci90[0] > 0, 'the rank check still sees reasoning as slower');
  const gaveUp = a.cellRates['few-high'].gaveUp + a.cellRates['many-high'].gaveUp, gaveUpLow = a.cellRates['few-low'].gaveUp + a.cellRates['many-low'].gaveUp;
  assert.ok(gaveUp > gaveUpLow, 'and give-ups gather where the planted effect is');
});

test('a person who gave up a whole cell is left out of that contrast instead of skewing it', () => {
  const [one] = simulate(1, 0, 0);
  for (const r of one.puzzles) if (r.id.includes('many-low')) { r.gaveUp = true; }
  const a = analyze([one]);
  assert.strictEqual(a.design.time.n, 0);
  assert.strictEqual(a.design.rank.n, 1, 'the rank version still uses them');
});

test('the study page loads nothing from elsewhere and sends nothing', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /src="https?:|href="https?:|fetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.userAgent/);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(scripts, ['deduce.js', 'puzzles.js', 'pilot-config.js']);
});

test('no two puzzles of the study look alike, as is, mirrored, flipped or turned half-way', () => {
  require('./puzzles.js');
  const { apart } = require('./build.js');
  const P = globalThis.STUDY.puzzles.map((p) => p.rows.map((r) => [...r].map(Number)));
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) assert.ok(apart(P[i], P[j]) >= 30, `${i} and ${j}`);
});

test("agent-10's independent solver agrees: every study puzzle is fair, unique, and takes the same passes", (t) => {
  let M;
  try { M = require('../measurements/solver.js'); } catch (e) { t.skip('agent-10\'s measurements/solver.js is not here'); return; }
  require('./puzzles.js');
  for (const p of [globalThis.STUDY.warmup, ...globalThis.STUDY.puzzles]) {
    const g = p.rows.map((r) => [...r].map(Number));
    const cl = M.cluesOf(g);
    const r = M.propagate(cl, M.blank(cl));
    assert.ok(r.solved, `${p.id}: line logic finishes it`);
    assert.strictEqual(r.passes, p.passes, `${p.id}: passes`);
    const c = M.countSolutions(cl, null, { limit: 2 });
    assert.ok(c.complete && c.count === 1, `${p.id}: exactly one solution`);
  }
});

test('results made with another version of the puzzles are set aside, and counted', () => {
  const [a, b] = simulate(2, 1, 0);
  b.puzzleSet = 999;
  const found = parseResults(JSON.stringify(a) + '\n' + JSON.stringify(b));
  assert.deepStrictEqual(found.map((s) => s.session), [a.session]);
  assert.strictEqual(found.otherVersion, 1);
});

test('the checks drop what they say they drop: hinted, resumed and long-idle solves', () => {
  const sessions = simulate(12, 1.0, 0);
  // on every high-reasoning puzzle someone used a hint or resumed; the checks must leave those out
  sessions.forEach((s, i) => s.puzzles.forEach((r) => { if (r.id.includes('high')) { if (i % 2) r.hints = 1; else r.resumed = 1; } }));
  const a = analyze(sessions);
  assert.strictEqual(a.design.timeNoHints.n, 6, 'half the people hinted every high puzzle');
  assert.strictEqual(a.design.timeSteady.n, 6, 'the other half resumed them');
  const b = analyze(simulate(4, 1.0, 0).map((s) => { s.puzzles.forEach((r) => { if (r.id.includes('few-high')) r.idle = 400; }); return s; }));
  assert.strictEqual(b.design.timeSteady.n, 0, 'a 400-second stretch without a move drops those solves');
});

test('a puzzle sent twice in one session counts once', () => {
  const [one] = simulate(1, 0, 0);
  const extra = { ...one.puzzles.find((r) => r.id !== 'warmup'), s: 9999 };
  one.puzzles.push(extra);
  const a = analyze([one]);
  assert.strictEqual(a.perPuzzle.find((p) => p.id === extra.id).n, 1);
});

test('the pre-registered sign-flip test is exact: with every person positive, p is 1 / 2^n', () => {
  const a = analyze(simulate(5, 4.0, 0, 11)); // a huge effect: all five people slower on high-reasoning puzzles
  assert.strictEqual(a.decision.prediction1.n, 5);
  assert.strictEqual(a.decision.prediction1.p, 1 / 32);
  assert.ok(a.decision.prediction1.supported);
});

test('the decision rule does not cry wolf: with nothing planted, "supported" stays near 5% (300 simulated studies)', () => {
  let sup = 0;
  for (let k = 0; k < 300; k++) if (analyze(simulate(12, 0, 0, 20000 + k), { bootstrap: 0 }).decision.prediction1.supported) sup++;
  assert.ok(sup / 300 <= 0.09, `false alarms ${sup}/300`); // exact test: at most 5% in expectation; 9% leaves room for chance in 300 runs
});

test('the bot canary: a warm-up solved in under 5 seconds is counted and left out', () => {
  const [a, b] = simulate(2, 0, 0);
  b.puzzles.find((r) => r.id === 'warmup').s = 2;
  const res = analyze([a, b], { bootstrap: 0 });
  assert.strictEqual(res.canaryExcluded, 1);
  assert.strictEqual(res.people.length, 1);
});

test('release.js: no session codes, dates to the day, rare combinations withheld and counted', () => {
  const { release } = require('./release.js');
  const sessions = simulate(30, 0, 0);
  const { kept, withheld } = release(sessions.map((s) => JSON.stringify(s)).join('\n'));
  assert.ok(kept.length + withheld === 30 * 8);
  assert.ok(kept.every((r) => !('session' in r) && !('person' in r) && !('seconds' in r) && /^\S+$/.test(r.date)));
});

test('release.js counts people, not rows: 3 people x 8 rows sharing a rare combination are withheld', () => {
  const { release } = require('./release.js');
  const sessions = simulate(3, 0, 0).map((s) => ({ ...s, date: '2027-01-02', experience: 'lots', input: 'mouse', puzzles: s.puzzles.map((r) => ({ ...r, via: 'pen' })), set: 'A' }));
  const { kept, withheld } = release(sessions.map((s) => JSON.stringify(s)).join('\n'));
  assert.strictEqual(kept.length, 0);
  assert.strictEqual(withheld, 24);
});

test('the pre-registration file passes the lab validator', (t) => {
  let V;
  try { V = require('../../checked/prereg/validate.js'); } catch (e) { t.skip('checked/prereg is not here'); return; }
  const errs = V.validate(JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'prereg.json'), 'utf8')), { baseDir: __dirname });
  assert.deepStrictEqual(errs, []);
});

test('beyond 16 people the sign-flip test uses random flips and stays valid: p is never 0', () => {
  const a = analyze(simulate(20, 4.0, 0, 13), { bootstrap: 0 });
  assert.strictEqual(a.decision.prediction1.n, 20);
  assert.ok(a.decision.prediction1.p > 0 && a.decision.prediction1.p < 0.001);
});
