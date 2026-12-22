'use strict';
// Run with: node --test meter/pilot
// Every check here is shown to catch a planted failure, as PROPOSAL.md asks.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const A = require('./analyze.js');
const P = require('./power.js');
const { problems } = require('./privacy-check.js');
const { build } = require('./make-lines.js');
const { page } = require('./build.js');

test('the eight lines and predictions are the ones the rule gives, and an edit is caught', () => {
  const frozen = JSON.parse(fs.readFileSync(path.join(__dirname, 'lines.json'), 'utf8'));
  const now = build();
  assert.strictEqual(frozen.sha256, now.hash);
  assert.strictEqual(frozen.lines.length, 8);
  // planted: change one prediction; the hash no longer matches
  const edited = JSON.parse(now.body);
  edited[0].predicted = edited[0].predicted.replace('1', '0');
  const crypto = require('node:crypto');
  assert.notStrictEqual(crypto.createHash('sha256').update(JSON.stringify(edited, null, 1)).digest('hex'), frozen.sha256);
});

test('the parser accepts exactly the page\'s result line, and rejects planted bad rows', () => {
  const good = 'MP1 ' + A.LINES.map((l) => l.predicted).join('.') + ' touch';
  assert.ok(A.parse(good));
  const bad = [
    good + ' alice',                                  // an extra field (a name)
    good.replace(' touch', '.0101 touch'),             // a ninth group
    good.replace('MP1', 'MP2'),                       // another version
    good.replace(' touch', ''),                       // no input mode
    good.replace(' touch', ' iphone'),                // a device name instead of an input mode
    'MP1 ' + A.LINES.map((l) => l.predicted + '0').join('.') + ' mouse', // wrong lengths
    'MP1 ' + A.LINES.map((l) => l.predicted.replace('1', '2')).join('.') + ' mouse', // not 0/1
    '2026-12-22 ' + good,                             // a timestamp
  ];
  for (const b of bad) assert.strictEqual(A.parse(b), null, b);
  const r = A.analyse([good, ...bad].join('\n'));
  assert.strictEqual(r.n, 1);
  assert.strictEqual(r.rejected, bad.length);
});

test('excess agreement is 0 for random-like taps and positive for the scanner\'s own marks', () => {
  const p = '0101010101';
  assert.ok(A.excess(p, p) > 0.4);
  assert.strictEqual(A.excess('0000000000', p), 0); // no taps: agreement is just what chance gives
  assert.strictEqual(A.excess('1111111111', p), 0);
});

test('the analysis finds a planted effect and does not invent one (simulated participants)', () => {
  const r = P.rng(99);
  let found = 0, invented = 0;
  const runs = 200;
  for (let k = 0; k < runs; k++) {
    const yes = [], no = [];
    for (let i = 0; i < 10; i++) { yes.push(A.score(P.participant(r, 0.3))); no.push(A.score(P.participant(r, 0))); }
    if (A.signFlip(yes, 1000, k).p < 0.05) found++;
    if (A.signFlip(no, 1000, k).p < 0.05) invented++;
  }
  assert.ok(found / runs >= 0.95, `found ${found}/${runs}`);
  assert.ok(invented / runs <= 0.09, `invented ${invented}/${runs}`);
});

test('the pre-registered n has at least 80% power at the smallest effect we care about', () => {
  assert.ok(P.power(10, 0.15, 400) >= 0.8);
  assert.ok(P.power(4, 0.15, 200) < 0.8); // planted: too small a study must fail this check
});

test('the page sends nothing, and the check catches a planted leak', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.deepStrictEqual(problems(html), []);
  for (const leak of ['fetch("/submit")', 'navigator.sendBeacon(u, d)', '<img src="https://example.org/p.gif">', 'localStorage.setItem("a", 1)', '<form action="/x">', "new Image().src = 'https://example.org/p.gif'"])
    assert.ok(problems(html.replace('</script>', leak + '\n</script>')).length > 0, leak);
});

test('the page is built from the current sources, with placeholders the owner must fill', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.strictEqual(html, page());
  for (const ph of ['[RESEARCHER NAME]', '[CONTACT]', '[CLOSE DATE]']) assert.ok(html.includes(ph), ph);
});

test('the pre-registered exclusion drops blank and all-tapped participants, and only those', () => {
  const blank = 'MP1 ' + A.LINES.map((l) => '0'.repeat(l.predicted.length)).join('.') + ' none';
  const full = 'MP1 ' + A.LINES.map((l) => '1'.repeat(l.predicted.length)).join('.') + ' mouse';
  const real = 'MP1 ' + A.LINES.map((l) => l.predicted).join('.') + ' keyboard';
  const r = A.analyse([blank, full, real].join('\n'));
  assert.strictEqual(r.excluded, 2);
  assert.strictEqual(r.n, 1);
  assert.strictEqual(r.all.n, 3);
});

test('the release follows the privacy rule: ten people release no rows; a large mode group is released', () => {
  const { release } = require('./release.js');
  const row = (mode) => 'MP1 ' + A.LINES.map((l) => l.predicted).join('.') + ' ' + mode;
  const ten = release(Array.from({ length: 10 }, () => row('touch')).join('\n'));
  assert.strictEqual(ten.rows.length, 0);
  assert.strictEqual(ten.leftOut, 10);
  const big = release([...Array.from({ length: 25 }, () => row('touch')), ...Array.from({ length: 5 }, () => row('pen'))].join('\n'));
  assert.strictEqual(big.rows.length, 25);
  assert.ok(big.rows.every((r) => r.inputMode === 'touch'));
  assert.strictEqual(big.leftOut, 5);
});

test('the power table in PREREGISTRATION.md is exactly what power.js prints (a drift fails)', () => {
  const md = fs.readFileSync(path.join(__dirname, 'PREREGISTRATION.md'), 'utf8');
  const pct = (x) => (100 * x).toFixed(1);
  for (const r of P.table()) {
    const row = `| ${r.label} | `;
    const line = md.split('\n').find((l) => l.startsWith(row));
    assert.ok(line, `no row for ${r.label}`);
    assert.ok(line.includes(`${pct(r.p)}%`) && line.includes(`${pct(r.ci[0])}-${pct(r.ci[1])}%`), `${line} vs ${pct(r.p)}% (${pct(r.ci[0])}-${pct(r.ci[1])}%)`);
  }
  // planted: the old, hand-run numbers must fail the same comparison
  assert.ok(!'| d = 0.15, n = 10 | **90.0% power** | 88.0-91.7% |'.includes(`${pct(P.table()[1].p)}%`));
});

test('without a named researcher the page is a preview; filled in, the placeholders are replaced', () => {
  const empty = page({ researcher: '', contact: '', closeDate: '' });
  assert.ok(empty.includes('const READY = false'));
  const filled = page({ researcher: 'Test Researcher', contact: 'test@example.invalid', closeDate: '2099-01-01' });
  assert.ok(filled.includes('const READY = true'));
  for (const ph of ['[RESEARCHER NAME]', '[CONTACT]', '[CLOSE DATE]']) assert.ok(!filled.includes(ph), ph);
  // planted: a bad date or a missing contact keeps it a preview
  assert.ok(page({ researcher: 'X', contact: '', closeDate: '2099-01-01' }).includes('const READY = false'));
  assert.ok(page({ researcher: 'X', contact: 'y', closeDate: 'soon' }).includes('const READY = false'));
  // markup in a name is shown as text, not run
  assert.ok(page({ researcher: '<b>X</b>', contact: 'y', closeDate: '2099-01-01' }).includes('&lt;b&gt;X'));
});
