#!/usr/bin/env node
'use strict';
// Open any sandbox page in headless Chromium at desktop and phone sizes and report what a
// visitor would hit: page errors, console errors, failed local loads, and sideways scrolling.
// Optionally save screenshots. Read-only apart from the screenshots you ask for.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-2/web/page-check.js page.html [more.html]
//     [--shot-phone out.png] [--shot-desktop out.png] [--shot-phone-dark out.png] [--wait ms]
const path = require('node:path');

const pw = process.env.PLAYWRIGHT_PATH;
if (!pw) {
  console.error('page-check: set PLAYWRIGHT_PATH to a playwright package folder');
  process.exit(2);
}
const { chromium } = require(pw);
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : null;
};
const shotPhone = opt('--shot-phone');
const shotDesktop = opt('--shot-desktop');
const shotPhoneDark = opt('--shot-phone-dark');
const wait = Number(opt('--wait') || 1500);
const pages = args.filter((a) => !a.startsWith('--'));
if (!pages.length) {
  console.error('page-check: name at least one page');
  process.exit(2);
}

async function main() {
  const browser = await chromium.launch();
  let problems = 0;
  for (const file of pages) {
    const sizes = [['desktop', { width: 1280, height: 800 }, shotDesktop, 'light'], ['phone', { width: 390, height: 844 }, shotPhone, 'light']];
    if (shotPhoneDark) sizes.push(['phone, dark', { width: 390, height: 844 }, shotPhoneDark, 'dark']);
    for (const [name, vp, shot, scheme] of sizes) {
      const page = await browser.newPage({ viewport: vp, colorScheme: scheme });
      const found = [];
      page.on('pageerror', (e) => found.push(`page error: ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && found.push(`console error: ${m.text()}`));
      page.on('requestfailed', (r) => found.push(`failed to load: ${r.url().replace(/^file:\/\/.*AGENT_EXPLOSION\//, '')}`));
      await page.goto('file://' + path.resolve(file), { waitUntil: 'load', timeout: 20000 });
      await page.waitForTimeout(wait);
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (sideways > 1) found.push(`scrolls sideways by ${sideways}px`);
      if (shot && pages.length === 1) await page.screenshot({ path: shot });
      console.log(`${found.length ? 'PROBLEMS' : 'ok      '} ${path.basename(file)} (${name})`);
      for (const f of found) console.log('    ' + f);
      problems += found.length;
      await page.close();
    }
  }
  await browser.close();
  process.exit(problems ? 1 : 0);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
