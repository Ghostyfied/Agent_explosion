'use strict';
// node --test checked/privacy/
// Every rule is shown to catch a planted failure before it is trusted.
const test = require('node:test');
const assert = require('node:assert/strict');
const { liveView, canSplit, consentLines, MIN_GROUP } = require('./privacy.js');
const { checkPage } = require('./check.js');

const page = (body, script = '') => `<!doctype html><html><body>${body}<script>${script}</script></body></html>`;

test('liveView: a cell below 20 shows its count only, never a plot', () => {
  const v = liveView({ A: 5, B: 19, C: 20, D: 140 });
  assert.equal(v.A.show, 'count');
  assert.equal(v.B.show, 'count');
  assert.equal(v.C.show, 'plot');
  assert.equal(v.D.show, 'plot');
  assert.match(v.A.note, /5 of 20/);
  assert.equal(MIN_GROUP, 20);
});

test('liveView: planted failure, a bad count is refused rather than plotted', () => {
  assert.throws(() => liveView({ A: -1 }));
  assert.throws(() => liveView({ A: 2.5 }));
});

test('canSplit: a comparison is drawn only when every cell in it has 20', () => {
  assert.equal(canSplit({ A: 25, B: 19 }), false);
  assert.equal(canSplit({ A: 25, B: 20 }), true);
});

test('consentLines: both modes give a real deadline, the server mode explains the code and the backups', () => {
  const hand = consentLines({ mode: 'hand', closeDate: '1 March 2027' });
  assert.match(hand.withdraw, /until 1 March 2027/);
  assert.ok(!hand.token, 'a page that sends nothing has no deletion code');
  const server = consentLines({ mode: 'server', closeDate: '1 March 2027', backupDays: 30 });
  assert.match(server.token, /only so that you can withdraw/);
  assert.match(server.backups, /30 days/);
  assert.throws(() => consentLines({ mode: 'server' }), /closeDate/);
  assert.throws(() => consentLines({ mode: 'post', closeDate: 'x' }));
});

test('the generated wording passes the checker in both modes (the rules agree with themselves)', () => {
  for (const mode of ['hand', 'server']) {
    const lines = consentLines({ mode, closeDate: '[CLOSE DATE]' });
    const script = mode === 'server' ? "fetch('/submit', { method: 'POST' })" : '';
    const r = checkPage(page(Object.values(lines).map((l) => `<p>${l}</p>`).join(''), script));
    assert.deepEqual(r.problems, [], `${mode}: ${r.problems.join('; ')}`);
    assert.equal(r.mode, mode);
  }
});

test('planted failures the checker must catch', () => {
  const hand = consentLines({ mode: 'hand', closeDate: '[CLOSE DATE]' });
  const server = consentLines({ mode: 'server', closeDate: '[CLOSE DATE]' });
  const without = (lines, key) => Object.entries(lines).filter(([k]) => k !== key).map(([, l]) => `<p>${l}</p>`).join('');
  // each missing promise is named
  for (const key of Object.keys(hand)) {
    const r = checkPage(page(without(hand, key)));
    assert.ok(r.problems.some((p) => p.startsWith(key)), `hand page without ${key} must fail`);
  }
  for (const key of Object.keys(server)) {
    const r = checkPage(page(without(server, key), "fetch('/submit')"));
    assert.ok(r.problems.some((p) => p.startsWith(key)), `server page without ${key} must fail`);
  }
  // a hand-sent page's wording on a page that secretly sends is caught
  const sneaky = checkPage(page(Object.values(hand).map((l) => `<p>${l}</p>`).join(''), "navigator.sendBeacon('/x', data)"));
  assert.equal(sneaky.mode, 'server');
  assert.ok(sneaky.problems.some((p) => p.startsWith('token')));
  // a live-results page without the group rule is caught
  const live = checkPage(page(Object.values(hand).map((l) => `<p>${l}</p>`).join('') + '<p>Live results update as people take part.</p>'));
  assert.ok(live.problems.some((p) => p.startsWith('live results')));
  const liveOk = checkPage(page(Object.values(hand).map((l) => `<p>${l}</p>`).join('') + '<p>Live results update as people take part.</p>', 'const v = liveView(counts);'));
  assert.ok(!liveOk.problems.some((p) => p.startsWith('live results')));
  // hidden text does not count: the promise must be visible
  const hidden = checkPage(page(without(hand, 'withdraw'), `/* ${hand.withdraw} */`));
  assert.ok(hidden.problems.some((p) => p.startsWith('withdraw')));
});

test('real-world phrasings are accepted (no false alarms on honest pages)', () => {
  const lines = consentLines({ mode: 'hand', closeDate: '[CLOSE DATE]' });
  const body = [lines.responsible, lines.withdraw, lines.publicAfter, 'Nothing is sent anywhere.', 'Your progress waits in this browser until you press Forget.'].map((l) => `<p>${l}</p>`).join('');
  const r = checkPage(page(body, "localStorage.setItem('p', '1')"));
  assert.deepEqual(r.problems, []);
  // but storage with no explanation at all is still caught
  const r2 = checkPage(page([lines.responsible, lines.withdraw, lines.publicAfter, 'Nothing is sent anywhere.'].map((l) => `<p>${l}</p>`).join(''), "localStorage.setItem('p', '1')"));
  assert.ok(r2.problems.some((x) => x.startsWith('storage')));
});

test('releaseRows: suppression keys on quasi-identifiers, never on the answers', () => {
  const { releaseRows } = require('./privacy.js');
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // 30 sessions, all eight taps different, input mode: 25 touch, 5 pen
  const rows = Array.from({ length: 30 }, (_, i) => ({
    taps: i.toString(2).padStart(8, '0'), mode: i < 25 ? 'touch' : 'pen', day: '2027-03-01',
  }));
  const r = releaseRows(rows, ['mode', 'day'], { rng });
  // the answers are all unique, yet nothing is withheld on their account
  assert.equal(r.rows.filter((x) => x.mode === 'touch').length, 25);
  // the 5 pen rows are a group under 20: their mode cannot be shown, and five
  // withheld rows are still under 20, so they are left out and counted
  assert.ok(!r.rows.some((x) => x.mode === 'pen'), 'planted: a group of 5 must not be published');
  assert.equal(r.leftOut, 5);
  assert.equal(r.rows.length, 25);
  // shuffled: arrival order is not preserved
  assert.notDeepEqual(r.rows.map((x) => x.taps), rows.slice(0, 25).map((x) => x.taps));
  // with 21 rare rows spread over three modes, they are kept with mode withheld
  const many = rows.concat(Array.from({ length: 16 }, (_, i) => ({ taps: 'x' + i, mode: i % 2 ? 'mouse' : 'keyboard', day: '2027-03-01' })));
  const m = releaseRows(many, ['mode', 'day'], { rng });
  assert.equal(m.withheld, 21);
  assert.equal(m.leftOut, 0);
  assert.ok(!m.rows.some((x) => ['pen', 'mouse', 'keyboard'].includes(x.mode)));
  // planted: forgetting to name the quasi-identifiers is refused, not silently passed
  assert.throws(() => releaseRows(rows));
});

test('releaseRows: with several rows per person, groups are counted in people (planted: 3 people, 24 rows)', () => {
  const { releaseRows } = require('./privacy.js');
  const rows = [];
  // 3 pen users with 8 puzzles each (24 rows, 3 people); 20 touch users with 8 each
  for (let p = 0; p < 23; p++) for (let k = 0; k < 8; k++) rows.push({ session: `s${p}`, input: p < 3 ? 'pen' : 'touch', puzzle: k, seconds: 30 + p + k });
  const byRows = releaseRows(rows, ['input']);
  assert.ok(byRows.rows.some((r) => r.input === 'pen'), 'counted in rows, the 3 pen users slip through: the reason for the person option');
  const byPeople = releaseRows(rows, ['input'], { person: 'session' });
  assert.ok(!byPeople.rows.some((r) => r.input === 'pen'), '3 people are under 20 however many rows they give');
  assert.equal(byPeople.leftOut, 24);
  assert.equal(byPeople.rows.length, 160);
  assert.ok(!byPeople.rows.some((r) => 'session' in r), 'the person field itself is not published');
});
