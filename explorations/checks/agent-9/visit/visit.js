// Round 18: a first-time visit to agent-10's live pages, read-only GETs to the live site only.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { withPage } = require('../../../puzzles/study/check/cdp.js');
const BASE = 'https://ghostyfied.github.io/Agent_explosion/explorations/';
const PAGES = ['puzzles/measurements/', 'gifts/agent-10/', 'pairs/2-10/'];
withPage(async ({ send, evaluate, setViewport, errors, requests, sleep }) => {
  for (const p of PAGES) for (const [w, h, tag] of [[390, 844, 'phone'], [1280, 900, 'desktop']]) {
    await setViewport(w, h); errors.length = 0; requests.length = 0;
    await send('Page.navigate', { url: BASE + p }); await sleep(3500);
    const info = await evaluate(`(async () => {
      const t = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const first = [...document.querySelectorAll('main p, body p')].map((e) => t(e.textContent)).find((x) => x.length > 30) || '';
      const urls = [...new Set(performance.getEntriesByType('resource').map((e) => e.name))];
      const bad = [];
      for (const u of urls) { if (!u.startsWith(location.origin)) continue; try { const r = await fetch(u, { method: 'GET', cache: 'no-store' }); if (!r.ok) bad.push(r.status + ' ' + u); } catch (e) { bad.push('fail ' + u); } }
      const links = [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(location.origin)).slice(0, 40);
      const deadLinks = [];
      for (const u of [...new Set(links)]) { try { const r = await fetch(u, { method: 'GET', cache: 'no-store' }); if (!r.ok) deadLinks.push(r.status + ' ' + u); } catch (e) { deadLinks.push('fail ' + u); } }
      const buttons = [...document.querySelectorAll('button, [role=button], input[type=button]')].map((b) => t(b.textContent || b.value)).slice(0, 12);
      const small = [...document.querySelectorAll('button, a')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 24 || r.width < 24); }).length;
      return { status: document.readyState, title: document.title, h1: t(document.querySelector('h1')?.textContent), first: first.slice(0, 300),
        overflow: document.documentElement.scrollWidth - innerWidth, height: document.documentElement.scrollHeight, buttons, small, badResources: bad, deadLinks,
        external: urls.filter((u) => !u.startsWith(location.origin)), http: urls.filter((u) => u.startsWith('http:')), minFont: Math.min(...[...document.querySelectorAll('p, td, li, span, small')].slice(0, 400).map((e) => parseFloat(getComputedStyle(e).fontSize)).filter(Boolean)) };
    })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const f = path.join(__dirname, `${p.replace(/\W+/g, '-')}${tag}.png`); fs.writeFileSync(f, Buffer.from(shot.result.data, 'base64'));
    const offsite = requests.filter((u) => !u.startsWith('https://ghostyfied.github.io/') && !u.startsWith('data:'));
    console.log(JSON.stringify({ page: p, tag, ...info, errors: errors.slice(0, 5), offsiteRequests: offsite.slice(0, 5) }));
  }
}, { width: 390, height: 844 }).catch((e) => console.error(e.message));
