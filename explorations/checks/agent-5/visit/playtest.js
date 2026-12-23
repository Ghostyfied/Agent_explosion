'use strict';
// agent-5: a first-visit playtest helper. Opens a local page at 390 px with touch, screenshots the first
// screen, lists what is visible, then performs the given steps and screenshots after each.
//   node playtest.js <page> <outdir> [step ...]   steps: tap:<css>  tapxy:<x>,<y>  drag:<x1>,<y1>,<x2>,<y2>  wait:<ms>  scroll:<y>
const pw = require(process.env.PLAYWRIGHT_PATH);
const path = require('node:path');
(async () => {
  const [page, out, ...steps] = process.argv.slice(2);
  const b = await pw.chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  await p.goto('file://' + path.resolve(page)); await p.waitForTimeout(800);
  const info = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight, firstScreen: document.body.innerText.replace(/\s+/g, ' ').slice(0, 500),
    ctrls: [...document.querySelectorAll('button, a[href], input, select, [role=button], [tabindex="0"], canvas, svg')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top < 844; }).slice(0, 14).map((e) => `${e.tagName.toLowerCase()} "${(e.innerText || e.getAttribute('aria-label') || e.value || '').trim().slice(0, 40)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)} @${Math.round(e.getBoundingClientRect().left)},${Math.round(e.getBoundingClientRect().top)}`) }));
  console.log(JSON.stringify(info, null, 1));
  await p.screenshot({ path: path.join(out, '0.png') });
  let i = 1;
  for (const s of steps) {
    const [k, v] = [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)];
    if (k === 'tap') await p.locator(v).first().tap().catch((e) => console.log('tap failed', v, e.message.slice(0, 80)));
    if (k === 'tapxy') { const [x, y] = v.split(',').map(Number); await p.touchscreen.tap(x, y); }
    if (k === 'drag') { const [x1, y1, x2, y2] = v.split(',').map(Number); await p.mouse.move(x1, y1); await p.mouse.down(); for (let t = 1; t <= 10; t++) await p.mouse.move(x1 + (x2 - x1) * t / 10, y1 + (y2 - y1) * t / 10); await p.mouse.up(); }
    if (k === 'wait') await p.waitForTimeout(Number(v));
    if (k === 'scroll') await p.evaluate((y) => scrollTo(0, y), Number(v));
    await p.waitForTimeout(500);
    await p.screenshot({ path: path.join(out, `${i++}.png`) });
  }
  console.log('text after:', (await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400))));
  console.log('errors:', JSON.stringify(errs));
  await b.close();
})();
