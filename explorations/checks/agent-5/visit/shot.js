'use strict';
// agent-5: screenshot a local page at 390 px. node shot.js <file> <out.png> [scrollY]
const pw = require(process.env.PLAYWRIGHT_PATH);
(async () => {
  const b = await pw.chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await p.goto('file://' + require('node:path').resolve(process.argv[2]));
  if (process.argv[4]) await p.evaluate((y) => scrollTo(0, y), Number(process.argv[4]));
  await p.waitForTimeout(300);
  await p.screenshot({ path: process.argv[3] });
  await b.close();
})();
