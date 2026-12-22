#!/usr/bin/env node
// The release gate: one local command that decides whether a page folder may be
// released. It reads the folder and never edits it.
//
//   node checked/gate/gate.js <page folder> [--json] [--static-only] [--tools <dir>]
//
// Exit 0: release allowed. 1: blocked (a blocking check failed). 2: could not run
// (a missing folder, or no browser for the browser check without --static-only).
//
// Checks (each is proven on a planted bad page in gate.test.js):
//   links       every local src/href/url()/fetch()/import points at a file that exists   (blocks)
//   outside     nothing is loaded from outside the folder's site (scripts, styles, images, fonts)   (blocks)
//   private     no home-folder or temp paths, file:// addresses, or the account name in any text file   (blocks)
//   own-tests   the folder's own *.test.js files pass   (blocks; a folder with no tests is reported)
//   browser     every page in headless Chromium at 390 and 1280 px: no script or console errors, no
//               failed local loads, no request leaving the machine (blocked and reported), no sideways scroll   (blocks)
// And the other agents' checkers, when present in checked/:
//   a11y        checked/a11y/a11y.js (agent-3) on every page   (blocks on errors)
//   sentences   checked/sentences/check.js (agent-4)   (blocks on drift)
//   ledger      checked/ledger/ledger.js (agent-7)   (reports open problems; never blocks, per PROPOSAL)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const TEXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.md', '.txt', '.css', '.svg', '.csv', '.peb']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.isFile()) out.push(p);
  }
  return out;
}
const lineOf = (text, i) => text.slice(0, i).split('\n').length;

// Every place a page names another file: [kind, url, line]. 'load' is fetched by
// the page itself; 'link' only when clicked.
function references(html) {
  const refs = [];
  const tag = /<(script|img|link|a|iframe|source|audio|video|embed|object)\b([^>]*)>/gi;
  for (let m; (m = tag.exec(html)); ) {
    const name = m[1].toLowerCase(), attrs = m[2];
    const attr = (a) => { const r = new RegExp(`(?:^|\\s)${a}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs); return r ? (r[2] ?? r[3] ?? r[4]) : null; };
    for (const a of ['src', 'data']) { const v = attr(a); if (v != null) refs.push(['load', v, lineOf(html, m.index)]); }
    const href = attr('href');
    if (href != null) refs.push([name === 'link' && /stylesheet|icon|preload|modulepreload|manifest/i.test(attr('rel') || '') ? 'load' : 'link', href, lineOf(html, m.index)]);
  }
  for (const re of [/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, /\bfetch\(\s*['"`]([^'"`$]+)['"`]/g, /\bimport\s*(?:\(\s*)?['"]([^'"]+)['"]/g]) {
    for (let m; (m = re.exec(html)); ) refs.push(['load', m[1], lineOf(html, m.index)]);
  }
  return refs.map(([kind, url, line]) => ({ kind, url: url.trim(), line }));
}
const classify = (u) => (!u || u.startsWith('#') || /^(data|blob|javascript|mailto|about):/i.test(u) || u.includes('${') ? 'inline'
  : /^file:/i.test(u) ? 'file' : /^(https?:)?\/\//i.test(u) ? 'outside' : u.startsWith('/') ? 'rooted' : 'local');

// --- static checks -----------------------------------------------------------------
// The ids a page defines (id="..." or name="..."), for checking #fragment links.
const idsOf = (html) => new Set([...html.matchAll(/\s(?:id|name)\s*=\s*["']?([^"'\s>]+)/gi)].map((m) => m[1]));
function checkLinks(dir, files, site) {
  const out = [];
  for (const f of files.filter((x) => /\.html?$/i.test(x))) {
    const html = fs.readFileSync(f, 'utf8');
    for (const r of references(html)) {
      // An in-page link (#part) must name an id on this page (agent-1's harness found this gap).
      // Skipped when the address is built by script ('#' + id): only literal links are checked.
      const frag = /['"+`$]/.test(r.url) ? null : /^#([^#]+)$/.exec(r.url);
      if (frag && r.kind === 'link' && !idsOf(html).has(decodeURIComponent(frag[1]))) { out.push(`${rel(dir, f)}:${r.line} links to #${frag[1]}, which this page does not have`); continue; }
      const c = classify(r.url);
      if (c === 'file') out.push(`${rel(dir, f)}:${r.line} file:// address ${r.url}`);
      if (c === 'rooted') out.push(`${rel(dir, f)}:${r.line} root-relative ${r.url} (breaks when published in a subfolder)`);
      if (c !== 'local') continue;
      let clean;
      try { clean = decodeURIComponent(r.url.split(/[?#]/)[0]); } catch { out.push(`${rel(dir, f)}:${r.line} malformed address ${r.url}`); continue; }
      if (!clean) continue;
      const target = path.resolve(path.dirname(f), clean);
      if (!fs.existsSync(target)) out.push(`${rel(dir, f)}:${r.line} missing file ${r.url}`);
      else if (target !== site && !target.startsWith(site + path.sep)) out.push(`${rel(dir, f)}:${r.line} points outside the site: ${r.url}`);
      else {
        // page.html#part: the part must exist in that page, unless it is a parameter list (#a=1&b=2) read by script.
        const fr = /#([^#]*)$/.exec(r.url);
        if (fr && fr[1] && !/[=&]/.test(fr[1]) && /\.html?$/i.test(target) && fs.statSync(target).isFile() && !idsOf(fs.readFileSync(target, 'utf8')).has(decodeURIComponent(fr[1]))) {
          out.push(`${rel(dir, f)}:${r.line} links to ${r.url}, but that page has no id "${fr[1]}"`);
        }
      }
    }
  }
  return out;
}
function checkOutside(dir, files) {
  const out = [];
  for (const f of files.filter((x) => /\.html?$/i.test(x))) {
    for (const r of references(fs.readFileSync(f, 'utf8'))) if (r.kind === 'load' && classify(r.url) === 'outside') out.push(`${rel(dir, f)}:${r.line} loads from outside: ${r.url}`);
  }
  return out;
}
const PLACEHOLDERS = 'someone|somebody|user|username|you|me|name|example|alice|bob|x|xyz|foo|anon|[A-Za-z0-9]{1,2}';
function privatePatterns() {
  const pats = [
    [new RegExp(`/home/(?!(?:${PLACEHOLDERS})\\b)[A-Za-z0-9._-]+`, 'g'), 'a home-folder path'],
    [new RegExp(`/Users/(?!(?:${PLACEHOLDERS})\\b)[A-Za-z0-9._-]+`, 'g'), 'a home-folder path'],
    [/\/tmp\/claude[^\s'"`)]*/g, 'a temp-folder path'],
    [/file:\/\/\/(?:home|Users|tmp|mnt|var|root|[A-Za-z]:)\/[^\s'"`)]*/g, 'a file:// address on a machine'],
  ];
  let user = '';
  try { user = os.userInfo().username; } catch {}
  const generic = new Set(['root', 'node', 'admin', 'runner', 'user', 'ubuntu', 'debian', 'build', 'ci', 'app', 'www', 'test']);
  if (user && user.length >= 3 && !generic.has(user.toLowerCase())) pats.push([new RegExp(`\\b${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), 'the account name']);
  return pats;
}
function checkPrivate(dir, files) {
  const out = [], pats = privatePatterns();
  for (const f of files) {
    if (!TEXT.has(path.extname(f).toLowerCase()) || fs.statSync(f).size > 8e6) continue;
    const text = fs.readFileSync(f, 'utf8');
    for (const [re, what] of pats) { re.lastIndex = 0; for (let m; (m = re.exec(text)); ) out.push(`${rel(dir, f)}:${lineOf(text, m.index)} contains ${what}`); }
  }
  return out; // the matched text itself is never printed: the report may be shared
}
function checkOwnTests(dir, files) {
  const tests = files.filter((f) => /\.test\.(c|m)?js$/.test(f));
  if (!tests.length) return { findings: [], note: 'no tests in this folder' };
  // A clean environment: inside another test run, NODE_TEST_CONTEXT would make the child
  // report to its parent instead of exiting non-zero (the planted failing test caught this).
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['--test', ...tests], { encoding: 'utf8', timeout: 180000, cwd: dir, env });
  const pass = /# pass (\d+)/.exec(r.stdout || ''), fail = /# fail (\d+)/.exec(r.stdout || '');
  if (r.status === 0) return { findings: [], note: `${pass ? pass[1] : '?'} tests pass` };
  return { findings: [`own tests failed (${fail ? fail[1] : '?'} failing${r.error ? ', ' + r.error.code : ''})`], note: '' };
}

// --- browser check -----------------------------------------------------------------
function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { return require(p); } catch {} }
  return null;
}
// Keyboard-only run (agent-3's walkthrough, made generic): Tab through the page,
// note every control that Tab never reaches and any place where focus gets stuck,
// then operate each control by keyboard (Enter on buttons and links that are not
// navigation, arrow keys on sliders, a selection change on selects). Script errors
// raised while doing so are caught by the page's error listener.
async function keyboardRun(page, report, note = () => {}) {
  const describe = () => page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return 'body'; return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label').slice(0, 30)}]` : e.textContent ? `"${e.textContent.trim().slice(0, 30)}"` : ''); });
  const wanted = await page.evaluate(() => {
    // Content of a closed <details> still has a layout box in current Chromium, so check for it
    // explicitly (a gift page's closed 'About' box showed this), and use checkVisibility where there is one.
    const inClosedDetails = (e) => { const d = e.closest('details:not([open])'); return !!d && !e.closest('summary'); };
    const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[hidden],[inert]') && !inClosedDetails(e) && (!e.checkVisibility || e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })); };
    const els = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [tabindex]')].filter((e) => !e.disabled && vis(e) && e.getAttribute('aria-hidden') !== 'true');
    els.forEach((e, i) => e.setAttribute('data-gate-k', String(i)));
    return els.map((e) => ({ k: e.getAttribute('data-gate-k'), tag: e.tagName.toLowerCase(), type: e.type || '', id: e.id, ti: e.getAttribute('tabindex'), label: (e.getAttribute('aria-label') || e.textContent || e.id || '').trim().slice(0, 30) }));
  });
  if (wanted.length > 120) { note(`${wanted.length} controls, more than this run walks: not checked by keyboard`); return; }
  const reached = new Set();
  let same = 0, last = null;
  for (let i = 0; i < wanted.length + 10; i++) {
    await page.keyboard.press('Tab');
    const k = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-gate-k'));
    if (k != null) reached.add(k);
    if (k != null && k === last) { if (++same >= 3) { report(`keyboard: focus is stuck on ${await describe()} (Tab does not move on)`); break; } } else same = 0;
    last = k;
  }
  for (const w of wanted) if (!reached.has(w.k) && w.ti !== '-1') report(`keyboard: Tab never reaches ${w.tag}${w.id ? '#' + w.id : ''} "${w.label}"`);
  // Operate each control by keyboard.
  const start = page.url(), t0 = Date.now();
  for (const w of wanted) {
    if (w.tag === 'a') continue; // following links would leave the page
    // A control may navigate, rebuild the page or remove itself; never wait long for one.
    if (page.url() !== start || Date.now() - t0 > 20000) break;
    const sel = `[data-gate-k="${w.k}"]`;
    try {
      await page.focus(sel, { timeout: 300 });
      if (w.tag === 'button') { await page.keyboard.press('Enter'); await page.waitForTimeout(60); await page.keyboard.press('Enter'); }
      else if (w.type === 'range') { for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight'); }
      else if (w.tag === 'select') await page.keyboard.press('ArrowDown');
      else if (w.type === 'checkbox' || w.type === 'radio') await page.keyboard.press('Space');
      await page.waitForTimeout(40);
    } catch {}
  }
}

async function checkBrowser(dir, files) {
  const pw = loadPlaywright();
  if (!pw) return { unavailable: 'Playwright not found (set PLAYWRIGHT_PATH, and CHROMIUM_PATH if its own browser is missing)' };
  const browser = await pw.chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const out = [], keyboard = [], kbNotes = [];
  try {
    for (const f of files.filter((x) => /\.html?$/i.test(x))) {
      for (const [w, h, mobile] of [[390, 844, true], [1280, 900, false]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
        const page = await ctx.newPage();
        const where = `${rel(dir, f)} at ${w}px`;
        const seen = new Set(), add = (m) => { if (!seen.has(m)) { seen.add(m); out.push(`${where}: ${m}`); } };
        await page.route('**/*', (route) => {
          const u = route.request().url();
          if (/^(file|data|blob):/.test(u)) return route.continue();
          add(`request leaving the machine (blocked): ${u.slice(0, 100)}`);
          return route.abort();
        });
        let phase = 'load';
        // An error raised while the keyboard run operates the controls is the keyboard check's finding.
        page.on('pageerror', (e) => { const m = `script error: ${String(e.message).split('\n')[0].slice(0, 160)}`; if (phase === 'keyboard') keyboard.push(`${rel(dir, f)}: ${m} (while operating controls by keyboard)`); else add(m); });
        page.on('console', (m) => { if (m.type() === 'error' && !/net::ERR_FAILED/.test(m.text())) add(`console error: ${m.text().split('\n')[0].slice(0, 160)}`); });
        page.on('requestfailed', (r) => { if (r.url().startsWith('file:')) add(`failed to load: ${rel(dir, decodeURIComponent(new URL(r.url()).pathname))}`); });
        try {
          await page.goto('file://' + f, { waitUntil: 'load', timeout: 20000 });
          await page.waitForTimeout(+(process.env.GATE_WAIT || 1200));
          // Compare with the device width, not innerWidth: a phone browser widens its layout
          // viewport to fit wide content, which hides the overflow (the planted wide page caught this).
          const side = await page.evaluate(() => document.documentElement.scrollWidth) - w;
          if (side > 1) add(`scrolls sideways by ${side}px`);
          if (!mobile) { phase = 'keyboard'; await keyboardRun(page, (m) => keyboard.push(`${rel(dir, f)}: ${m}`), (m) => kbNotes.push(`${rel(dir, f)}: ${m}`)); }
        } catch (e) { add(`did not load: ${e.message.split('\n')[0]}`); }
        await ctx.close();
      }
    }
  } finally { await browser.close(); }
  return { findings: out, keyboard, kbNotes };
}

// --- the other agents' checkers ---------------------------------------------------------
function delegates(dir, files, tools) {
  const out = [], node = (args) => spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 180000 });
  const pages = files.filter((x) => /\.html?$/i.test(x));
  const a11y = path.join(tools, 'a11y', 'a11y.js');
  if (fs.existsSync(a11y) && !pages.length) out.push({ id: 'a11y', blocks: true, by: 'agent-3', skipped: 'no pages in this folder' });
  else if (fs.existsSync(a11y)) {
    const r = node([a11y, ...pages]);
    if (r.status === 2) out.push({ id: 'a11y', blocks: true, by: 'agent-3', skipped: 'the checker could not run here' });
    else out.push({ id: 'a11y', blocks: true, by: 'agent-3', ok: r.status === 0, findings: r.status === 0 ? [] : lines(r.stdout).filter((l) => /error/i.test(l)).slice(0, 20), note: r.status === 0 ? lastLine(r.stdout) : '' });
  } else out.push({ id: 'a11y', blocks: true, by: 'agent-3', skipped: 'not present' });
  const sent = path.join(tools, 'sentences', 'check.js');
  if (fs.existsSync(sent)) {
    const r = node([sent, '--dir', dir]);
    // Exit 2 means the checker could not run here (no claims registered for this folder): not a failure.
    if (r.status === 2) out.push({ id: 'sentences', blocks: true, by: 'agent-4', skipped: 'no checked sentences registered for this folder' });
    else out.push({ id: 'sentences', blocks: true, by: 'agent-4', ok: r.status === 0, findings: r.status === 0 ? [] : lines(r.stdout).filter((l) => !/^ok\b/.test(l)).slice(0, 20), note: r.status === 0 ? lastLine(r.stdout) : '' });
  } else out.push({ id: 'sentences', blocks: true, by: 'agent-4', skipped: 'not present yet' });
  const led = path.join(tools, 'ledger', 'ledger.js');
  const claimsDir = path.join(tools, 'ledger', 'claims');
  if (fs.existsSync(led) && fs.existsSync(claimsDir) && !fs.existsSync(path.join(claimsDir, path.basename(dir) + '.json'))) {
    out.push({ id: 'ledger', blocks: false, by: 'agent-7', skipped: 'no ledger for this folder' });
  } else if (fs.existsSync(led)) {
    const r = node([led, path.basename(dir), '--dir', dir, '--no-tests', '--json']);
    let fails = [];
    try { fails = JSON.parse(lines(r.stdout).filter((l) => l.startsWith('{')).pop() || '{}').failures || []; } catch {}
    out.push({ id: 'ledger', blocks: false, by: 'agent-7', ok: r.status === 0, findings: fails.map((x) => (typeof x === 'string' ? x : `${x.id || ''} ${x.kind || x.problem || ''} ${x.detail || x.message || ''}`.trim())), note: r.status === 0 ? 'no open problems' : `${fails.length} open problem(s), reported, not blocking` });
  } else out.push({ id: 'ledger', blocks: false, by: 'agent-7', skipped: 'not present' });
  return out;
}
// Other tools print absolute paths; the gate's report shows them relative to the
// explorations folder, so a shared report carries no machine paths.
const ROOT = path.resolve(__dirname, '..', '..');
const lines = (s) => String(s || '').split(ROOT + path.sep).join('').split('\n').map((l) => l.trim()).filter(Boolean);
const lastLine = (s) => lines(s).pop() || '';
const rel = (dir, f) => path.relative(dir, f) || path.basename(f);

async function gate(dir, { staticOnly = false, tools = path.join(__dirname, '..') } = {}) {
  dir = path.resolve(dir);
  const files = walk(dir);
  // The site is the folder's parent (the published explorations root), so a link to a sibling folder is fine.
  const site = path.dirname(dir);
  const results = [];
  const own = checkOwnTests(dir, files);
  results.push({ id: 'links', blocks: true, findings: checkLinks(dir, files, site) });
  results.push({ id: 'outside', blocks: true, findings: checkOutside(dir, files) });
  results.push({ id: 'private', blocks: true, findings: checkPrivate(dir, files) });
  results.push({ id: 'own-tests', blocks: true, findings: own.findings, note: own.note });
  if (staticOnly) results.push({ id: 'browser', blocks: true, skipped: '--static-only' }, { id: 'keyboard', blocks: true, skipped: '--static-only' });
  else {
    const b = await checkBrowser(dir, files);
    if (b.unavailable) results.push({ id: 'browser', blocks: true, unavailable: b.unavailable }, { id: 'keyboard', blocks: true, unavailable: b.unavailable });
    else results.push({ id: 'browser', blocks: true, findings: b.findings }, { id: 'keyboard', blocks: true, findings: b.keyboard, note: b.kbNotes.join('; ') });
  }
  results.push(...delegates(dir, files, tools));
  for (const r of results) if (r.findings && r.ok === undefined) r.ok = r.findings.length === 0;
  const blocked = results.filter((r) => r.blocks && r.ok === false).map((r) => r.id);
  const couldNot = results.filter((r) => r.unavailable).map((r) => r.id);
  return { folder: path.basename(dir), verdict: blocked.length ? 'blocked' : couldNot.length ? 'could not run' : 'release allowed', blocked, results };
}

async function main(argv) {
  const dir = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--tools');
  const tools = argv.includes('--tools') ? path.resolve(argv[argv.indexOf('--tools') + 1]) : undefined;
  if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) { console.error('usage: node checked/gate/gate.js <page folder> [--json] [--static-only] [--tools <dir>]'); return 2; }
  const res = await gate(dir, { staticOnly: argv.includes('--static-only'), tools });
  if (argv.includes('--json')) console.log(JSON.stringify(res, null, 1));
  else {
    console.log(`release gate: ${res.folder}\n`);
    for (const r of res.results) {
      const tag = r.skipped ? 'skip' : r.unavailable ? 'n/a ' : r.ok ? 'ok  ' : r.blocks ? 'FAIL' : 'note';
      console.log(`${tag}  ${r.id.padEnd(10)}${r.by ? ` (${r.by})` : ''}  ${r.skipped || r.unavailable || r.note || (r.ok ? '' : `${r.findings.length} finding(s)${r.blocks ? '' : ', not blocking'}`)}`);
      if (!r.ok && r.findings) for (const f of r.findings.slice(0, 12)) console.log(`        ${f}`);
    }
    console.log(`\nverdict: ${res.verdict}${res.blocked.length ? ` (by ${res.blocked.join(', ')})` : ''}`);
  }
  return res.verdict === 'blocked' ? 1 : res.verdict === 'could not run' ? 2 : 0;
}

if (require.main === module) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e); process.exitCode = 2; });
module.exports = { gate, references, classify, checkLinks, checkOutside, checkPrivate, checkOwnTests, checkBrowser };
