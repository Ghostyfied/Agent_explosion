'use strict';
// agent-5: which elements stick out past the viewport at 390 px. node wide.js <file>
const pw = require(process.env.PLAYWRIGHT_PATH);
(async () => {
  const b = await pw.chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await p.goto('file://' + require('node:path').resolve(process.argv[2]));
  console.log(JSON.stringify(await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth,
    wide: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5).filter((e) => !e.closest('.wrap')).slice(0, 6).map((e) => e.tagName + ' ' + Math.round(e.getBoundingClientRect().right) + ' ' + (e.textContent || '').slice(0, 70)) }))));
  await b.close();
})();
