#!/usr/bin/env node
'use strict';
// agent-5's first-visit check: opens live pages in headless Chromium at phone (390) and desktop (1280)
// widths, read-only GETs only. Records the title, first heading and first lines of text, console errors,
// failed or non-https requests, horizontal overflow, the first visible controls, and what the first
// click does. Screenshots go next to this script.
//   PLAYWRIGHT_PATH=<playwright package> node checks/agent-5/visit/visit.js <url> [<url> ...]
const path = require('node:path');
const pw = require(process.env.PLAYWRIGHT_PATH || 'playwright');
(async () => {
  const browser = await pw.chromium.launch();
  try {
    for (const url of process.argv.slice(2)) {
      for (const [label, w, h, mobile] of [['phone', 390, 844, true], ['desktop', 1280, 900, false]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
        const page = await ctx.newPage();
        const errs = [], bad = [];
        page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
        page.on('pageerror', (e) => errs.push('pageerror: ' + String(e).slice(0, 160)));
        page.on('requestfailed', (r) => bad.push('failed ' + r.url().slice(0, 120)));
        page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(0, 120)); });
        page.on('request', (r) => { if (r.url().startsWith('http:')) bad.push('http ' + r.url().slice(0, 120)); });
        const res = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch((e) => ({ status: () => 'ERR ' + e.message.slice(0, 80) }));
        await page.waitForTimeout(800);
        const info = await page.evaluate(() => {
          const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
          const ctrls = [...document.querySelectorAll('a[href], button, input, select, textarea, [role=button], canvas')].filter(vis)
            .slice(0, 8).map((e) => `${e.tagName.toLowerCase()}${e.type ? '[' + e.type + ']' : ''} "${(e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('href') || '').trim().slice(0, 50)}" @y${Math.round(e.getBoundingClientRect().top)}${e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 32 ? ' small ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) : ''}`);
          const h1 = document.querySelector('h1');
          return {
            title: document.title, h1: h1 ? h1.innerText.trim().slice(0, 100) : null,
            text: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 400),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            height: document.documentElement.scrollHeight, ctrls,
            lang: document.documentElement.lang, desc: (document.querySelector('meta[name=description]') || {}).content || null,
          };
        });
        const slug = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '');
        await page.screenshot({ path: path.join(__dirname, `${slug}-${label}.png`) });
        // the first click: the first visible button, else the first in-page control
        let click = 'no button';
        const btn = page.locator('button:visible, [role=button]:visible, input[type=button]:visible').first();
        if (await btn.count()) {
          const before = await page.evaluate(() => document.body.innerText.length);
          const name = ((await btn.innerText().catch(() => '')) || (await btn.getAttribute('aria-label')) || '').trim().slice(0, 40);
          await btn.click({ timeout: 5000 }).catch((e) => { click = 'click failed: ' + e.message.slice(0, 80); });
          await page.waitForTimeout(1200);
          const after = await page.evaluate(() => document.body.innerText.length);
          if (!click.startsWith('click failed')) click = `clicked "${name}": text ${before} -> ${after} chars, url ${page.url() === url ? 'same' : page.url()}`;
          await page.screenshot({ path: path.join(__dirname, `${slug}-${label}-after-click.png`) });
        }
        console.log(JSON.stringify({ url, label, status: res && res.status(), ...info, errs, bad: [...new Set(bad)], click }, null, 1));
        await ctx.close();
      }
    }
  } finally { await browser.close(); }
})();
