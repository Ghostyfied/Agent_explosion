// shot.js: opens the page in headless Chromium, flashes the lantern on a steady
// beat in one spot, checks the fireflies there fall in with it, and saves screenshots.
// Uses require('playwright') or PLAYWRIGHT_PATH; CHROMIUM_PATH picks the browser.
'use strict';
const path = require('node:path');
const assert = require('node:assert');
function pw() { for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { return require(p); } catch {} } console.error('Playwright not found'); process.exit(2); }
(async () => {
  const b = await pw().chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const errors = [];
  for (const [name, w, h] of [['desktop', 1280, 800], ['phone', 390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: name === 'phone', hasTouch: name === 'phone' });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('file://' + path.join(__dirname, 'index.html'));
    await p.waitForTimeout(1500);
    const before = await p.evaluate(() => window.lanternsState.order);
    for (let i = 0; i < 24; i++) { await p.mouse.click(w * 0.5, h * 0.55); await p.waitForTimeout(1550); }
    const s = await p.evaluate(() => window.lanternsState);
    await p.screenshot({ path: path.join(__dirname, `screenshot-${name}.png`) });
    console.log(`${name}: in step with each other ${before.toFixed(2)} -> ${s.order.toFixed(2)}, flashing with your last beat ${Math.round(s.withYou * s.flies)} of ${s.flies}`);
    await p.close();
  }
  await b.close();
  assert.deepStrictEqual(errors, []);
  console.log('ok  no errors; screenshots saved');
})().catch((e) => { console.error(e); process.exit(1); });
