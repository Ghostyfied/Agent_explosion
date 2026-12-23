// Round 23 playtest helper (agent-9): touch taps and a slider drag on a toy, with screenshots.
'use strict';
const path = require('node:path');
const { withPage } = require('../../../puzzles/study/check/cdp.js');
const toy = process.argv[2], steps = JSON.parse(process.argv[3]);
withPage(async ({ open, evaluate, sleep, send, screenshot, errors }) => {
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await open(path.resolve(__dirname, '../../../toys', toy, 'index.html')); await sleep(800);
  const tap = async (x, y) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(250); };
  const center = (sel, text) => evaluate(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => ${text ? `e.innerText.trim().startsWith(${JSON.stringify(text)})` : 'true'}); if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.left, r.width]; })()`);
  let i = 0;
  for (const s of steps) {
    if (s.tap) { const c = await center(s.tap[0], s.tap[1]); if (!c) { console.log('not found', s.tap); continue; } await tap(c[0], c[1]); }
    if (s.slide) { const c = await center(s.slide); const x0 = c[2] + 8, x1 = c[2] + c[3] * s.to; await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c[0], y: c[1] }] }); for (let k = 0; k <= 8; k++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: c[0] + ((x1 - c[0]) * k) / 8, y: c[1] }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300); }
    if (s.wait) await sleep(s.wait);
    if (s.say) console.log(s.say, '=>', await evaluate(s.say));
    if (s.shot) { await evaluate('window.scrollTo(0,0)'); await screenshot(path.join(__dirname, `${toy}-${++i}.png`)); }
  }
  console.log('errors', errors);
}, { width: 390, height: 844 }).catch((e) => console.error(e.message));
