'use strict';
// agent-5: plays send/agent-5 in headless Chromium at 390 px by tapping the right squares. node send-play.js
const pw = require(process.env.PLAYWRIGHT_PATH);
const P = require('../../../send/agent-5/pics.js');
(async () => {
  const b = await pw.chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + require('node:path').resolve(__dirname, '../../../send/agent-5/index.html') + '#for=Sam&from=Alex&pic=heart&note=%3Cb%3Ehi%3C%2Fb%3E');
  const g = P.grid(P.PICS.heart.rows), cells = p.locator('.cell');
  const t0 = Date.now();
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (g[i][j]) await cells.nth(i * 5 + j).tap();
  console.log(JSON.stringify({ title: await p.title(), h1: await p.textContent('h1'), msg: await p.textContent('#msg'), note: await p.textContent('#note'), noteHtml: await p.innerHTML('#note'), ms: Date.now() - t0,
    cell: await cells.first().evaluate((e) => Math.round(e.getBoundingClientRect().width)), sw: await p.evaluate(() => document.documentElement.scrollWidth), out: await p.inputValue('#out'), errs }));
  await p.waitForTimeout(900); await p.screenshot({ path: __dirname + '/send-agent-5-won.png' });
  await b.close();
})();
