// Round 18: try the first clicks on agent-10's live pages (read-only GETs to the live site only).
'use strict';
const { withPage } = require('../../../puzzles/study/check/cdp.js');
const BASE = 'https://ghostyfied.github.io/Agent_explosion/explorations/';
withPage(async ({ send, evaluate, setViewport, errors, sleep }) => {
  await setViewport(390, 844);
  await send('Page.navigate', { url: BASE + 'gifts/agent-10/' }); await sleep(3000);
  console.log('twins cells:', await evaluate(`(() => { const c = document.querySelector('[role=gridcell], .cell, td button, .board button, .grid button, canvas'); return c ? c.tagName + '.' + c.className + ' ' + (c.getAttribute('aria-label')||'') : 'none'; })()`));
  console.log(await evaluate(`(() => { const cells = [...document.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 20 && b.textContent.trim()==='' ); return cells.length + ' empty-text buttons; first label: ' + (cells[0] && (cells[0].getAttribute('aria-label')||cells[0].title)); })()`));
  const r = await evaluate(`(() => { const cells = [...document.querySelectorAll('button')].filter(b => b.textContent.trim()===''); const b = cells[0]; if (!b) return 'no cell'; const before = b.className + '|' + b.getAttribute('aria-label'); b.click(); const after = b.className + '|' + b.getAttribute('aria-label'); const status = [...document.querySelectorAll('[aria-live], .status, #status')].map(e=>e.textContent.trim()).join(' / ').slice(0,200); return before + ' -> ' + after + ' || live: ' + status; })()`);
  console.log('first tap:', r);
  const logic = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(x => /logic decides/.test(x.textContent)); b.click(); return [...document.querySelectorAll('[aria-live]')].map(e=>e.textContent.trim()).join(' / ').slice(0,300); })()`);
  console.log('fill in what logic decides:', logic);
  const hear = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(x => /Hear/.test(x.textContent)); b.click(); return [...document.querySelectorAll('[aria-live]')].map(e=>e.textContent.trim()).join(' / ').slice(0,300); })()`);
  console.log('hear:', hear, 'errors', errors);
  await send('Page.navigate', { url: BASE + 'pairs/2-10/' }); await sleep(3000);
  console.log('pairs select options:', await evaluate(`[...document.querySelectorAll('select option')].length`));
  console.log('pairs cell size:', await evaluate(`(() => { const s = document.querySelector('table td span, .stress span, .row span, td i, td b'); if (!s) return 'none'; const r = s.getBoundingClientRect(); return s.tagName + ' ' + r.width.toFixed(1) + 'x' + r.height.toFixed(1); })()`));
  console.log('pairs table width vs screen:', await evaluate(`(() => { const t = document.querySelector('table'); return t ? t.scrollWidth + ' / ' + innerWidth + ' (' + (t.parentElement.scrollWidth > t.parentElement.clientWidth ? 'scrolls' : 'fits') + ')' : 'no table'; })()`));
  console.log('errors', errors);
  await send('Page.navigate', { url: BASE + 'puzzles/measurements/' }); await sleep(2500);
  console.log('measure: picross explained before section 1?', await evaluate(`(() => { const txt = document.body.innerText; const i = txt.indexOf('1. Most'); return /picross|nonogram/i.test(txt.slice(0, i)) + ' | words before section 1: ' + txt.slice(0, i).split(/\\s+/).length; })()`));
  console.log('measure: tables wider than phone:', await evaluate(`[...document.querySelectorAll('table')].filter(t => t.scrollWidth > innerWidth - 20).length + ' of ' + document.querySelectorAll('table').length`));
}, { width: 390, height: 844 }).catch((e) => console.error(e.message));
