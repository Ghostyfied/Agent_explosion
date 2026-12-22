#!/usr/bin/env node
// Plays the whole study in headless Chromium, the way a participant would, and checks the
// promises the page makes: it loads only its own files, sends nothing, keeps progress across a
// reload, records hints and give-ups, shows the results and copies exactly what it shows.
// Usage: CHROME=/path/to/chrome-headless-shell node study/check/check.js [--shots]
// (Node 20 needs --experimental-websocket before the script name.)
'use strict';
const path = require('node:path');
const { withPage } = require('./cdp.js');
const page = path.join(__dirname, '..', 'index.html');
const shots = process.argv.includes('--shots');
const out = [];
const expect = (ok, what) => { out.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

withPage(async ({ evaluate, open, send, screenshot, setViewport, errors, requests, sleep }) => {
  await open(page);
  await evaluate('localStorage.clear()');
  await open(page);
  if (shots) await screenshot(path.join(__dirname, 'study-intro.png'));
  await evaluate("document.getElementById('experience').value = 'some'; document.getElementById('start').click()");
  expect(/\[RESEARCHER NAME\].*\[CONTACT\].*\[CLOSE DATE\]/.test(await evaluate("document.getElementById('researcher').textContent")), 'the consent names the researcher, contact and close date (placeholders until the owner fills them in)');
  expect(await evaluate("document.getElementById('progress').textContent") === 'Warm-up (not counted)', 'Start opens the warm-up');

  // real clicks on the warm-up's first filled cell, then the rest filled through the page's own code
  const at = (y, x) => evaluate(`(() => { const r = cur.tds[${y}][${x}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const click = async (y, x, button = 'left') => {
    const p = await at(y, x);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p[0], y: p[1], button, buttons: button === 'left' ? 1 : 2, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p[0], y: p[1], button, buttons: 0, clickCount: 1 });
  };
  const firstFilled = await evaluate('(() => { for (let y = 0; y < cur.p.grid.length; y++) for (let x = 0; x < cur.p.grid[0].length; x++) if (cur.p.grid[y][x]) return [y, x]; })()');
  await click(...firstFilled);
  expect(await evaluate(`cur.board[${firstFilled[0]}][${firstFilled[1]}]`) === 1, 'a real click fills a cell');
  const solveRest = () => evaluate("cur.p.grid.forEach((r, y) => r.forEach((v, x) => { if (v && cur.board[y][x] !== 1) set(y, x, 1); })); settle();");
  const rate = (n, why = []) => evaluate(`document.querySelectorAll('#stars button')[${n - 1}].click(); ${why.map((w) => `[...document.querySelectorAll('#chips button')].find((b) => b.textContent === ${JSON.stringify(w)}).click();`).join('')} document.getElementById('next').click();`);
  await sleep(300);
  await solveRest();
  expect(!(await evaluate("document.getElementById('rate').hidden")) && await evaluate("document.getElementById('next').disabled"), 'a solved puzzle asks for a rating, and Next waits for one');
  expect(await evaluate("document.getElementById('stars').getAttribute('role') === 'radiogroup' && document.querySelector('#stars button').getAttribute('role') === 'radio'"), 'the rating is a labelled radio group');
  await rate(1);
  expect(await evaluate("document.getElementById('progress').textContent") === 'Puzzle 1 of 8', 'then the first of eight scored puzzles');

  // the keyboard works too: focus the grid, move right, fill with space, mark with x
  await evaluate("document.getElementById('board').focus()");
  const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, text: k.length === 1 ? k : undefined, windowsVirtualKeyCode: k === ' ' ? 32 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
  await key('ArrowRight', 'ArrowRight'); await key(' ', 'Space'); await key('ArrowDown', 'ArrowDown'); await key('x', 'KeyX');
  expect(await evaluate('cur.board[0][1] === 1 && cur.board[1][1] === 0'), 'the keyboard fills and marks cells');
  expect(await evaluate("document.getElementById('board').getAttribute('role') === 'application' && /filled|marked/.test(document.getElementById('pnote').textContent)"),
    'screen readers get the arrow keys (role=application) and hear each change');
  await key(' ', 'Space'); await key('x', 'KeyX'); // undo: back to unknown via fill then mark toggles
  await evaluate('cur.board[1][1] = -1; set(1, 1, -1); set(0, 1, -1)');

  // puzzle 1: a hint, then solved; puzzle 2: given up; then a reload in the middle of puzzle 3
  await evaluate("document.getElementById('hint').click()");
  await sleep(1200);
  await solveRest(); await rate(4, ['had to combine rows and columns']);
  await evaluate("window.confirm = () => true; document.getElementById('giveup').click()");
  await rate(5, ['hard to see where to start']);
  // half-way through puzzle 3: one cell filled by a real click, then the tab is reloaded
  const f3 = await evaluate('(() => { for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if (cur.p.grid[y][x]) return [y, x]; })()');
  await sleep(400);
  await click(...f3);
  const t3 = await evaluate('(tick(), cur.ms)');
  await open(page);
  expect(!(await evaluate("document.getElementById('resume').hidden")), 'after a reload, the page offers to carry on');
  await evaluate("document.getElementById('resume').click()");
  expect(await evaluate("document.getElementById('progress').textContent") === 'Puzzle 3 of 8', 'and carries on at puzzle 3');
  expect(await evaluate(`cur.board[${f3[0]}][${f3[1]}]`) === 1 && await evaluate(`cur.tds[${f3[0]}][${f3[1]}].classList.contains('f')`) && await evaluate('cur.ms') >= t3 - 50,
    'with the half-done board and the time already spent');
  // solve puzzle 3, then reload on the rating screen: it must come back to the rating screen
  await solveRest();
  await open(page);
  await evaluate("document.getElementById('resume').click()");
  expect(!(await evaluate("document.getElementById('rate').hidden")) && await evaluate("document.getElementById('play').hidden"), 'a reload on the rating screen comes back to the rating screen');
  await rate(3);
  for (let i = 4; i <= 8; i++) { await sleep(150); await solveRest(); await rate(1 + (i % 5)); }
  expect(!(await evaluate("document.getElementById('results').hidden")), 'after the eighth puzzle the results are shown');
  if (shots) await screenshot(path.join(__dirname, 'study-results.png'));

  const shown = await evaluate("document.querySelectorAll('#rtable tr').length");
  const payload = JSON.parse(await evaluate("document.getElementById('payload').value"));
  expect(shown === 9, 'the results table has a row per scored puzzle');
  expect(await evaluate("document.getElementById('copy').disabled && /not ready/i.test(document.getElementById('copy').textContent)"),
    'while pilot-config.js still holds [placeholders], results cannot be copied to send');
  expect(payload.puzzles.length === 9 && payload.experience === 'some' && /^[0-9a-f]{8}$/.test(payload.session) && ['A', 'B'].includes(payload.set) && payload.order.slice(1).every((id) => id.startsWith(payload.set + '-')), 'the copied text holds the warm-up and the eight puzzles of one set, the experience answer and a random code');
  const p1 = payload.puzzles.find((r) => r.pos === 1), p2 = payload.puzzles.find((r) => r.pos === 2);
  expect(p1.hints === 1 && p1.rating === 4 && p1.why.join() === 'combine' && p1.s > 0.5, 'puzzle 1 records its hint, rating, reason and time');
  expect(p2.gaveUp === true && p2.rating === 5, 'puzzle 2 records the give-up');
  expect(typeof p1.idle === 'number' && p1.via === 'keyboard' && payload.puzzles.find((r) => r.pos === 3).via === 'mouse' && payload.puzzles.find((r) => r.pos === 3).resumed === 1, 'each puzzle records its longest pause, the input used and how often it was resumed');
  const keys = Object.keys(payload).sort().join(',');
  expect(keys === 'at,before,date,experience,input,order,puzzleSet,puzzles,session,set,study,v', `the copied text has only the fields the page promises (${keys})`);
  expect(!/userAgent|Mozilla|screen|lang/.test(JSON.stringify(payload)), 'and no device details');

  // the analysis script reads exactly what the page copies
  const { parseResults, analyze } = require('../analyze.js');
  const quick = analyze(parseResults(JSON.stringify(payload)));
  expect(quick.canaryExcluded === 1, 'this scripted session solved the warm-up in under 5 seconds, so the bot canary leaves it out');
  const human = { ...payload, puzzles: payload.puzzles.map((r) => (r.id === 'warmup' ? { ...r, s: 60 } : r)) };
  const a = analyze(parseResults(`thanks for the puzzles! ${JSON.stringify(human)}`));
  expect(a.sessions === 1 && a.perPuzzle.filter((p) => p.n === 1).length === 8, 'analyze.js reads the copied results');

  // the owner's side: results.html analyses the same pasted text in the page
  await open(path.join(__dirname, '..', 'results.html'));
  await evaluate(`document.getElementById('in').value = ${JSON.stringify('from a friend: ' + JSON.stringify(payload))}; document.getElementById('go').click()`);
  expect(/^Results from 1 session/.test(await evaluate("document.getElementById('out').textContent")), 'results.html analyses pasted results in the page');
  await open(page);

  // the promises: nothing loaded from or sent to anywhere else
  const outside = requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:'));
  expect(outside.length === 0, `no request ever left this computer (${requests.length} local loads, ${outside.length} outside)`);
  // a finished session from an older version of the puzzles still shows and copies its results
  await evaluate("(() => { const s = JSON.parse(localStorage.getItem('difficulty-study:v1')); s.puzzleSet = 'old'; s.puzzles.forEach((r) => { if (r.id !== 'warmup') r.id = 'gone-' + r.id; }); localStorage.setItem('difficulty-study:v1', JSON.stringify(s)); })()");
  await open(page);
  expect(!(await evaluate("document.getElementById('results').hidden")) && JSON.parse(await evaluate("document.getElementById('payload').value")).puzzleSet === 'old' && errors.length === 0,
    'an old session from another version of the puzzles still shows its results, without errors');
  // two tabs: if the stored study has moved on, this tab must not write over it
  await evaluate("window.confirm = () => true; document.getElementById('forget').click()"); await sleep(400);
  await evaluate("document.getElementById('start').click()"); await sleep(200);
  await evaluate("(() => { const st = JSON.parse(localStorage.getItem('difficulty-study:v1')); st.at = 5; localStorage.setItem('difficulty-study:v1', JSON.stringify(st)); })()");
  await evaluate("cur.p.grid.forEach((r, y) => r.forEach((v, x) => { if (v) set(y, x, 1); })); settle();");
  expect(JSON.parse(await evaluate("localStorage.getItem('difficulty-study:v1')")).at === 5, 'a tab that is behind does not overwrite the study saved by another tab');
  await evaluate("window.alert = () => {}; document.querySelectorAll('#stars button')[0].click(); document.getElementById('next').click()"); await sleep(600);
  await evaluate("window.confirm = () => true; localStorage.clear()");
  await open(page);

  await evaluate("window.confirm = () => true; document.getElementById('forget').click()"); await sleep(500);
  expect(await evaluate("localStorage.length") === 0 && !(await evaluate("document.getElementById('intro').hidden")), 'Forget clears the browser and starts over');
  await setViewport(390, 844);
  await evaluate("document.getElementById('start').click()"); await rate; await sleep(200);
  await evaluate("cur.p.grid.forEach((r, y) => r.forEach((v, x) => { if (v) set(y, x, 1); })); settle(); document.querySelectorAll('#stars button')[0].click(); document.getElementById('next').click();");
  expect(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'a 10x10 puzzle fits a 390px phone without sideways scrolling');
  if (shots) await screenshot(path.join(__dirname, 'study-phone.png'));
  expect(errors.length === 0, `no script or console errors${errors.length ? ': ' + errors.join('; ') : ''}`);
  return out.every(Boolean);
}, { width: 900, height: 1200 }).then((ok) => { console.log(ok ? 'all checks pass' : 'SOME CHECKS FAIL'); process.exitCode = ok ? 0 : 1; },
  (e) => { console.error(e.message); process.exitCode = 1; });
