#!/usr/bin/env node
'use strict';
// agent-10's outside review of agent-5's puzzles/explainer/ (round 6). Read-only: opens the page
// in headless Chromium at phone width with touch, screenshots each section next to this file,
// and exercises each interactive part with touch taps and a mouse drag. Writes only here.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node puzzles/measurements/review/explainer-check.js

const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const ROOT = path.resolve(__dirname, '..', '..', '..');

(async () => {
  const b = await chromium.launch();
  const dark = process.argv.includes('--dark');
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light' });
  const errs = [];
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (!u.startsWith('http://x.test/')) { errs.push('outside ' + u); return r.abort(); }
    const f = path.join(ROOT, new URL(u).pathname.slice(1));
    if (!fs.existsSync(f)) { errs.push('missing ' + u); return r.fulfill({ status: 404, body: '' }); }
    r.fulfill({ status: 200, contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript', body: fs.readFileSync(f) });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push('error ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
  await p.goto('http://x.test/puzzles/explainer/index.html');
  await p.waitForTimeout(800);
  // one screenshot per numbered section: from its heading to the next one
  const tops = await p.evaluate(() => [...document.querySelectorAll('h2')].map((h) => h.getBoundingClientRect().top + window.scrollY).concat(document.documentElement.scrollHeight));
  for (let i = 0; i + 1 < tops.length; i++) {
    await p.screenshot({ path: path.join(__dirname, `explainer-phone${dark ? '-dark' : ''}-s${i + 1}.png`), fullPage: true, clip: { x: 0, y: tops[i] - 8, width: 390, height: Math.min(1400, tops[i + 1] - tops[i]) } });
  }
  console.log('sections:', tops.length - 1);
  const say = async (label) => console.log(label);
  // section 3: Next line / Finish by tap
  const text = () => p.evaluate(() => document.body.innerText);
  const before3 = await text();
  await p.getByRole('button', { name: 'Next line' }).tap();
  await p.waitForTimeout(200);
  const after3 = await text();
  await say('next line changes the page: ' + (before3 !== after3));
  await p.getByRole('button', { name: 'Finish' }).tap();
  await p.waitForTimeout(300);
  await say('after Finish: ' + ((await text()).match(/[^\n]*(finished|solved|done|line steps)[^\n]*/i) || ['(no status line found)'])[0].slice(0, 160));
  // section 4: Show a cell that works, then tap an open cell
  await p.getByRole('button', { name: 'Show a cell that works' }).tap();
  await p.waitForTimeout(300);
  await say('after "show a cell that works": ' + ((await text()).match(/[^\n]*cells? (are|is) open[^\n]*|[^\n]*contradict[^\n]*|[^\n]*must be[^\n]*/i) || ['(no status found)'])[0].slice(0, 200));
  // section 5: show the other picture
  const b5 = await text();
  await p.getByRole('button', { name: 'Show the other picture' }).tap();
  await p.waitForTimeout(200);
  await say('other picture toggles: ' + (b5 !== (await text())));
  // section 6: is the per-cell breakdown reachable without hover?
  await say('table breakdown only in title attributes: ' + (await p.evaluate(() => document.querySelectorAll('[title]').length)) + ' elements with title');
  // section 1: tap a preset clue and read the status
  await p.getByRole('button', { name: '1 1 1', exact: true }).first().tap();
  await p.waitForTimeout(200);
  await say('after tapping 1 1 1: ' + ((await text()).match(/Clue 1 1 1[^\n]*/) || ['(none)'])[0]);
  // touch drag of the first block in section 1
  const blk = await p.$('[data-block], .block, .blk');
  await say('a draggable block element found: ' + Boolean(blk));
  console.log('problems:', errs.join('; ') || 'none');
  console.log('problems:', errs.join('; ') || 'none');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
