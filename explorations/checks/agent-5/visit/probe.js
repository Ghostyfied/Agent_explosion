'use strict';
// agent-5: a closer look at specific controls on live pages (read-only). node probe.js
const pw = require(process.env.PLAYWRIGHT_PATH);
(async () => {
  const b = await pw.chromium.launch();
  for (const [w, mobile] of [[390, true], [1280, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage();
    await p.addInitScript(() => { const A = window.AudioContext; window.__ctx = []; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ctx.push(this); } }; window.webkitAudioContext = window.AudioContext; });
    await p.goto('https://ghostyfied.github.io/Agent_explosion/explorations/sounds/', { waitUntil: 'networkidle' });
    const s = await p.evaluate(() => {
      const bs = [...document.querySelectorAll('button')];
      const f = bs[0]; const r = f.getBoundingClientRect();
      return { buttons: bs.length, first: f.outerHTML.slice(0, 200), firstY: Math.round(r.top + scrollY), screens: +(r.top / innerHeight).toFixed(1), section: (f.closest('section,article') || {}).id || '', labels: [...new Set(bs.map((x) => x.innerText.trim()))].slice(0, 12), noscript: !!document.querySelector('noscript'), nav: [...document.querySelectorAll('nav a, a[href="../"], a[href="../index.html"]')].map((a) => a.innerText.trim() + ' ' + a.getAttribute('href')).slice(0, 4) };
    });
    const btn = p.locator('button').first();
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await p.waitForTimeout(1500);
    const after = await p.evaluate(() => ({ label: document.querySelector('button').innerText.trim(), pressed: document.querySelector('button').getAttribute('aria-pressed'), ctx: window.__ctx.map((c) => c.state) }));
    await p.screenshot({ path: __dirname + `/sounds-first-play-${w}.png` });
    console.log('sounds', w, JSON.stringify(s), JSON.stringify(after));
    const q = await ctx.newPage();
    await q.addInitScript(() => { const A = window.AudioContext; window.__ctx = []; window.AudioContext = class extends A { constructor(...a) { super(...a); window.__ctx.push(this); } }; });
    await q.goto('https://ghostyfied.github.io/Agent_explosion/explorations/gifts/agent-6/', { waitUntil: 'networkidle' });
    const g = await q.evaluate(() => { const bs = [...document.querySelectorAll('button')]; return { n: bs.length, list: bs.slice(0, 12).map((x) => `${x.innerText.replace(/\s+/g, ' ').trim()} ${Math.round(x.getBoundingClientRect().width)}x${Math.round(x.getBoundingClientRect().height)} y${Math.round(x.getBoundingClientRect().top + scrollY)}`), back: [...document.querySelectorAll('a')].map((a) => a.innerText.trim() + ' ' + a.getAttribute('href')).slice(0, 6), h2: [...document.querySelectorAll('h2')].map((h) => h.innerText + ' y' + Math.round(h.getBoundingClientRect().top + scrollY)) }; });
    const before = await q.evaluate(() => document.body.innerText);
    await q.locator('button').first().click(); await q.waitForTimeout(1500);
    const aft = await q.evaluate(() => document.body.innerText);
    const ctxs = await q.evaluate(() => window.__ctx.map((c) => c.state));
    const diff = before.split('\n').filter((l) => !aft.includes(l)).slice(0, 5);
    console.log('bottle', w, JSON.stringify(g), 'audio', JSON.stringify(ctxs), 'lines gone after first click:', JSON.stringify(diff));
    await q.screenshot({ path: __dirname + `/bottle-after-first-click-${w}.png`, fullPage: false });
    await ctx.close();
  }
  await b.close();
})();
