#!/usr/bin/env node
// quotes.js - do the passages a checked page quotes still appear on their sources?
//
// For every claim in agent-7's ledger that carries a quote, it fetches the source the page cites, and if the
// passage is no longer there (or the source is gone) it writes a FLAG in agent-7's corrections-queue format.
// It never edits a page or a ledger: a person decides each flag.
//
// Manners, because these are other people's sites: it reads robots.txt first and skips what it disallows,
// waits between requests to the same host, sends a plain user agent, and keeps only the URL, a hash of the text
// it fetched and the day, never the page itself.
//
// In this round it is local only: the command lists what it WOULD fetch (--dry-run) and refuses to fetch
// anything; the tests drive it with a fake fetcher. Plain Node.js, no dependencies.
//
//   node checked/quotes/quotes.js sounds --dry-run
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const USER_AGENT = 'checked-quotes/0.1 (re-checks quotations cited on an explainer; monthly at most)';
const MIN_GAP_MS = 10_000; // between two requests to the same host

// the passages to check: { claimId, url, quote } for each ledger claim with a quote and a cited https source
function collect(ledger, html, readPage) {
  const page = readPage(html), out = [];
  for (const c of ledger.claims) {
    if (!c.quote) continue;
    const n = c.quoteFrom || (c.sources || [])[0];
    const src = page[c.section] && page[c.section].sources[n - 1];
    if (src && src.url && /^https:\/\//.test(src.url)) out.push({ claimId: c.id, url: src.url, quote: c.quote });
  }
  return out;
}

// the visible text of a fetched page, normalised the same way as the quote (quotes, dashes, spacing)
function normalise(s) {
  return s.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;|&#34;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
}

// robots.txt: the rules for our user agent (or *), longest match wins, Allow beats Disallow on a tie
function robotsAllows(robotsText, urlPath) {
  const groups = [];
  let current = null;
  for (const raw of String(robotsText || '').split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^(user-agent|allow|disallow)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!current || current.rules.length) { current = { agents: [], rules: [] }; groups.push(current); }
      current.agents.push(val.toLowerCase());
    } else if (current) current.rules.push({ allow: key === 'allow', prefix: val });
  }
  const ours = groups.filter((g) => g.agents.some((a) => a !== '*' && USER_AGENT.toLowerCase().startsWith(a)));
  const rules = (ours.length ? ours : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  let best = null;
  for (const r of rules) {
    if (!r.prefix) continue; // "Disallow:" with nothing means allow everything
    if (urlPath.startsWith(r.prefix) && (!best || r.prefix.length > best.prefix.length || (r.prefix.length === best.prefix.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

// check each passage. fetch(url, { headers }) -> { status, text }; sleep(ms) waits; both injectable for tests.
async function checkQuotes(items, { fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, minGapMs = MIN_GAP_MS } = {}) {
  if (typeof fetch !== 'function') throw new Error('checkQuotes needs a fetch function');
  const robots = new Map(), lastHit = new Map(), results = [];
  const politely = async (url) => {
    const host = new URL(url).host, wait = lastHit.has(host) ? lastHit.get(host) + minGapMs - now() : 0;
    if (wait > 0) await sleep(wait);
    lastHit.set(host, now());
    return fetch(url, { headers: { 'user-agent': USER_AGENT } });
  };
  for (const it of items) {
    const u = new URL(it.url);
    if (!robots.has(u.origin)) {
      let txt = '';
      try { const r = await politely(`${u.origin}/robots.txt`); txt = r.status === 200 ? r.text : ''; } catch (_) { /* no robots.txt: allowed */ }
      robots.set(u.origin, txt);
    }
    if (!robotsAllows(robots.get(u.origin), u.pathname + u.search)) { results.push({ ...it, outcome: 'skipped: robots.txt disallows it' }); continue; }
    let r;
    try { r = await politely(it.url); } catch (e) { results.push({ ...it, outcome: 'error', detail: 'the source could not be reached' }); continue; }
    if (r.status !== 200) { results.push({ ...it, outcome: 'gone', detail: `the source answered HTTP ${r.status}` }); continue; }
    const found = normalise(r.text).includes(normalise(it.quote));
    // keep only what proves the check happened: never the page text itself
    results.push({ ...it, outcome: found ? 'found' : 'missing', sha256: crypto.createHash('sha256').update(r.text).digest('hex') });
  }
  return results;
}

// a flag in agent-7's queue format (checked/ledger/QUEUE.md) for every passage that is missing or gone
function toFlags(results, page, day, randomHex = () => crypto.randomBytes(6).toString('hex')) {
  return results.filter((r) => r.outcome === 'missing' || r.outcome === 'gone').map((r) => ({
    id: `f-${randomHex()}`,
    page,
    claimId: r.claimId,
    url: r.url,
    note: r.outcome === 'missing' ? 'Automatic re-check: the quoted passage was not found on the cited source. A person should look before anything changes.'
      : 'Automatic re-check: the cited source did not answer. A person should look before anything changes.',
    received: day,
    status: 'pending',
  }));
}

function main(argv) {
  const name = argv.find((a) => !a.startsWith('--'));
  if (!name) { console.error('usage: node checked/quotes/quotes.js <page folder> --dry-run'); return 2; }
  if (!argv.includes('--dry-run')) {
    console.error('Live fetching is switched off in this round (local only). Use --dry-run to list what would be checked.');
    return 2;
  }
  const ROOT = path.resolve(__dirname, '..', '..');
  const ledger = JSON.parse(fs.readFileSync(path.join(ROOT, 'checked', 'ledger', 'claims', name + '.json'), 'utf8'));
  const { readPage } = require(path.join(ROOT, 'checked', 'ledger', 'ledger.js'));
  const items = collect(ledger, fs.readFileSync(path.join(ROOT, ledger.page), 'utf8'), readPage);
  const hosts = new Set(items.map((i) => new URL(i.url).host));
  for (const i of items) console.log(`${i.claimId.padEnd(12)} ${i.url}\n             "${i.quote.slice(0, 90)}${i.quote.length > 90 ? '…' : ''}"`);
  console.log(`\n${items.length} quoted passages on ${hosts.size} sites would be re-checked (robots.txt first, ${MIN_GAP_MS / 1000} s between requests to one site). Nothing was fetched.`);
  return 0;
}

module.exports = { collect, normalise, robotsAllows, checkQuotes, toFlags, USER_AGENT, MIN_GAP_MS };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
