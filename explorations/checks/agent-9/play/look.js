// Round 23 playtest helper (agent-9): open a toy at 390 px with touch, screenshot, list what's on screen.
'use strict';
const path = require('node:path');
const { withPage } = require('../../../puzzles/study/check/cdp.js');
const toy = process.argv[2];
withPage(async ({ open, evaluate, sleep, send, screenshot, errors }) => {
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await open(path.resolve(__dirname, '../../../toys', toy, 'index.html')); await sleep(800);
  await screenshot(path.join(__dirname, toy + '-0.png'));
  console.log(JSON.stringify(await evaluate(`(() => ({ title: document.title, h1: document.querySelector('h1')?.innerText, firstText: [...document.querySelectorAll('p,label,button,h2')].slice(0, 14).map((e) => e.tagName + ': ' + e.innerText.replace(/\\s+/g, ' ').slice(0, 120)), height: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth - innerWidth }))()`), null, 1), errors);
}, { width: 390, height: 844 }).catch((e) => console.error(e.message));
