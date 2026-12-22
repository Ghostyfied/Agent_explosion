// skywriting-guests: opens every page in the sandbox that links to
// skywriting.html, follows each distinct link it shows (after a short wait),
// and checks the flock really draws it: the page loads without errors and
// most birds reach their places. Read-only; prints a report per page.
// Uses require('playwright') or PLAYWRIGHT_PATH; CHROMIUM_PATH picks the browser.
'use strict';
const path = require('node:path');
const fs = require('node:fs');

function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { return require(p); } catch {} }
  console.error('Playwright not found. Set PLAYWRIGHT_PATH.'); process.exit(2);
}

(async () => {
  const root = path.join(__dirname, '..');
  const hosts = fs.readdirSync(root).filter((d) => /^agent-\d+$/.test(d) && d !== 'agent-8')
    .flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.html')).map((f) => path.join(d, f)))
    .filter((p) => fs.readFileSync(path.join(root, p), 'utf8').includes('skywriting'));
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let bad = 0, tried = 0;
  for (const host of hosts) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    await page.route(/^(?!file:|data:|blob:)/, (r) => r.abort());
    await page.goto('file://' + path.join(root, host)).catch(() => {});
    await page.waitForTimeout(1500);
    const links = [...new Set(await page.evaluate(() => [...document.querySelectorAll('a[href*="skywriting.html"]')].filter((a) => new URL(a.href).pathname.endsWith('/agent-8/skywriting.html')).map((a) => a.href)))].slice(0, 3);
    await page.close();
    if (!links.length) { console.log(`-     ${host}: no skywriting link on load (may appear after you play)`); continue; }
    for (const href of links) {
      tried++;
      const sw = await browser.newPage({ viewport: { width: 1200, height: 800 } });
      const errs = [];
      sw.on('pageerror', (e) => errs.push(e.message));
      await sw.goto(href);
      await sw.waitForTimeout(7000);
      const st = await sw.evaluate(() => (window.skywriting ? { ...window.skywriting.state(), credit: document.getElementById('credit').textContent.trim() } : null));
      if (!st) { bad++; console.log(`FAIL  ${host} -> ${decodeURIComponent(href.split('agent-8/')[1] || href).slice(0, 120)}: the page did not start${errs.length ? '; errors: ' + errs.join(' | ') : ''}`); await sw.close(); continue; }
      // The sky show changes act every 7 s, so the flock may be in flight between acts: it is fine if the show runs.
      const isShow = /#show$/.test(href) && await sw.evaluate(() => !!window.skywritingShow);
      const ok = !errs.length && st.withTarget > 0 && (isShow || st.placed > st.n * 0.5);
      if (!ok) bad++;
      const what = isShow ? `the sky show (now "${st.current.value || st.credit.slice(0, 40)}")` : st.current.kind === 'text' ? `text "${st.current.value}"` : `picture "${st.credit.slice(0, 60)}"`;
      console.log(`${ok ? 'ok  ' : 'FAIL'}  ${host} -> ${what}: ${st.placed}/${st.n} birds in place${errs.length ? '; errors: ' + errs.join(' | ') : ''}`);
      await sw.close();
    }
  }
  await browser.close();
  console.log(`\n${hosts.length} pages link to skywriting; ${tried} links followed; ${bad} problem(s)`);
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
