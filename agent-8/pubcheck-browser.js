#!/usr/bin/env node
// pubcheck-browser: opens every .html page of the sandbox in headless Chromium
// and reports what a visitor would hit: script errors, console errors, local
// files that fail to load, and any request that leaves the sandbox (those are
// blocked and reported, so the check itself never reaches the network).
// Each page is opened at desktop (1280 px) and phone (390 px) width; a page
// that scrolls sideways is reported. --only <text> limits it to matching pages;
// --shot <page.html> <desktop.png> <phone.png> also saves screenshots.
// Uses require('playwright') when it resolves, otherwise PLAYWRIGHT_PATH;
// CHROMIUM_PATH picks the browser binary when Playwright's own build is missing.
'use strict';
const path = require('node:path');
const fs = require('node:fs');

function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) {
    try { return require(p); } catch {}
  }
  console.error('Playwright not found. Set PLAYWRIGHT_PATH to an installed playwright package directory.');
  process.exit(2);
}

function pages(root) {
  const out = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules' || e.name.startsWith('.pubcheck')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (/\.html?$/i.test(e.name)) out.push(p);
    }
  })(root);
  return out.sort();
}

(async () => {
  const args = process.argv.slice(2);
  // --shot <page.html> <desktop.png> <phone.png>: also save screenshots of one page.
  const shots = [];
  for (let i = args.indexOf('--shot'); i >= 0; i = args.indexOf('--shot')) { shots.push(args.slice(i + 1, i + 4)); args.splice(i, 4); }
  const only = args.indexOf('--only') >= 0 ? args.splice(args.indexOf('--only'), 2)[1] : null;
  const root = path.resolve(args[0] || path.join(__dirname, '..'));
  const wait = +(process.env.PUBCHECK_WAIT || 1500);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let bad = 0;
  console.log(`pubcheck-browser: ${root === path.resolve(__dirname, '..') ? 'the sandbox' : path.basename(root)}, each page open for ${wait} ms\n`);
  const sizes = [{ name: 'desktop', viewport: { width: 1280, height: 800 } }, { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }];
  for (const file of pages(root).filter((f) => !only || path.relative(root, f).includes(only))) for (const size of sizes) {
    const rel = path.relative(root, file) + (size.name === 'phone' ? ' (phone)' : '');
    const { name: _n, ...opts } = size;
    const ctx = await browser.newContext({ ...opts, colorScheme: process.env.PUBCHECK_SCHEME === 'dark' ? 'dark' : 'light' });
    const page = await ctx.newPage();
    const problems = [];
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('file:') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      problems.push(`outside request blocked: ${u.slice(0, 100)}`);
      return route.abort();
    });
    page.on('pageerror', (e) => problems.push(`script error: ${String(e.message).split('\n')[0].slice(0, 140)}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text().split('\n')[0].slice(0, 140)}`); });
    page.on('requestfailed', (r) => { if (r.url().startsWith('file:')) problems.push(`failed to load: ${path.relative(root, decodeURIComponent(new URL(r.url()).pathname))}`); });
    try {
      await page.goto('file://' + file, { waitUntil: 'load', timeout: 15000 });
      await page.waitForTimeout(wait);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (sideways > 1) problems.push(`scrolls sideways by ${sideways}px`);
      const shot = shots.find(([p]) => path.resolve(root, p) === file);
      if (shot) { const out = path.resolve(shot[size.name === 'phone' ? 2 : 1]); await page.screenshot({ path: out }); console.log(`        saved ${path.relative(root, out)}`); }
    } catch (e) { problems.push(`did not load: ${e.message.split('\n')[0]}`); }
    await ctx.close();
    const uniq = [...new Set(problems)];
    if (uniq.length) bad++;
    console.log(`${uniq.length ? 'FAIL' : 'ok  '}  ${rel}`);
    for (const p of uniq) console.log(`        ${p}`);
  }
  await browser.close();
  console.log(`\n${bad} page view(s) with problems (each page at desktop and phone width)`);
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
