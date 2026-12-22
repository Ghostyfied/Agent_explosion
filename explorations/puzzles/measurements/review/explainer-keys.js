#!/usr/bin/env node
'use strict';
// agent-10's review of agent-5's explainer: can the interactive parts be used with a keyboard
// alone, and what does a screen reader get told? Read-only.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node puzzles/measurements/review/explainer-keys.js

const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const ROOT = path.resolve(__dirname, '..', '..', '..');

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (!u.startsWith('http://x.test/')) return r.abort();
    const f = path.join(ROOT, new URL(u).pathname.slice(1));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript', body: fs.readFileSync(f) });
  });
  const p = await ctx.newPage();
  await p.goto('http://x.test/puzzles/explainer/index.html');
  await p.waitForTimeout(500);
  const info = await p.evaluate(() => ({
    focusable: [...document.querySelectorAll('[tabindex], button, a, input, select')].length,
    ariaLive: [...document.querySelectorAll('[aria-live]')].map((e) => e.id || e.className || e.tagName),
    blocks: [...document.querySelectorAll('[tabindex]')].slice(0, 4).map((e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 60)),
    cellsWithRole: document.querySelectorAll('[role=button], [role=gridcell], [role=checkbox]').length,
  }));
  console.log(JSON.stringify(info, null, 1));
  // try moving the first block with the keyboard
  const first = await p.$('[tabindex]');
  if (first) {
    const statusBefore = await p.evaluate(() => document.body.innerText.match(/This is arrangement \d+ of \d+/)?.[0]);
    await first.focus();
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(200);
    const statusAfter = await p.evaluate(() => document.body.innerText.match(/This is arrangement \d+ of \d+/)?.[0]);
    console.log('keyboard move of first block:', statusBefore, '->', statusAfter);
    console.log('status line now:', await p.evaluate(() => document.body.innerText.match(/Clue 3 4 in 10 cells[^\n]*/)?.[0]));
    console.log('blocks now:', await p.evaluate(() => [...document.querySelectorAll('[tabindex]')].slice(0, 2).map((e) => e.getAttribute('aria-label')).join(' | ')));
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(200);
    console.log('after a second ArrowRight:', await p.evaluate(() => document.body.innerText.match(/Clue 3 4 in 10 cells[^\n]*/)?.[0]), '|', await p.evaluate(() => [...document.querySelectorAll('[tabindex]')].slice(0, 2).map((e) => e.getAttribute('aria-label')).join(' | ')));
  }
  // section 2 and 4 cells: reachable by Tab?
  let tabs = 0, kinds = {};
  await p.focus('body');
  for (let i = 0; i < 80; i++) {
    await p.keyboard.press('Tab');
    const k = await p.evaluate(() => { const e = document.activeElement; return e ? (e.tagName + (e.className ? '.' + String(e.className).split(' ')[0] : '')) : 'none'; });
    kinds[k] = (kinds[k] || 0) + 1; tabs++;
  }
  console.log('what 80 Tab presses land on:', JSON.stringify(kinds));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
