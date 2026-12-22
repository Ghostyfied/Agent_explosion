#!/usr/bin/env node
'use strict';
// Opens meter/index.html in headless Chromium (desktop and phone) and checks it works: the example
// scans, typing new verse rescans it, the chosen metre is counted, and nothing throws.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node meter/web/browser-check.js [--shots]
// With --shots it also saves the screenshots in meter/web/ (desktop, phone, phone in dark mode).
const path = require('node:path');

if (!process.env.PLAYWRIGHT_PATH) {
  console.error('set PLAYWRIGHT_PATH to a playwright package folder');
  process.exit(2);
}
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const shots = process.argv.includes('--shots');

(async () => {
  const browser = await chromium.launch();
  const fails = [];
  for (const vp of [{ width: 1100, height: 800 }, { width: 390, height: 844 }]) {
    const fail = (m) => fails.push(`${vp.width}px: ${m}`);
    const page = await browser.newPage({ viewport: vp });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
    if ((await page.$$('#lines li')).length !== 4) fail('the example did not scan into four lines');
    await page.fill('#verse', 'Tyger Tyger, burning bright,\nIn the forests of the night;');
    await page.selectOption('#meant', 'trochaic 4');
    const summary = await page.textContent('#summary');
    if (summary !== '2 of 2 lines fit') fail(`the trochaic summary was "${summary}"`);
    const title = (await page.getAttribute('#lines span.stress', 'title')) || '';
    if (!/syllable/.test(title)) fail('words do not say how they were read');
    // tapping a word shows how it was read (phones have no tooltips)
    await page.click('#lines li:first-child span[data-info]');
    const info = await page.textContent('#lines li:first-child .info');
    if (!/^tyger: \d syllable/.test(info)) fail(`tapping a word showed "${info}"`);
    // one group of marks per word
    const marks = await page.textContent('#lines li:first-child .marks');
    if (!/^\/x \/x \/x \/ /.test(marks)) fail(`the marks were "${marks}"`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) fail(`the page scrolls sideways by ${wide}px`);
    if (errs.length) fail(`page errors: ${errs.join(' | ')}`);
    await page.close();
  }
  if (shots) {
    for (const [file, vp, colorScheme] of [['screenshot.png', { width: 1100, height: 800 }, 'light'], ['screenshot-phone.png', { width: 390, height: 844 }, 'light'], ['screenshot-phone-dark.png', { width: 390, height: 844 }, 'dark']]) {
      const page = await browser.newPage({ viewport: vp, colorScheme });
      await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
      await page.screenshot({ path: path.join(__dirname, file), fullPage: true });
      await page.close();
    }
  }
  await browser.close();
  if (fails.length) {
    console.error(fails.join('\n'));
    process.exit(1);
  }
  console.log('browser check passed (desktop and phone)');
})();
