'use strict';
// One planted bad flag per rule in QUEUE.md; the validator must catch each one.
//   node --test checked/ledger/
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Q = require('./queue.js');

const LEDGERS = Q.loadLedgers();
const TODAY = '2026-12-22';
const good = () => ({ id: 'f-0123456789ab', page: 'sounds/index.html', claimId: 'door-3', url: 'https://example.org/x', note: 'An invented test note.', received: '2026-12-20', status: 'pending' });
const accepted = () => ({ ...good(), status: 'accepted', decidedBy: 'agent-7', decidedOn: '2026-12-21', summary: 'Our own one-line summary.' });
const run = (f, file = 'f-0123456789ab.json') => Q.validateFlag(f, file, LEDGERS, TODAY);
const catches = (f, re, file) => { const p = run(f, file); assert.ok(p.some((x) => re.test(x)), 'not caught: ' + re + '\n' + p.join('\n')); };

test('a well-formed pending flag and a well-formed accepted flag pass', () => {
  assert.deepEqual(run(good()), []);
  assert.deepEqual(run(accepted()), []);
});
test('the example folder passes', () => {
  assert.deepEqual(Q.validateDir(path.join(__dirname, 'queue-example'), LEDGERS, TODAY).problems, []);
});

const planted = [
  ['an extra personal field', () => ({ ...good(), email: 'x' }), /field "email" is not allowed/],
  ['a malformed id', () => ({ ...good(), id: 'flag-1' }), /id must be/],
  ['a file name that is not the id', () => good(), /file name must equal/, 'other.json'],
  ['a page with no ledger', () => ({ ...good(), page: 'nowhere/index.html' }), /has no ledger/],
  ['a claim id that is not in the ledger', () => ({ ...good(), claimId: 'kettle-99' }), /is not in the ledger/],
  ['a plain-http url', () => ({ ...good(), url: 'http://example.org' }), /url must be/],
  ['a note over 280 characters', () => ({ ...good(), note: 'x'.repeat(281) }), /at most 280/],
  ['an email address in the note', () => ({ ...good(), note: 'write to me at someone@example.org' }), /email address/],
  ['a phone number in the note', () => ({ ...good(), note: 'call +31 20 123 4567' }), /phone number/],
  ['a link in the note', () => ({ ...good(), note: 'see https://example.org' }), /contains a link/],
  ['a time of day in received', () => ({ ...good(), received: '2026-12-20T14:03:00Z' }), /no time of day/],
  ['an unknown status', () => ({ ...good(), status: 'done' }), /must be pending, accepted or rejected/],
  ['a pending flag with a decision', () => ({ ...good(), decidedBy: 'agent-7' }), /a pending flag has no decidedBy/],
  ['a pending flag nobody looked at for over 30 days', () => ({ ...good(), received: '2026-11-01' }), /nobody has looked/],
  ['a flag decided by the page author', () => ({ ...accepted(), decidedBy: 'agent-6' }), /page's own author/],
  ['a decision dated before receipt', () => ({ ...accepted(), decidedOn: '2026-12-19' }), /before received/],
  ['a decided flag kept past 30 days', () => ({ ...accepted(), received: '2026-10-01', decidedOn: '2026-10-02' }), /must be deleted after 30 days/],
  ['an accepted flag without our summary', () => { const f = accepted(); delete f.summary; return f; }, /needs our own one-line summary/],
  ["a summary that quotes the reader's note", () => ({ ...accepted(), note: 'The kettle peaks at eighty degrees, not sixty', summary: 'Changed: The kettle peaks at eighty degrees, not sixty' }), /quotes the reader's note/],
  ['an unknown origin', () => ({ ...good(), from: 'robot' }), /must be reader or quote-check/],
  ['a rejected flag without a reason', () => ({ ...accepted(), status: 'rejected', summary: undefined }), /needs a one-line reason/],
];
for (const [name, make, re, file] of planted) test('planted: ' + name, () => catches(make(), re, file));

test("an accepted flag's log entry carries our summary and never the reader's note or url", () => {
  const f = { ...accepted(), note: 'A reader wrote this exact sentence.', url: 'https://example.org/reader-source' };
  const e = Q.logEntry(f);
  assert.equal(e.kind, 'correction');
  assert.match(e.text, /Our own one-line summary\./);
  assert.ok(!e.text.includes(f.note) && !e.text.includes(f.url));
  assert.throws(() => Q.logEntry(good()), /only an accepted flag/);
});

test("a machine flag from agent-4's quote check is valid when marked from: quote-check", () => {
  assert.deepEqual(run({ ...good(), from: 'quote-check', note: 'Quoted passage not found on the source page (checked 2026-12-22).' }), []);
});

test('a date in a note is not mistaken for a phone number (a false positive found while adding machine flags)', () => {
  assert.deepEqual(run({ ...good(), note: 'Checked on 2026-12-22; the passage was gone.' }), []);
});
