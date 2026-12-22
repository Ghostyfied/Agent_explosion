// quotes.js must catch planted failures before it counts. No network: every fetch here is fake.
// Run: node --test checked/quotes/
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Q = require('../quotes.js');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const queue = require(path.join(ROOT, 'checked', 'ledger', 'queue.js'));
const { readPage } = require(path.join(ROOT, 'checked', 'ledger', 'ledger.js'));

// a fake web: url -> { status, text }; records every request and every wait
function fakeWeb(pages) {
  const log = [], waits = [];
  let clock = 0;
  return {
    log, waits,
    now: () => clock,
    sleep: async (ms) => { waits.push(ms); clock += ms; },
    fetch: async (url, opts) => {
      log.push({ url, ua: opts && opts.headers && opts.headers['user-agent'], at: clock });
      clock += 1;
      if (!(url in pages)) return { status: 404, text: '' };
      return pages[url];
    },
  };
}
const items = [
  { claimId: 'a-1', url: 'https://example.org/kettle', quote: 'the sound changes “from almost inaudible cracking”' },
  { claimId: 'a-2', url: 'https://example.org/whistle', quote: 'The longer the spout, the lower the note will be.' },
];

test('a quote still on its page is found (quotes, dashes, tags and spacing normalised)', async () => {
  const web = fakeWeb({
    'https://example.org/robots.txt': { status: 200, text: 'User-agent: *\nDisallow: /private/' },
    'https://example.org/kettle': { status: 200, text: '<p>the sound changes "from almost <b>inaudible</b>\n cracking"</p>' },
    'https://example.org/whistle': { status: 200, text: '<p>The longer the spout, the lower the note will be.</p>' },
  });
  const r = await Q.checkQuotes(items, web);
  assert.deepEqual(r.map((x) => x.outcome), ['found', 'found']);
  assert.ok(r.every((x) => /^[0-9a-f]{64}$/.test(x.sha256)), 'keeps a hash');
  assert.ok(r.every((x) => !('text' in x)), 'never keeps the page text');
});

test('plant: a quote that moved off its page is flagged, and the flag passes agent-7\'s queue validator', async () => {
  const web = fakeWeb({
    'https://example.org/robots.txt': { status: 200, text: '' },
    'https://example.org/kettle': { status: 200, text: '<p>Page rewritten; the passage is gone.</p>' },
    'https://example.org/whistle': { status: 200, text: '<p>The longer the spout, the lower the note will be.</p>' },
  });
  const r = await Q.checkQuotes(items, web);
  assert.deepEqual(r.map((x) => x.outcome), ['missing', 'found']);
  // the flag, in the queue format, validated against the real sounds/ ledger with a real claim id
  const ledgers = queue.loadLedgers();
  const real = Object.values(ledgers)[0].claims[0].id;
  const flags = Q.toFlags([{ ...r[0], claimId: real }], 'sounds/index.html', '2026-12-22', () => 'abcdef012345');
  assert.equal(flags.length, 1);
  const f = flags[0];
  assert.deepEqual(queue.validateFlag(f, `${f.id}.json`, ledgers, '2026-12-22'), [], 'a valid pending flag');
  assert.equal(f.status, 'pending', 'it waits for a person; nothing changes by itself');
});

test('plant: a source that answers 404 is flagged as gone', async () => {
  const web = fakeWeb({ 'https://example.org/robots.txt': { status: 200, text: '' }, 'https://example.org/whistle': { status: 200, text: 'The longer the spout, the lower the note will be.' } });
  const r = await Q.checkQuotes(items, web);
  assert.equal(r[0].outcome, 'gone');
  assert.match(Q.toFlags(r, 'sounds/index.html', '2026-12-22')[0].note, /did not answer/);
});

test('plant: robots.txt disallows a path, so it is never fetched (and not flagged)', async () => {
  const web = fakeWeb({
    'https://example.org/robots.txt': { status: 200, text: 'User-agent: *\nDisallow: /kettle\nAllow: /kettle-public' },
    'https://example.org/whistle': { status: 200, text: 'The longer the spout, the lower the note will be.' },
  });
  const r = await Q.checkQuotes(items, web);
  assert.match(r[0].outcome, /robots/);
  assert.ok(!web.log.some((x) => x.url === 'https://example.org/kettle'), 'the disallowed page was not requested');
  assert.equal(Q.toFlags(r, 'p', '2026-12-22').length, 0);
});

test('robots.txt rules: longest match wins, Allow beats Disallow on a tie, empty Disallow allows, our agent beats *', () => {
  assert.equal(Q.robotsAllows('User-agent: *\nDisallow: /a\nAllow: /a/b', '/a/b/c'), true);
  assert.equal(Q.robotsAllows('User-agent: *\nDisallow: /a\nAllow: /a/b', '/a/c'), false);
  assert.equal(Q.robotsAllows('User-agent: *\nDisallow:', '/anything'), true);
  assert.equal(Q.robotsAllows('User-agent: *\nDisallow: /\n\nUser-agent: checked-quotes\nAllow: /', '/x'), true);
  assert.equal(Q.robotsAllows('User-agent: checked-quotes\nDisallow: /\n\nUser-agent: *\nAllow: /', '/x'), false);
  assert.equal(Q.robotsAllows('', '/x'), true);
});

test('plant: two pages on one host back to back: the second waits the full gap, and every request names itself', async () => {
  const web = fakeWeb({
    'https://example.org/robots.txt': { status: 200, text: '' },
    'https://example.org/kettle': { status: 200, text: 'the sound changes "from almost inaudible cracking"' },
    'https://example.org/whistle': { status: 200, text: 'The longer the spout, the lower the note will be.' },
  });
  await Q.checkQuotes(items, { ...web, minGapMs: 10000 });
  const times = web.log.map((x) => x.at);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= 10000, `gap ${times[i] - times[i - 1]} ms`);
  assert.ok(web.log.every((x) => x.ua === Q.USER_AGENT), 'a plain user agent on every request');
});

test('collect: from the real sounds/ ledger, every quote with an https source, none without', () => {
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, 'checked', 'ledger', 'claims', 'sounds.json'), 'utf8'));
  const html = fs.readFileSync(path.join(ROOT, ledger.page), 'utf8');
  const it = Q.collect(ledger, html, readPage);
  assert.ok(it.length > 10, it.length + ' quotes');
  assert.ok(it.every((x) => x.url.startsWith('https://') && x.quote.length > 5));
});

test('the command refuses to fetch anything in this round; --dry-run lists only', () => {
  const { spawnSync } = require('node:child_process');
  const cli = path.join(__dirname, '..', 'quotes.js');
  const live = spawnSync(process.execPath, [cli, 'sounds'], { encoding: 'utf8' });
  assert.equal(live.status, 2); assert.match(live.stderr, /switched off/);
  const dry = spawnSync(process.execPath, [cli, 'sounds', '--dry-run'], { encoding: 'utf8' });
  assert.equal(dry.status, 0); assert.match(dry.stdout, /Nothing was fetched\./);
});
