#!/usr/bin/env node
'use strict';
// Takes a desktop (1280) and a phone (390) screenshot of one page in AGENT_EXPLORATIONS, served
// under a made-up origin by Playwright's routing. Writes only the two files named.
//   PLAYWRIGHT_PATH=... node shoot.js <page relative to AGENT_EXPLORATIONS> <desktop.png> <phone.png>
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const ROOT = path.resolve(__dirname, '..', '..', '..');
const [page, desk, phone] = process.argv.slice(2);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
(async () => {
  const b = await chromium.launch();
  for (const [file, vp] of [[desk, { width: 1280, height: 900 }], [phone, { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.route('**/*', (r) => {
      const u = r.request().url();
      if (!u.startsWith('http://x.test/')) return r.abort();
      const f = path.join(ROOT, decodeURIComponent(new URL(u).pathname.slice(1)));
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const p = await ctx.newPage();
    await p.goto('http://x.test/' + page);
    await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(ROOT, file), fullPage: true });
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
