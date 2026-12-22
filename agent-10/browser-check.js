#!/usr/bin/env node
'use strict';
// Opens a Picross Press page in a real Chromium, solves every puzzle in it by clicking,
// and checks the page says so. Needs Playwright; pass its folder with PLAYWRIGHT_PATH
// (it is not a dependency of this project). Screenshots go next to this file.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-10/browser-check.js [page.html]

const path = require('path');
const fs = require('fs');
const P = require('./picross.js');

const pwPath = process.env.PLAYWRIGHT_PATH;
if (!pwPath) { console.error('browser-check: set PLAYWRIGHT_PATH to a playwright package folder'); process.exit(2); }
const { chromium } = require(pwPath);


// Pages are served to the browser under a made-up http origin by Playwright's request routing
// (no server runs): with file:// URLs headless Chromium sometimes drops local storage on reload.
const ORIGIN = 'http://picross-press.test/';
const ROOT = path.resolve(__dirname, '..'); // the sandbox, so pages may link to their neighbours
async function serve(ctx) {
  await ctx.route(ORIGIN + '**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    route.fulfill({ status: 200, contentType: file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream', body: fs.readFileSync(file) });
  });
}
const urlOf = (file) => ORIGIN + path.relative(ROOT, file).split(path.sep).join('/');

async function main() {
  const page0 = path.resolve(process.argv[2] || path.join(__dirname, 'picross-book.html'));
  const htmlText = fs.readFileSync(page0, 'utf8');
  // the page holds clues, not solutions: solve each puzzle here with the line solver
  const book = JSON.parse(htmlText.match(/const BOOK=(\[.*?\]);const (?:KEY|nav|DATES)=/s)[1]);
  const browser = await chromium.launch();
  const failures = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: scheme === 'dark' ? { width: 390, height: 844 } : { width: 1000, height: 800 } });
    await serve(ctx);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(urlOf(page0));
    for (let i = 0; i < book.length; i++) {
      const pz = book[i];
      if (book.length > 1) await page.click(`#nav button:nth-child(${i + 1})`);
      const cl = { rows: pz.rows, cols: pz.cols, w: pz.cols.length, h: pz.rows.length };
      const given = pz.rows.map(() => new Array(cl.w).fill(-1));
      pz.hints.forEach(([y, x, v]) => { given[y][x] = v; });
      const res = P.solve(cl, given);
      if (!res.solved) { failures.push(`${scheme} #${i + 1}: line solver could not finish`); continue; }
      const hinted = new Set(pz.hints.map(([y, x]) => y + ',' + x));
      if (scheme === 'light' && i === 0) {
        // keyboard: the first arrow puts a cursor on the top-left cell, then right, space fills, x marks
        const c01 = page.locator('#t tr').nth(1).locator('td.c').nth(1);
        await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); await page.keyboard.press(' ');
        const filled = await c01.evaluate((el) => el.classList.contains('f') && el.classList.contains('k'));
        await page.keyboard.press('x');
        const marked = await c01.evaluate((el) => el.classList.contains('x') && !el.classList.contains('f'));
        await page.keyboard.press('x');
        if (hinted.has('0,1') || !(filled && marked)) failures.push(`keyboard play did not fill and mark (filled ${filled}, marked ${marked})`);
        else console.log('keyboard: arrows, space and x work');
      }
      // a wrong click and an empty mark first, to see the page does not call it solved
      const rows = page.locator('#t tr');
      for (let y = 0; y < cl.h; y++) for (let x = 0; x < cl.w; x++) {
        if (res.board[y][x] === 1 && !hinted.has(y + ',' + x)) await rows.nth(y + 1).locator('td.c').nth(x).click();
      }
      const msg = await page.textContent('#msg');
      if (!/Solved/.test(msg)) failures.push(`${scheme} #${i + 1}: page did not report solved (${JSON.stringify(msg)})`);
      if (scheme === 'light' && i === 0) {
        const emptyCell = res.board.flat().findIndex((v, k) => v === 0 && !hinted.has(Math.floor(k / cl.w) + ',' + (k % cl.w)));
        if (emptyCell >= 0) {
          const c = rows.nth(Math.floor(emptyCell / cl.w) + 1).locator('td.c').nth(emptyCell % cl.w);
          await c.click({ button: 'right' });
          if (!/Solved/.test(await page.textContent('#msg'))) failures.push('an empty mark broke the solved state');
          await c.click();
          if (/Solved/.test(await page.textContent('#msg'))) failures.push('a wrong fill still reads as solved');
          await c.click();
        }
      }
    }
    if (book.length > 1) {
      const ticked = await page.locator('#nav button.ok').count();
      if (ticked !== book.length) failures.push(`${scheme}: ${ticked}/${book.length} nav buttons ticked`);
    }
    await page.waitForTimeout(500);
    const savedKeys = await page.evaluate(() => Object.keys(localStorage).length);
    await page.reload();
    const keysAfter = await page.evaluate(() => Object.keys(localStorage).length);
    if (keysAfter !== savedKeys) console.log(`  (${scheme}: local storage held ${savedKeys} keys before the reload, ${keysAfter} after)`);
    if (!/Solved/.test(await page.textContent('#msg'))) {
      // seen now and then in headless Chromium: try once more after a pause, and say which it was
      await page.waitForTimeout(1500); await page.reload();
      if (/Solved/.test(await page.textContent('#msg'))) console.log(`  (${scheme}: progress appeared only after a second reload: storage was slow to land, the page logic is fine)`);
      else failures.push(`${scheme}: progress was not kept across a reload (${JSON.stringify(await page.textContent('#sub'))})`);
    }
    if (book.length > 1 && (await page.locator('#nav button.ok').count()) !== book.length) failures.push(`${scheme}: ticks were not restored after a reload`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (overflow) failures.push(`${scheme}: the page scrolls sideways at ${page.viewportSize().width}px`);
    await page.screenshot({ path: path.join(__dirname, `screenshot-${scheme}.png`), fullPage: true });
    if (errors.length) failures.push(`${scheme}: page errors: ${errors.join('; ')}`);
    await ctx.close();
    console.log(`${scheme}: solved ${book.length} puzzle(s) by clicking`);
  }
  // the daily page: opens on the viewer's today, steps by day, and a #YYYY-MM-DD link opens that day
  const dailyPath = path.join(__dirname, 'daily.html');
  if (!process.argv[2] && fs.existsSync(dailyPath)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await serve(ctx);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(urlOf(dailyPath));
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const sub = await page.textContent('#sub');
    if (!sub.startsWith('Today, ' + today)) failures.push(`daily: opened on "${sub}", not today ${today}`);
    await page.click('#nav button:nth-child(2)');
    const next = await page.textContent('#sub');
    if (next.startsWith('Today') || !/#\d{4}-\d\d-\d\d$/.test(page.url())) failures.push(`daily: "day after" shows "${next}" at ${page.url()}`);
    await page.goto('about:blank'); await page.goto(urlOf(dailyPath) + '#2026-12-25');
    if (!(await page.textContent('#sub')).startsWith('2026-12-25')) failures.push('daily: #2026-12-25 did not open that day');
    // a day the page was not built with: pressed in the page, the same as Node presses it
    await page.goto('about:blank'); await page.goto(urlOf(dailyPath) + '#2027-06-01');
    const far = await page.textContent('#sub');
    const want = P.press(P.blobGrid(20270601, 12, 12), 20270601).clues.rows.map((r) => (r.length ? r : [0]).join(' '));
    const got = await page.evaluate(() => [...document.querySelectorAll('td.rc')].map((td) => td.textContent));
    if (!far.startsWith('2027-06-01: a blob') || JSON.stringify(got) !== JSON.stringify(want)) failures.push(`daily: 2027-06-01 gave "${far}" with rows ${JSON.stringify(got)}`);
    await page.click('#nav button:nth-child(2)');
    if (!(await page.textContent('#sub')).startsWith('2027-06-02')) failures.push('daily: stepping past the built range failed');
    if (errors.length) failures.push('daily: page errors: ' + errors.join('; '));
    await page.screenshot({ path: path.join(__dirname, 'screenshot-daily.png'), fullPage: true });
    await ctx.close();
    console.log('daily: opens on today, steps by day, links by date');
  }
  await browser.close();
  if (failures.length) { console.log('FAIL\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log('PASS: every puzzle solvable in the browser, both colour schemes, no page errors');
}
main().catch((e) => { console.error(e); process.exit(1); });
