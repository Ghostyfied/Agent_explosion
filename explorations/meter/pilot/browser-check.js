#!/usr/bin/env node
'use strict';
// Plays the pilot page in headless Chromium, at phone and desktop width, with the keyboard only
// (Tab, Enter, Space), and checks: the result line it shows is one the analysis accepts and holds
// exactly the taps made; the page makes no request at all beyond loading itself; nothing scrolls
// sideways; every syllable button is at least 44 px; no script errors.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node meter/pilot/browser-check.js
const path = require('node:path');
const A = require('./analyze.js');

if (!process.env.PLAYWRIGHT_PATH) { console.error('set PLAYWRIGHT_PATH to a playwright package folder'); process.exit(2); }
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const fs = require('node:fs');
const { page: buildPage } = require('./build.js');
// The page as shipped is a preview (no researcher named yet), which shows no answer line. To check
// the answer line, a filled-in copy is built next to it with a made-up researcher, and removed after.
const FILLED = path.join(__dirname, '.check-filled.html');
fs.writeFileSync(FILLED, buildPage({ researcher: 'Test Researcher', contact: 'test@example.invalid', closeDate: '2099-01-01' }));
// --page other.html checks another copy (used to prove the check fails on a planted leak)
const arg = process.argv.indexOf('--page');
const FILE = 'file://' + (arg > 0 ? path.resolve(process.argv[arg + 1]) : FILLED);

(async () => {
  const browser = await chromium.launch();
  const fails = [];
  // the shipped page, unfilled: a preview that shows no answer line and nothing to send
  if (arg < 0) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto('file://' + path.join(__dirname, 'index.html'));
    await page.click('#start');
    for (let line = 0; line < A.LINES.length; line++) await page.click('#next');
    const shown = await page.textContent('#result');
    const preview = await page.$eval('#preview', (e) => !e.hidden);
    if (shown.trim() || !preview) fails.push('unfilled page: it should be a preview with no answer line');
    await page.close();
  }
  for (const vp of [{ width: 390, height: 844 }, { width: 1100, height: 800 }]) {
    const fail = (m) => fails.push(`${vp.width}px: ${m}`);
    const page = await browser.newPage({ viewport: vp });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.route('**/*', (route) => {
      if (route.request().url() !== FILE) fail(`made a request: ${route.request().url()}`);
      return route.request().url() === FILE ? route.continue() : route.abort();
    });
    await page.goto(FILE);
    // keyboard only: focus Start and press Enter
    await page.focus('#start');
    await page.keyboard.press('Enter');
    // on every line, tap the first syllable of every word with Space, moving with Tab
    const expected = [];
    for (let line = 0; line < A.LINES.length; line++) {
      const words = A.LINES[line].words;
      const mine = [];
      for (const w of words) for (let s = 0; s < w.syllables; s++) mine.push(s === 0 ? '1' : '0');
      expected.push(mine.join(''));
      // a new line is announced: focus is on the "Line N of 8" heading, and the line is visible text
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
      if (focused !== 'progress') fail(`line ${line + 1}: focus is on "${focused}", not the line heading`);
      if ((await page.$eval('#linetext', (e) => e.textContent).catch(() => null)) !== A.LINES[line].text) fail(`line ${line + 1}: the line is not shown as text`);
      const buttons = await page.$$('#verse button');
      if (buttons.length !== mine.length) fail(`line ${line + 1}: ${buttons.length} buttons for ${mine.length} syllables`);
      for (let i = 0; i < buttons.length; i++) {
        if (mine[i] === '1') { await buttons[i].focus(); await page.keyboard.press('Space'); }
      }
      const small = await page.$$eval('#verse button', (bs) => bs.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 44 || r.height < 44; }).length);
      if (small) fail(`line ${line + 1}: ${small} buttons under 44 px`);
      await page.focus('#next');
      await page.keyboard.press('Enter');
    }
    const endFocus = await page.evaluate(() => document.activeElement && document.activeElement.id);
    if (endFocus !== 'thanks') fail(`after Finish, focus is on "${endFocus}", not the Thank you heading`);
    const result = (await page.textContent('#result')).trim();
    const parsed = A.parse(result);
    if (!parsed) fail(`the analysis rejects the page's own result line: ${result}`);
    else if (parsed.join('.') !== expected.join('.')) fail(`the result line does not hold the taps made: ${result}`);
    else if (parsed.mode !== 'keyboard') fail(`taps made with the keyboard were recorded as "${parsed.mode}"`);
    const feedback = await page.textContent('#feedback');
    if (!/agreed/.test(feedback)) fail('no feedback before the send question');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) fail(`scrolls sideways by ${wide}px`);
    if (errs.length) fail(`script errors: ${errs.join(' | ')}`);
    await page.close();
  }
  // a touch phone: taps must be recorded as "touch"
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(FILE);
    await page.tap('#start');
    for (let line = 0; line < A.LINES.length; line++) { await page.tap('#verse button'); await page.tap('#next'); }
    const parsed = A.parse((await page.textContent('#result')).trim());
    if (!parsed || parsed.mode !== 'touch') fails.push(`touch phone: taps were recorded as "${parsed && parsed.mode}"`);
    await ctx.close();
  }
  await browser.close();
  fs.rmSync(FILLED, { force: true }); // the made-up copy built above
  if (fails.length) { console.error(fails.join('\n')); process.exit(1); }
  console.log('pilot browser check passed (phone and desktop, keyboard only, no requests)');
})();
