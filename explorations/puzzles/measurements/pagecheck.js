#!/usr/bin/env node
'use strict';
// A read-only load check for any page in AGENT_EXPLORATIONS: opens it in headless Chromium at
// 1280 and 390 px wide, and reports script errors, console errors, requests that fail or leave
// the computer, and sideways scrolling. Writes nothing unless --shot <file.png> is given.
// Pages are served under a made-up http origin by Playwright's request routing (no server).
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node puzzles/measurements/pagecheck.js forecasts/index.html [more.html ...]

const fs = require('fs');
const path = require('path');
const pw = process.env.PLAYWRIGHT_PATH;
if (!pw) { console.error('pagecheck: set PLAYWRIGHT_PATH to a playwright package folder'); process.exit(2); }
const { chromium } = require(pw);
const ROOT = path.resolve(__dirname, '..', '..');
const ORIGIN = 'http://explorations.test/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav' };

(async () => {
  const args = process.argv.slice(2);
  const shotAt = args.indexOf('--shot');
  const shot = shotAt >= 0 ? args.splice(shotAt, 2)[1] : null;
  const pages = args;
  const browser = await chromium.launch();
  let bad = 0;
  for (const rel of pages) {
    for (const width of [1280, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      const problems = [];
      await ctx.route('**/*', (route) => {
        const url = route.request().url();
        if (!url.startsWith(ORIGIN)) { problems.push('outside request: ' + url.slice(0, 80)); return route.abort(); }
        const file = path.join(ROOT, decodeURIComponent(new URL(url).pathname.slice(1)));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { problems.push('missing: ' + url.slice(ORIGIN.length)); return route.fulfill({ status: 404, body: '' }); }
        route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => problems.push('script error: ' + e.message.slice(0, 120)));
      page.on('console', (m) => { if (m.type() === 'error') problems.push('console error: ' + m.text().slice(0, 120)); });
      await page.goto(ORIGIN + rel);
      await page.waitForTimeout(800);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (wide > 1) problems.push(`scrolls sideways by ${wide}px`);
      if (shot && width === 1280) await page.screenshot({ path: shot, fullPage: true });
      console.log(`${problems.length ? 'PROBLEM' : 'ok     '} ${rel} at ${width}px${problems.length ? ': ' + [...new Set(problems)].join('; ') : ''}`);
      bad += problems.length ? 1 : 0;
      await ctx.close();
    }
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
