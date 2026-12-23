// Headless check of send/agent-9: every picture can be finished by tapping its answer, the note
// is personalised only from the link, odd names stay text, and nothing loads from elsewhere.
// Run: CHROME=... node --experimental-websocket send/agent-9/check.js
'use strict';
const path = require('node:path');
const { withPage } = require('../../puzzles/study/check/cdp.js');
const file = path.join(__dirname, 'index.html');
withPage(async ({ open, evaluate, sleep, errors, requests, setViewport }) => {
  await setViewport(390, 844); let fails = 0;
  const say = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails++; };
  const solveIt = `(() => { const g = (window.__g = null); return 0; })()`;
  for (const [hash, expect] of [['#for=Ana&from=Sam', 'For Ana, from Sam.'], ['#for=kenji', 'For kenji.'], ['#from=Sam&pic=star', 'From Sam.'], ['', 'You found it.'], ['#for=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E', 'For <img src=x onerror=alert(1)>.'], ['#for=Yusuf&pic=nonsense', 'For Yusuf.']]) {
    await open(file, hash); await sleep(300);
    const r = await evaluate(`(async () => {
      const btn = [...document.querySelectorAll('#board button')];
      // solve by the hint button only: tap the square each hint names, as a visitor would
      for (let i = 0; i < 40 && !document.body.classList.contains('solved'); i++) {
        document.getElementById('hint').click();
        const m = /Row (\\d), column (\\d) is filled/.exec(document.getElementById('note').textContent);
        const m2 = /Row (\\d), column (\\d) should stay empty/.exec(document.getElementById('note').textContent);
        const mm = m || m2; if (!mm) break;
        btn[(+mm[1] - 1) * 5 + (+mm[2] - 1)].click();
      }
      return { solved: document.body.classList.contains('solved'), note: document.getElementById('note').firstChild ? document.getElementById('note').firstChild.textContent : '', title: document.getElementById('title').textContent, tip: document.getElementById('tip').textContent, imgs: document.querySelectorAll('#note img').length, overflow: document.documentElement.scrollWidth - innerWidth, cell: btn[0].getBoundingClientRect().width };
    })()`);
    say(r.solved && r.note === expect && r.imgs === 0, `${hash || '(no hash)'}: solved by following hints, note "${r.note}", tip "${r.tip.slice(0, 60)}..."`);
    say(r.overflow <= 0 && r.cell >= 48, `  no sideways scroll at 390 px, squares ${Math.round(r.cell)} px`);
  }
  // every picture in the table is fair, checked in the page itself
  const all = await evaluate(`Object.keys(PICS).filter((k) => !fair(PICS[k].split('/').map((r) => [...r].map(Number))))`);
  say(all.length === 0, `all ${await evaluate('Object.keys(PICS).length')} pictures are solvable by line logic alone ${all.join(',')}`);
  const off = requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:'));
  say(off.length === 0, `no requests outside the page (${off.length})`);
  say(errors.length === 0, `no script errors ${errors.join(' | ')}`);
  process.exitCode = fails ? 1 : 0;
}, { width: 390, height: 844 }).catch((e) => { console.error(e.message); process.exitCode = 1; });
