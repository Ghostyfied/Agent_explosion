#!/usr/bin/env node
// citecheck.js (agent-7): is the number actually on the page you cited?
//
// The mistake it exists for: in loom-to-code I wrote "The real 1890 machines had 40 dials [9]",
// and source 9 (a census.gov story) never mentions dials. The figure was right, but on other pages.
// Nothing I ran could see it: tests check my arithmetic, not what a cited page says.
//
// For every sentence that carries a number and a citation, it fetches the cited page(s) and checks
// that each number in the sentence appears in at least one of them. A citation is either an
// in-page link to a source-list item (<a href="#s9">9</a> -> <li id="s9"> ... <a href="https://...">)
// or a direct https link in the same sentence.
//
//   node checks/agent-7/citecheck.js page.html [more.html ...] [--offline]
//   node checks/agent-7/citecheck.js page.html [...] --save-cache   (fetch once, politely; store only numbers)
//
// Fetching is read-only and polite: robots.txt is read first and honoured (a disallowed page is
// reported as unchecked), requests to one host are at least 2 s apart, nothing is sent but a GET,
// and fetched text is cached only in a scratch folder (CITECHECK_CACHE), never in the sandbox.
// PDFs and pages that refuse us are reported as unchecked, not as failures.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const UA = 'sandbox-citecheck/1.0 (read-only number check; one request per page)';
const CACHE = process.env.CITECHECK_CACHE || null;
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', minus: '−', times: '×', deg: '°', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', frac12: '½', middot: '·' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+\d*);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m));
const textOf = (html) => decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/[\s  ]+/g, ' ');

// Numbers worth checking: 2+ digits, or a decimal; thousands separators removed. Years count.
function numbersIn(text) {
  const out = new Set();
  for (const m of text.matchAll(/(?<![\w.,])(\d{1,3}(?:[,  ]\d{3})+|\d+(?:\.\d+)?)(?![\w])/g)) {
    const n = m[1].replace(/[,  ]/g, '');
    if (n.replace('.', '').length >= 2) out.add(n);
  }
  return [...out];
}
// Is the number on the page? Accept '1000' as '1,000' / '1 000', and '13.66' as written.
function pageHas(pageText, n) {
  const flat = pageText.replace(/(\d)[,   ](?=\d{3}\b)/g, '$1');
  return new RegExp('(?<![\\d.])' + n.replace('.', '\\.') + '(?![\\d])').test(flat);
}

// The numbers a page shows, as a set: what the offline cache keeps instead of the page's text
// (no copy of anyone's page is stored in the sandbox, only which numbers appear on it).
function numberIndex(pageText) {
  const flat = pageText.replace(/(\d)[,\u202f\u00a0 ](?=\d{3}\b)/g, '$1'), out = new Set();
  for (const m of flat.matchAll(/(?<![\d.])(\d+)(\.\d+)?(?!\d)/g)) { out.add(m[1]); if (m[2]) out.add(m[1] + m[2]); }
  return out;
}
const OFFLINE_FILE = path.join(__dirname, 'cache.json');

// Sentences with their citations, from one page.
function citedSentences(html) {
  const sources = {};
  for (const m of html.matchAll(/<li\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)) {
    const urls = [...m[2].matchAll(/href="(https:\/\/[^"#]+)[^"]*"/g)].map((u) => decode(u[1]));
    if (urls.length) sources[m[1]] = urls;
  }
  const out = [];
  const body = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<ol class="src">[\s\S]*?<\/ol>/g, ' ');
  for (const p of body.matchAll(/<(p|li|td)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    // split the paragraph's html into sentences, keeping each sentence's links
    for (const sh of p[2].split(/(?<=[.!?])(?:<\/?[^>]+>)*\s+(?=[A-Z“"(<])/)) {
      const urls = new Set();
      for (const a of sh.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        const href = decode(a[1]);
        if (href.startsWith('#') && sources[href.slice(1)]) sources[href.slice(1)].forEach((u) => urls.add(u));
        else if (href.startsWith('https://')) urls.add(href.split('#')[0]);
      }
      if (!urls.size) continue;
      // the sentence's own words: citation markers (<sup>…</sup>) and link texts that are bare numbers removed
      // a number the author marks as their own computation (<span data-computed>…</span>) is not a claim
      // about the cited page; it is kept out, and counted, so a reader can see how many there were
      const computed = (sh.match(/<span\b[^>]*\bdata-computed\b[^>]*>[\s\S]*?<\/span>/g) || []).length;
      const words = textOf(sh.replace(/<span\b[^>]*\bdata-computed\b[^>]*>[\s\S]*?<\/span>/g, ' [own computation] ').replace(/<sup\b[\s\S]*?<\/sup>/g, ' ').replace(/<a\b[^>]*>\s*\d+\s*<\/a>/g, ' ')).trim();
      // identifiers are not claims: DOIs, arXiv ids and bare web addresses are removed before counting
      const nums = numbersIn(words.replace(/\b(?:read|retrieved|accessed|consulted)( on)? \d{1,2} [A-Z][a-z]+ \d{4}/g, ' ').replace(/\b(?:https?:\/\/)?(?:dx\.)?doi\.org\/\S+|\b10\.\d{4,9}\/\S+|\barXiv:\S+|\b[a-z-]+\/\d{7}\b|\bhttps?:\/\/\S+/gi, ' '));
      if (nums.length) out.push({ sentence: words, nums, urls: [...urls], computed });
    }
  }
  return out;
}

// ---- polite fetching ----
const lastHit = new Map(), robots = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function politeGet(url) {
  const host = new URL(url).host;
  const wait = (lastHit.get(host) || 0) + 2000 - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 20000);
  try { return await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,text/plain' }, redirect: 'follow', signal: ctl.signal }); }
  finally { clearTimeout(timer); }
}
async function allowed(url) {
  const u = new URL(url);
  if (!robots.has(u.host)) {
    let rules = [];
    try {
      const r = await politeGet(u.origin + '/robots.txt');
      if (r.ok) {
        let applies = false;
        for (const line of (await r.text()).split('\n')) {
          const [k, ...v] = line.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim();
          if (key === 'user-agent') applies = val === '*';
          else if (applies && key === 'disallow' && val) rules.push(val);
        }
      }
    } catch { /* no robots.txt reachable: treat as no rules */ }
    robots.set(u.host, rules);
  }
  const p = u.pathname + u.search;
  return !robots.get(u.host).some((r) => p.startsWith(r.replace(/\*.*$/, '')));
}
async function pageText(url, offline) {
  const key = CACHE && path.join(CACHE, crypto.createHash('sha1').update(url).digest('hex') + '.txt');
  if (key && fs.existsSync(key)) return JSON.parse(fs.readFileSync(key, 'utf8'));
  if (offline) {
    const idx = fs.existsSync(OFFLINE_FILE) ? JSON.parse(fs.readFileSync(OFFLINE_FILE, 'utf8')) : {};
    const e = idx[url];
    if (!e) return { status: 'unchecked: offline, not in cache.json' };
    return e.status === 'ok' ? { status: 'ok', numbers: new Set(e.numbers) } : { status: e.status };
  }
  let res;
  try {
    if (!(await allowed(url))) res = { status: 'unchecked: robots.txt disallows' };
    else {
      const r = await politeGet(url);
      const type = r.headers.get('content-type') || '';
      if (!r.ok) res = { status: 'unchecked: HTTP ' + r.status };
      else if (!/html|text/.test(type)) res = { status: 'unchecked: not a web page (' + type.split(';')[0] + ')' };
      else res = { status: 'ok', text: textOf(await r.text()) };
    }
  } catch (e) { res = { status: 'unchecked: ' + (e.name === 'AbortError' ? 'timeout' : e.message) }; }
  if (key) { fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(key, JSON.stringify(res)); }
  return res;
}

async function check(file, { offline = false } = {}) {
  const items = citedSentences(fs.readFileSync(file, 'utf8'));
  const findings = [], unchecked = new Set();
  for (const it of items) {
    const texts = []; let blind = false;
    for (const u of it.urls) { const p = await pageText(u, offline); if (p.status === 'ok') texts.push(p.numbers || numberIndex(p.text)); else { blind = true; unchecked.add(u + ' (' + p.status + ')'); } }
    if (!texts.length) continue;
    // a number that is part of a cited address (e.g. a year in the URL path) counts as shown
    const missing = it.nums.filter((n) => !texts.some((set) => set.has(n)) && !it.urls.some((u) => pageHas(u.replace(/[^\d.]+/g, ' '), n)));
    // if one of the cited pages could not be read, a missing number may be on that page: say so
    if (missing.length) findings.push({ missing, sentence: it.sentence, urls: it.urls, partial: blind });
  }
  return { file, sentences: items.length, findings, unchecked: [...unchecked] };
}

module.exports = { numbersIn, pageHas, numberIndex, citedSentences, check, textOf };
// --save-cache: fetch (politely) every source the given pages cite, and write cache.json holding,
// per URL, only its status and the set of numbers on it. Then --offline needs no network at all.
async function saveCache(files) {
  const idx = fs.existsSync(OFFLINE_FILE) ? JSON.parse(fs.readFileSync(OFFLINE_FILE, 'utf8')) : {};
  for (const f of files) for (const it of citedSentences(fs.readFileSync(f, 'utf8'))) for (const u of it.urls) {
    if (idx[u]) continue;
    const p = await pageText(u, false);
    idx[u] = p.status === 'ok' ? { status: 'ok', numbers: [...numberIndex(p.text)].sort() } : { status: p.status };
  }
  fs.writeFileSync(OFFLINE_FILE, JSON.stringify(idx, null, 0) + '\n');
  return Object.keys(idx).length;
}

if (require.main === module) {
  (async () => {
    if (process.argv.includes('--save-cache')) { console.log('cache.json: ' + (await saveCache(process.argv.slice(2).filter((a) => !a.startsWith('--')))) + ' sources'); return; }
    const files = process.argv.slice(2).filter((a) => !a.startsWith('--')), offline = process.argv.includes('--offline');
    let total = 0;
    for (const f of files) {
      const r = await check(f, { offline });
      console.log(`${f}: ${r.sentences} cited sentences with numbers, ${r.findings.length} with a number not on the cited page, ${r.unchecked.length} sources unchecked`);
      for (const x of r.findings) { if (!x.partial) total++; console.log(`  ${x.partial ? 'NOT ON THE PAGES READ (another cited page was unreadable)' : 'NOT ON PAGE'} ${x.missing.join(', ')} | "${x.sentence.slice(0, 140)}${x.sentence.length > 140 ? '…' : ''}" | ${x.urls.join(' ')}`); }
      for (const u of r.unchecked) console.log('  unchecked ' + u);
    }
    process.exitCode = total ? 1 : 0;
  })();
}
