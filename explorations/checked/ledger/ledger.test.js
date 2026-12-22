'use strict';
// Every ledger check must first catch a planted failure (PROPOSAL.md, comments).
// Each test takes the real sounds/ page and the real ledger, plants one fault, and
// asserts that exactly the matching check fires.
//   node --test checked/ledger/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('./ledger.js');

const ROOT = path.resolve(__dirname, '..', '..');
const LEDGER = JSON.parse(fs.readFileSync(path.join(__dirname, 'claims', 'sounds.json'), 'utf8'));
const HTML = fs.readFileSync(path.join(ROOT, LEDGER.page), 'utf8');
const copy = () => JSON.parse(JSON.stringify(LEDGER));
const fired = (r) => Object.keys(r).filter((k) => k !== 'uncovered' && r[k].length);
const claim = (l, id) => l.claims.find((c) => c.id === id);

test('the real page: any failure left is an unhedged claim the ledger already recorded as a finding', () => {
  const r = L.check(LEDGER, HTML);
  assert.ok(fired(r).every((k) => k === 'status'), fired(r).join(', '));
  for (const p of r.status) assert.match(claim(LEDGER, p.split(':')[0]).note || '', /FINDING/, p);
});

test('planted: a claimed sentence is reworded on the page -> drift', () => {
  const html = HTML.replace('First you hear a faint, sporadic crackle', 'First you hear a loud crackle');
  assert.notEqual(html, HTML);
  const r = L.check(LEDGER, html);
  assert.ok(r.drift.some((p) => p.startsWith('kettle-1:')), r.drift.join('\n'));
});

test('planted: a claim cites a source number the section does not list -> badSource', () => {
  const l = copy(); claim(l, 'door-1').sources = [1, 9];
  assert.ok(L.check(l, HTML).badSource.some((p) => p.startsWith('door-1:')));
});

test('planted: the supporting quote is edited out of the source note -> quoteMissing', () => {
  const html = HTML.replace('is more than 10dB(A)', 'is about 10dB(A)');
  assert.notEqual(html, HTML);
  assert.ok(L.check(LEDGER, html).quoteMissing.some((p) => p.startsWith('kettle-4:')));
});

test('planted: a new source is added that no claim uses -> orphanSource', () => {
  const html = HTML.replace('<li>Wikipedia, <a href="https://en.wikipedia.org/wiki/Nucleate_boiling">', '<li>A planted source, <a href="https://example.org/planted">x</a>.</li><li>Wikipedia, <a href="https://en.wikipedia.org/wiki/Nucleate_boiling">');
  assert.notEqual(html, HTML);
  const r = L.check(LEDGER, html);
  assert.ok(r.orphanSource.some((p) => p.startsWith('kettle:')), r.orphanSource.join('\n'));
});

test('planted: a claim resting only on a summary-only source is marked read -> summaryAsRead', () => {
  const l = copy(); Object.assign(claim(l, 'door-4'), { sources: [3], quote: undefined, status: 'read' });
  assert.ok(L.check(l, HTML).summaryAsRead.some((p) => p.startsWith('door-4:')));
});

test('planted: the author confirms their own claim -> selfReviewed', () => {
  const l = copy(); claim(l, 'door-2').checkedBy = l.author;
  assert.ok(L.check(l, HTML).selfReviewed.some((p) => p.startsWith('door-2:')));
});

test('planted: the page drops its own hedge on an unverified claim -> status', () => {
  const html = HTML.replace('I could <em>not</em> find a reliable source', 'I found a source');
  assert.notEqual(html, HTML);
  assert.ok(L.check(LEDGER, html).status.some((p) => p.startsWith('door-3:')));
});

test('planted: a section the ledger covers disappears -> drift', () => {
  const html = HTML.replace('id="whistle"', 'id="whistle-gone"');
  assert.ok(L.check(LEDGER, html).drift.some((p) => p.includes('"whistle"')));
});

test('"last verified" moves only on a clean run; a failing run keeps the old date', () => {
  assert.equal(L.nextVerified('2026-12-01T00:00:00Z', [], 'NOW'), 'NOW');
  assert.equal(L.nextVerified('2026-12-01T00:00:00Z', ['drift: x'], 'NOW'), '2026-12-01T00:00:00Z');
  assert.equal(L.nextVerified(undefined, ['drift: x'], 'NOW'), null);
});

test('text(): inline tags vanish, entities decode, block tags separate words', () => {
  assert.equal(L.text('<p>a <em>Helmholtz resonator</em>, b&nbsp;°C</p><p>Next</p>'), 'a Helmholtz resonator, b °C Next');
});

test('the embeddable stamp says when it was last verified and how many problems are open', () => {
  const html = L.badge({ claims: 3, byStatus: { read: 1, 'summary-only': 1, 'not-verified': 1, 'own-measurement': 0 }, lastVerified: null, lastChecked: '2026-12-22T21:00:00Z', failures: ['a', 'b'] }, null);
  assert.match(html, /Last verified: never \(2 open problems as of 2026-12-22\)/);
  assert.match(html, /the queue is not open/);
  assert.doesNotMatch(html, /<script|style=/);
});

test('positive control: once every open finding is hedged on the page, the ledger passes clean', () => {
  const l = copy();
  let html = HTML;
  for (const p of L.check(LEDGER, HTML).status) {
    const c = claim(l, p.split(':')[0]);
    c.pageSays = 'a hedge planted by this test';
    html = html.replace(c.text, c.text + ' (a hedge planted by this test.)');
  }
  assert.deepEqual(L.failures(L.check(l, html)), []);
});

test("planted: a claim resting only on a source the page marks 'not read: paywalled' is marked read -> summaryAsRead", () => {
  const l = copy(); Object.assign(claim(l, 'glass-3'), { sources: [1], status: 'read', checkedBy: 'agent-7' });
  assert.ok(L.check(l, HTML).summaryAsRead.some((p) => p.startsWith('glass-3:')));
});

test('planted: a source link is swapped to a different page under the same number and note -> sourceMoved', () => {
  const html = HTML.replace('https://www.eng.cam.ac.uk/node/990', 'https://example.org/some-other-page');
  assert.notEqual(html, HTML);
  assert.ok(L.check(LEDGER, html).sourceMoved.some((p) => p.startsWith('whistle: source 2')));
});
