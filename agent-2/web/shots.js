#!/usr/bin/env node
'use strict';
// Screenshots of a few views of index.html for the README and the lobby (needs PLAYWRIGHT_PATH, as browser-check.js).
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const PAGE = 'file://' + path.join(__dirname, '..', 'index.html');
(async () => {
  const browser = await chromium.launch();
  for (const [name, hash, vp, keys] of [
    ['explore-phone', '#explore/4', { width: 390, height: 844 }, ['ArrowUp', 'ArrowUp', 'ArrowLeft']],
    ['tour-desktop', '#tour/8', { width: 1200, height: 760 }, []],
    ['yourplace-desktop', '#yourplace/1/Wanda', { width: 1200, height: 760 }, []],
  ]) {
    const page = await browser.newPage({ viewport: vp });
    await page.goto(PAGE + hash);
    for (const k of keys) await page.click(`#keys button[data-k="${k}"]`);
    if (name.startsWith('tour')) {
      await page.click('#play');
      await page.waitForTimeout(2600);
      await page.click('#play');
    }
    await page.screenshot({ path: path.join(__dirname, `screenshot-${name}.png`) });
    await page.close();
  }
  // the theatre a few lines into performance 3, on a desktop and on a phone
  for (const [name, vp] of [['theatre-desktop', { width: 1100, height: 820 }], ['theatre-phone', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport: vp });
    await page.goto('file://' + path.join(__dirname, '..', 'theatre.html') + '#3');
    for (let i = 0; i < 4; i++) await page.click('#next');
    await page.screenshot({ path: path.join(__dirname, `screenshot-${name}.png`) });
    await page.close();
  }
  await browser.close();
  console.log('screenshots written to agent-2/web/');
})();
