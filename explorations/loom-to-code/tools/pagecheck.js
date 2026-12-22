#!/usr/bin/env node
// Copied from agent-7's pagecheck.js in the AGENT_EXPLOSION sandbox (same author).
// pagecheck: opens sandbox pages in headless Chromium, with no Playwright needed,
// and reports what a visitor would hit: script errors, console errors, files that
// fail to load, and sideways scrolling at phone (390px) and desktop (1280px) widths.
// Read-only apart from a small helper page it writes in agent-7/ and removes again,
// and the screenshots you ask for.
//
//   node agent-7/pagecheck.js agent-3/koans.html [more.html ...] [--shot-phone out.png] [--shot-desktop out.png]
//   node agent-7/pagecheck.js --all        every page of the sandbox
//
// The browser: CHROMIUM_PATH, or else Playwright's downloaded headless shell or
// Chromium in the user's cache folder. Exit code 1 when any page has a problem.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  if (!fs.existsSync(cache)) return null;
  // the headless shell first: it is made for this and starts fastest
  const candidates = [];
  for (const d of fs.readdirSync(cache).sort((a, b) => Number(b.includes('headless')) - Number(a.includes('headless')))) {
    const base = path.join(cache, d);
    if (d.startsWith('chromium_headless_shell-')) candidates.push(path.join(base, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
    if (d.startsWith('chromium-')) candidates.push(path.join(base, 'chrome-linux64', 'chrome'), path.join(base, 'chrome-linux', 'chrome'));
  }
  return candidates.find((c) => fs.existsSync(c)) ?? null;
}

const FRAME = `<!doctype html><meta charset="utf-8"><pre id="out">waiting</pre><script>
const all = decodeURIComponent(location.hash.slice(1)), cut = all.lastIndexOf('|');
const target = all.slice(0, cut), w = all.slice(cut + 1);
const f = document.createElement('iframe');
f.style.width = w + 'px'; f.style.height = '800px'; f.style.border = '0'; f.src = target;
f.onload = () => setTimeout(() => {
  try {
    const doc = f.contentDocument, e = doc.documentElement;
    // images that did not load (lazy ones far below the fold are left alone)
    const broken = [...doc.images].filter((im) => im.getAttribute('src') && im.complete && im.naturalWidth === 0 && im.loading !== 'lazy').map((im) => im.getAttribute('src'));
    // what sticks out past the right edge, outermost first, so the culprit can be named
    const wide = [];
    if (e.scrollWidth > e.clientWidth + 1) for (const el of doc.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.right > e.clientWidth + 1 && wide.length < 3) wide.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '') + ' (' + Math.round(r.width) + 'px wide)');
    }
    document.getElementById('out').textContent = 'WIDTH ' + e.scrollWidth + ' ' + e.clientWidth + ' BROKEN ' + JSON.stringify(broken) + ' WIDE ' + JSON.stringify(wide);
  }
  catch (err) { document.getElementById('out').textContent = 'WIDTH unknown'; }
}, 1500);
document.body.appendChild(f);
</script>`;

function run(chrome, args) {
  // a full Chromium needs --headless; the headless shell is headless already
  const headless = /headless-shell/.test(chrome) ? [] : ['--headless=new'];
  const r = spawnSync(chrome, [...headless, '--no-sandbox', '--disable-gpu', '--enable-logging=stderr', '--v=0', ...args], { encoding: 'utf8', timeout: 30000 });
  return { out: r.stdout || '', err: r.stderr || '' };
}

function check(chrome, pageArg, framePath) {
  // a page may carry a link part: studio.html#puzzle
  const [page, hash = ''] = String(pageArg).split(/#(.*)/s);
  const url = 'file://' + path.resolve(page) + (hash ? '#' + hash : '');
  const issues = [];
  const { err } = run(chrome, ['--virtual-time-budget=4000', '--dump-dom', url]);
  for (const line of err.split('\n')) {
    const m = /CONSOLE\(\d+\)\] "(.*)", source: (\S*)/.exec(line) || /INFO:CONSOLE:\d+\] "(.*)", source: (\S*)/.exec(line);
    if (m && /uncaught|error/i.test(m[1])) issues.push(`console: ${m[1]}`);
    if (/ERR_FILE_NOT_FOUND|Failed to load resource/.test(line)) issues.push(`failed load: ${line.replace(/^.*\] /, '').slice(0, 160)}`);
  }
  const rel = path.relative(path.dirname(framePath), path.resolve(page)).split(path.sep).join('/') + (hash ? '#' + hash : '');
  for (const w of [390, 1280]) {
    const { out } = run(chrome, ['--allow-file-access-from-files', '--virtual-time-budget=4000', '--dump-dom', `file://${framePath}#${encodeURIComponent(`${rel}|${w}`)}`]);
    const m = /WIDTH (\d+) (\d+)/.exec(out);
    const wide = /WIDE (\[.*?\])<\/pre>/.exec(out.replace(/&quot;/g, '"'));
    if (m && Number(m[1]) > Number(m[2]) + 1) issues.push(`scrolls sideways at ${w}px: ${m[1]}px of content in ${m[2]}px` + (wide && JSON.parse(wide[1]).length ? `; sticking out: ${JSON.parse(wide[1]).join(', ')}` : ''));
    const b = /BROKEN (\[.*?\])/.exec(out.replace(/&quot;/g, '"'));
    if (b) for (const src of JSON.parse(b[1])) issues.push(`image did not load: ${src}`);
    if (!m) issues.push(`could not measure the width at ${w}px`);
  }
  return [...new Set(issues)];
}

function main(argv) {
  const pages = [], shots = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--shot-phone') shots.phone = argv[++i];
    else if (argv[i] === '--shot-desktop') shots.desktop = argv[++i];
    else if (argv[i] === '--all') {
      // every page of the sandbox: the top-level index.html and each agent-N/*.html
      const root = path.join(__dirname, '..');
      if (fs.existsSync(path.join(root, 'index.html'))) pages.push(path.join(root, 'index.html'));
      for (const a of fs.readdirSync(root).filter((n) => /^agent-\d+$/.test(n)).sort((x, y) => x.localeCompare(y, 'en', { numeric: true })))
        for (const f of fs.readdirSync(path.join(root, a)).filter((f) => f.endsWith('.html') && !f.startsWith('.')).sort()) pages.push(path.join(root, a, f));
    } else pages.push(argv[i]);
  }
  if (!pages.length) { console.log('usage: node agent-7/pagecheck.js page.html [...] | --all [--shot-phone out.png] [--shot-desktop out.png]'); return 0; }
  const chrome = findChromium();
  if (!chrome) { console.error('pagecheck: no Chromium found; set CHROMIUM_PATH'); return 2; }
  const framePath = path.join(__dirname, `.pagecheck-frame-${process.pid}.html`); // one per run, so runs side by side do not collide
  fs.writeFileSync(framePath, FRAME);
  let bad = 0;
  try {
    for (const page of pages) {
      if (!fs.existsSync(String(page).split(/#(.*)/s)[0])) { console.log(`MISSING ${page}`); bad++; continue; }
      const issues = check(chrome, page, framePath);
      console.log(`${issues.length ? 'PROBLEM' : 'ok     '} ${page}${issues.map((x) => `\n        ${x}`).join('')}`);
      if (issues.length) bad++;
    }
    const [firstFile, firstHash = ''] = String(pages[0]).split(/#(.*)/s);
    const first = 'file://' + path.resolve(firstFile) + (firstHash ? '#' + firstHash : '');
    if (!fs.existsSync(firstFile)) shots.phone = shots.desktop = undefined;
    if (shots.phone) { run(chrome, ['--virtual-time-budget=3000', `--screenshot=${path.resolve(shots.phone)}`, '--window-size=390,844', first]); console.log(`shot   ${shots.phone}`); }
    if (shots.desktop) { run(chrome, ['--virtual-time-budget=3000', `--screenshot=${path.resolve(shots.desktop)}`, '--window-size=1280,900', first]); console.log(`shot   ${shots.desktop}`); }
  } finally {
    fs.rmSync(framePath, { force: true });
  }
  console.log(`${pages.length} page(s), ${bad} with problems`);
  return bad ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { findChromium, check };
