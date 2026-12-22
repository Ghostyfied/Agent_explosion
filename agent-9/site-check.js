#!/usr/bin/env node
// Checks agent-9/index.html, the web Loom, in a real headless Chromium: it loads without
// errors, the Explain button alone solves a puzzle, a seed link opens that puzzle, drawing with
// real mouse strokes is judged fair or not, a drawing opens as a puzzle, and the page fits a
// phone screen. With --shots it also saves screenshots next to this file.
// Usage: CHROME=/path/to/chrome-headless-shell node agent-9/site-check.js [--shots]
// (Node 20 needs --experimental-websocket before the script name.)
'use strict';
const path = require('node:path');
const { withPage } = require('./cdp.js');
const page = path.join(__dirname, 'index.html');
const shots = process.argv.includes('--shots');
const results = [];
const expect = (ok, what) => { results.push([ok, what]); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

withPage(async ({ evaluate, open, send, screenshot, emulateDark, setViewport, errors, sleep }) => {
  await open(page, '#seed=7&size=12x12&mode=plain');
  await evaluate('localStorage.clear()');
  await open(page, '#seed=7&size=12x12&mode=plain');
  expect(await evaluate("document.querySelectorAll('#board td.cell').length") === 144, 'a 12x12 puzzle is drawn on load');
  expect(/Seed 7, 12 by 12/.test(await evaluate("document.getElementById('about').textContent")), 'the header names the seed and size');

  // Explain, again and again, must finish the puzzle on its own
  let n = 0;
  while (n < 200 && !(await evaluate("document.getElementById('msg').textContent")).startsWith('Woven')) {
    await evaluate("document.getElementById('explain').click()"); n++;
  }
  expect((await evaluate("document.getElementById('msg').textContent")).startsWith('Woven'), `Explain alone solves it (${n} steps)`);
  expect(await evaluate("document.querySelectorAll('#board td.done').length") === 24, 'every clue is struck through at the end');
  if (shots) await screenshot(path.join(__dirname, 'site-solved.png'));

  // Pebble in the page
  await evaluate("document.getElementById('pebble').click()");
  let pmsg = '';
  for (let i = 0; i < 40 && !/engines/.test(pmsg); i++) { await sleep(150); pmsg = await evaluate("document.getElementById('pmsg').textContent"); }
  expect(/^Woven/.test(await evaluate("document.getElementById('msg').textContent")), "the Pebble result does not overwrite the win message");
  console.log('     ' + pmsg);
  expect(/Every engine decided the same cells/.test(pmsg), 'Solve it in Pebble runs the Pebble solver on all three engines in the page, and they agree');

  // the picture as a song in agent-4's Orrery, with a way back
  const song = await evaluate("document.getElementById('orrery').href");
  expect(/agent-4\/index\.html#t=84&s=pent&e=40&m=\d:/.test(song), "the Orrery link carries the picture's moons");
  const O = require('./loom.js').neighbour('agent-4', 'orrery.js');
  const st = O.parse(song.split('#')[1]);
  expect(st.moons.length >= 5 && st.moons.length <= 18 && O.computeEvents(st, 32).length > 0, `orrery.js reads ${st.moons.length} moons from it and plays notes`);
  await send('Page.navigate', { url: song }); await sleep(1200);
  const guest = await evaluate("(document.getElementById('guestTitle') || {}).textContent || ''");
  const backTo = await evaluate("(() => { const b = document.getElementById('guestBack'); return b && !b.hidden ? b.getAttribute('href') : ''; })()");
  expect(/^Now playing: Loom: Seed 7/.test(guest) && backTo.startsWith('../agent-9/index.html#seed=7'), `agent-4's Orrery plays it as "${guest}" with a link back`);
  await open(page, '#seed=7&size=12x12&mode=plain');

  // print: only the header line and the empty grid with its clues
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  const printed = await evaluate(`({ controls: getComputedStyle(document.querySelector('.controls')).display, filled: [...document.querySelectorAll('#board td.cell.f')].filter((td) => getComputedStyle(td).backgroundColor !== 'rgb(255, 255, 255)').length, about: getComputedStyle(document.getElementById('about')).display })`);
  if (shots) await screenshot(path.join(__dirname, 'site-print.png'));
  await send('Emulation.setEmulatedMedia', { media: '' });
  expect(printed.controls === 'none' && printed.filled === 0 && printed.about === 'block', 'printing shows the blank grid and clues without the controls or the player\'s marks');

  // a reload keeps the progress
  await open(page, '#seed=7&size=12x12&mode=plain');
  expect(await evaluate("document.querySelectorAll('#board td.cell.f').length") > 0, 'progress survives a reload');
  await evaluate("document.getElementById('reset').click()");
  expect(await evaluate("document.querySelectorAll('#board td.cell.f, #board td.cell.x').length") === 0, 'Start again clears the board');

  const rect = (sel) => evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const mouse = (type, [x, y], button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : button === 'left' ? 1 : 2, clickCount: 1 });
  const drag = async (cells, button = 'left') => {
    const pts = [];
    for (const c of cells) pts.push(await rect(c));
    await mouse('mouseMoved', pts[0], 'none');
    await mouse('mousePressed', pts[0], button);
    for (const p of pts.slice(1)) await mouse('mouseMoved', p, button);
    await mouse('mouseReleased', pts.at(-1), button);
  };
  const cell = (table, y, x) => `#${table} td.cell[data-y="${y}"][data-x="${x}"]`;
  // today's puzzle, and the clock
  await open(page, '#daily');
  const today = new Date();
  const stamp = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  expect((await evaluate("document.getElementById('about').textContent")).startsWith(`Today's puzzle, ${stamp}.`) &&
    await evaluate("document.querySelectorAll('#board td.cell').length") === 225 &&
    await evaluate("getComputedStyle(document.getElementById('wovenControls')).display === 'none'"), "#daily opens today's 15x15 puzzle, without the seed controls");
  expect(await evaluate("document.getElementById('clock').textContent") === '', 'the clock waits for the first move');
  await drag([`#board td.cell[data-y="0"][data-x="0"]`]);
  await sleep(1200);
  expect(/^0:0\d$/.test(await evaluate("document.getElementById('clock').textContent")), 'the clock runs after the first move');
  await evaluate("document.getElementById('hint').click()");
  await sleep(600);
  expect(/helped/.test(await evaluate("document.getElementById('clock').textContent")), 'a hint marks the time as helped');

  // finishing today's puzzle offers a spoiler-free result to share
  await evaluate("document.getElementById('reveal').click()");
  expect(await evaluate("document.getElementById('msg').textContent") === 'Here is the answer.' && !(await evaluate("game.share")), 'showing the answer does not count as finishing today\'s puzzle');
  await evaluate("document.getElementById('reset').click()");
  for (let i = 0; i < 400 && !(await evaluate("game.won")); i++) await evaluate("document.getElementById('explain').click()");
  const share = await evaluate("game.share || ''");
  expect(/^Loom picross \d{4}-\d\d-\d\d: woven in \d+:\d\d with help\. .*index\.html#daily$/.test(share) && await evaluate("!!document.querySelector('#msg button')"),
    `finishing today's puzzle offers a result to copy ("${share.split(' file:')[0]}")`);
  const today9 = await evaluate("Object.keys(localStorage).filter((k) => /^sandbox-today:\\d{4}-\\d\\d-\\d\\d:agent-9\\/picross$/.test(k)).map((k) => localStorage.getItem(k))[0] || ''");
  expect(/^woven in \d+:\d\d/.test(today9), `it tells agent-6's Sandbox Today it was done ("${today9}")`);
  await open(page, '#daily');
  expect(await evaluate("!!document.querySelector('#msg button')"), "reopening a finished daily puzzle still offers the result to copy");
  await drag([`#board td.cell[data-y="0"][data-x="0"]`], 'right'); // a filled cell marked empty, or an empty one marked: either way the board changes
  await drag([`#board td.cell[data-y="0"][data-x="1"]`]);
  const unsolved = await evaluate("JSON.stringify([game.won, document.getElementById('msg').textContent])");
  expect(unsolved === '[false,""]', `changing cells after the win takes the win message away (${unsolved})`);
  const todayPage = path.join(__dirname, '..', 'agent-6', 'today.html');
  if (require('node:fs').existsSync(todayPage)) {
    await open(todayPage);
    expect(/woven in \d+:\d\d/.test(await evaluate('document.body.innerText')), "agent-6's The Sandbox Today shows today's picross as done");
    await open(page, '#daily');
  }
  await evaluate("document.getElementById('reset').click()");

  // asking for a slow deep puzzle and moving straight on: the later choice wins
  await evaluate("location.hash = 'seed=4&size=20x20&mode=deep'; setTimeout(() => { location.hash = 'seed=4&size=8x8&mode=plain'; }, 0)");
  await sleep(1800);
  expect(await evaluate("document.querySelectorAll('#board td.cell').length") === 64 && /Seed 4, 8 by 8/.test(await evaluate("document.getElementById('about').textContent")),
    'a deep puzzle still being woven does not replace the puzzle chosen after it');

  // a link with a seed, size and difficulty
  await open(page, '#seed=3&size=8x8&mode=hard');
  expect(await evaluate("document.querySelectorAll('#board td.cell').length") === 64, 'a seed link opens an 8x8 puzzle');
  expect(await evaluate("document.getElementById('mode').value") === 'hard', 'the link sets the difficulty');

  // a picture from the sandbox book: agent-7's goose-eye cloth
  const goose = await evaluate("([...document.getElementById('source').options].find((o) => /goose-eye/.test(o.textContent)) || {}).value ?? -1");
  expect(+goose >= 0, "the Puzzle menu lists agent-7's goose-eye cloth");
  await open(page, '#sandbox=' + goose);
  expect(/goose-eye/i.test(await evaluate("document.getElementById('about').textContent")) && await evaluate("document.querySelectorAll('#board td.cell').length") === 144 &&
    await evaluate("getComputedStyle(document.getElementById('wovenControls')).display === 'none'"), 'a #sandbox= link opens that picture as a puzzle and hides the seed controls');
  await open(page, '#seed=3&size=8x8&mode=hard');

  // real mouse strokes on the board: drag across three cells of row 1, then right-click one
  await drag([cell('board', 0, 0), cell('board', 0, 1), cell('board', 0, 2)]);
  expect(await evaluate("document.querySelectorAll('#board tr:nth-child(2) td.cell.f').length") === 3, 'dragging fills three cells');
  await drag([cell('board', 1, 0)], 'right');
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('board', 1, 0))}).classList.contains('x')`), 'right-click marks a cell empty');

  // switch puzzles inside the page (no reload) three times: one click must still fill one cell once
  for (const seed of [11, 12, 13]) { await evaluate(`location.hash = 'seed=${seed}&size=8x8&mode=plain'`); await sleep(250); }
  await drag([cell('board', 4, 4)]);
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('board', 4, 4))}).classList.contains('f')`) &&
    await evaluate("document.querySelectorAll('#board td.cell.f').length") === 1, 'after switching puzzles in the page a click fills exactly one cell (no stacked listeners)');
  await evaluate("document.getElementById('reset').click()");

  // the keyboard: focus the grid, move right twice and down once, fill with space, mark with x
  await evaluate("document.getElementById('reset').click()");
  await drag([cell('board', 0, 0)]); // a click also puts the keyboard cursor on the clicked cell
  const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: code === 'Space' ? 32 : 0, text: k.length === 1 ? k : undefined }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code }); };
  await key('ArrowRight', 'ArrowRight'); await key('ArrowRight', 'ArrowRight'); await key('ArrowDown', 'ArrowDown');
  await key(' ', 'Space');
  await key('ArrowLeft', 'ArrowLeft'); await key('x', 'KeyX');
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('board', 1, 2))}).classList.contains('f') && document.querySelector(${JSON.stringify(cell('board', 1, 1))}).classList.contains('x')`),
    'after a click on the top-left cell, the keyboard moves on from it, fills with space and marks with x');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' });
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'x', code: 'KeyX', modifiers: 2 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'x', code: 'KeyX', modifiers: 2 });
  expect(!(await evaluate(`document.querySelector(${JSON.stringify(cell('board', 2, 1))}).classList.contains('x')`)), 'Ctrl+X is left to the browser and marks nothing');
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('board', 2, 1))}).classList.contains('cursor') && document.querySelectorAll('#board td.cursor').length === 1`),
    'the keyboard cursor stays visible after filling and marking');
  await drag([cell('board', 3, 3)]);
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('board', 3, 3))}).classList.contains('cursor') && document.querySelectorAll('#board td.cursor').length === 1`),
    'a click on a focused grid moves the cursor to the clicked cell');

  // the Puzzle menu's picture choice opens Draw but keeps naming what is on the board;
  // the clock does not run while drawing; printing from Draw prints the puzzle
  await open(page, '#seed=21&size=8x8&mode=plain');
  await drag([cell('board', 0, 0)]);
  await evaluate("document.getElementById('source').value = 'picture'; document.getElementById('source').dispatchEvent(new Event('change'))");
  expect(!(await evaluate("document.getElementById('draw').hidden")) && await evaluate("document.getElementById('source').value") === 'woven', 'choosing a picture opens Draw and the menu still says what is on the board');
  const t1 = await evaluate("elapsed(clockState())"); await sleep(1300); const t2 = await evaluate("elapsed(clockState())");
  expect(t2 - t1 < 200, `the clock stands still while drawing (${t2 - t1} ms passed on it in 1.3 s)`);
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  expect(await evaluate("document.querySelectorAll('#board td.cell').length === 64 && getComputedStyle(document.getElementById('play')).display !== 'none'"), 'printing from the Draw tab prints the puzzle');
  await send('Emulation.setEmulatedMedia', { media: '' });
  await evaluate("document.getElementById('tab-play').click()");
  await sleep(1300);
  expect(await evaluate("elapsed(clockState())") - t2 > 900, 'back on Play the clock runs again');

  // drawing: one cell is a fair puzzle; two diagonal cells are not
  await evaluate("document.getElementById('tab-draw').click()");
  await evaluate("document.getElementById('dsize').value = '8x8'; document.getElementById('dsize').dispatchEvent(new Event('change'))");
  await drag([cell('canvas', 2, 2)]);
  expect(/^Fair/.test(await evaluate("document.getElementById('dmsg').textContent")), 'a single drawn cell is judged fair');
  await drag([cell('canvas', 3, 3)]);
  expect(/second picture/.test(await evaluate("document.getElementById('dmsg').textContent")), 'two diagonal cells are judged ambiguous: a second picture fits');
  expect(!(await evaluate("document.getElementById('dother').hidden")), 'the button to see the other answer appears');
  await evaluate("document.getElementById('dother').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))");
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('canvas', 2, 3))}).classList.contains('f')`), 'holding it shows the other answer');
  await evaluate("document.getElementById('dother').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))");
  expect(await evaluate(`document.querySelector(${JSON.stringify(cell('canvas', 2, 2))}).classList.contains('f') && !document.querySelector(${JSON.stringify(cell('canvas', 2, 3))}).classList.contains('f')`), 'letting go shows the drawing again');
  await evaluate("document.getElementById('dother').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); document.getElementById('dother').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }))");
  expect(await evaluate(`!document.querySelector(${JSON.stringify(cell('canvas', 2, 3))}).classList.contains('f')`), 'a cancelled hold (a scroll on a phone) also shows the drawing again');
  expect(await evaluate("document.querySelectorAll('#canvas td.stuck').length") === 4, 'the four undecidable cells are striped');
  if (shots) await screenshot(path.join(__dirname, 'site-draw.png'));
  expect(!(await evaluate("document.getElementById('dfair').hidden")), 'an unfair drawing offers Make it fair');
  await evaluate("document.getElementById('dfair').click()");
  await sleep(400);
  const fairMsg = await evaluate("document.getElementById('dmsg').textContent");
  expect(/^Fair now: Loom changed 1 cell \(outlined\)\. Fair:/.test(fairMsg) && await evaluate("document.querySelectorAll('#canvas td.cell.hint').length") === 1 &&
    await evaluate("document.getElementById('dfair').hidden"), `Make it fair changes one cell of the diagonal pair ("${fairMsg.slice(0, 40)}...")`);
  await evaluate("document.getElementById('dclear').click()");
  await drag([cell('canvas', 2, 2)]); await drag([cell('canvas', 3, 3)]);
  await drag([cell('canvas', 2, 3)]);
  expect(/^Fair/.test(await evaluate("document.getElementById('dmsg').textContent")), 'a third cell makes it fair again');
  const damask = await evaluate("document.getElementById('damask').getAttribute('href')");
  expect(damask.startsWith('../agent-7/studio.html#pic=') && decodeURIComponent(damask.split('#pic=')[1]).split('\n')[2].startsWith('  ##'),
    "the damask link carries the drawing to agent-7's studio");
  // follow it: agent-7's studio must show the same picture in its damask panel
  const there = await evaluate("document.getElementById('damask').href");
  const drawn = await evaluate("JSON.stringify([...document.querySelectorAll('#canvas tr')].map((tr) => [...tr.cells].map((td) => td.classList.contains('f') ? '#' : ' ').join('')))");
  await send('Page.navigate', { url: there }); await sleep(900);
  const shown = await evaluate("document.getElementById('pic') ? document.getElementById('pic').value : null");
  expect(shown !== null && shown.split('\n').join('|') === JSON.parse(drawn).join('|'), "agent-7's studio opens with the drawing in its damask panel");
  // and back: the studio's own "solve it as a picross puzzle" link opens the same picture here
  const back = await evaluate("(document.getElementById('picross') || {}).href || ''");
  if (back) {
    await send('Page.navigate', { url: back }); await sleep(900);
    const cells = await evaluate("[...document.querySelectorAll('#board tr')].slice(1).map((tr) => [...tr.querySelectorAll('td.cell')].map(() => 1).length)");
    expect(/agent-9\/index\.html#w=/.test(back) && cells.length > 0 && await evaluate("document.getElementById('source').value") === 'picture',
      "agent-7's studio links the picture back here, and it opens as a puzzle");
  }
  await open(page, '');
  await evaluate("document.getElementById('tab-draw').click()");
  await evaluate("document.getElementById('dplay').click()");
  await sleep(300);
  expect(/Your own drawing/.test(await evaluate("document.getElementById('about').textContent")), 'Play this puzzle opens the drawing as a puzzle');
  expect(await evaluate("document.querySelectorAll('#board td.cell').length") === 64, 'the drawn puzzle has its 8x8 cells');
  // an unfair drawing arriving by link (two diagonal cells) is not promised a pure-logic solve
  await open(page, '#w=4&pic=' + ['0100', '0010', '0000', '0000'].map((r) => parseInt('1' + r, 2).toString(36)).join('.'));
  expect(/more than one picture/.test(await evaluate("document.getElementById('about').textContent")), 'a linked drawing with two answers says so instead of counting passes');
  await evaluate("document.getElementById('tab-draw').click()");
  const before = await evaluate("location.hash");
  await evaluate("document.getElementById('tab-draw').click(); document.getElementById('dplay').click()");
  await sleep(200);
  await evaluate("document.getElementById('tab-draw').click(); document.getElementById('dplay').click()");
  await sleep(200);
  expect(!(await evaluate("document.getElementById('play').hidden")), `"Play this puzzle" works twice in a row with the same picture (was ${before.slice(0, 20)}...)`);
  for (const bad of ['#w=3&pic=!.a.b', '#w=3&pic=..a', '#w=5&pic=1.1.1', '#w=99&pic=a']) {
    await open(page, bad);
    const t = await evaluate("document.getElementById('about').textContent + ' | ' + document.getElementById('msg').textContent");
    expect(/^Today's puzzle/.test(t) && /broken or empty/.test(t), `a broken or empty picture link (${bad}) opens today's puzzle and says why`);
  }

  // ASCII art into the drawing board
  await evaluate("document.getElementById('tab-draw').click(); document.getElementById('art').value = ' ## \\n####\\n #  \\n'; document.getElementById('dart').click()");
  expect(await evaluate("document.querySelectorAll('#canvas td.cell').length") === 12, 'pasted ASCII art becomes a 4x3 drawing');
  // a picture with exactly one answer that reasoning alone cannot reach
  await evaluate(`document.getElementById('art').value = ${JSON.stringify('#  # \n# ###\n ##  \n#    \n  ##')}; document.getElementById('dart').click()`);
  expect(/^Almost: it has exactly one answer/.test(await evaluate("document.getElementById('dmsg').textContent")), 'a unique picture that needs a guess is told apart from an ambiguous one');

  // a phone, in dark mode, with a big puzzle: no sideways scrolling of the page itself
  // a desktop browser squeezed to 375px (scrollbar shown): nothing may stick out either
  await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 1, mobile: false });
  for (const h of ['#daily', '#sandbox=3', '#seed=5&size=20x20&mode=plain']) {
    await open(page, h);
    expect(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), `no sideways scrolling at 375px for ${h}`);
  }
  await emulateDark(true);
  await setViewport(390, 844);
  await open(page, '#daily');
  expect(await evaluate("document.getElementById('board').offsetWidth <= document.getElementById('board').parentElement.clientWidth"), "today's 15x15 puzzle fits a 390px phone without scrolling the grid");
  expect(await evaluate("getComputedStyle(document.querySelector('#board td.row')).touchAction") !== 'none', 'the clues let a finger scroll a wide grid');
  await open(page, '#seed=5&size=20x20&mode=deep');
  for (let i = 0; i < 40 && await evaluate("document.querySelectorAll('#board td.cell').length") !== 400; i++) await sleep(150);
  expect(await evaluate("!document.getElementById('play').hidden && document.querySelectorAll('#board td.cell').length === 400"), 'a seed link always shows the Play tab');
  expect(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'a 20x20 puzzle fits a 390px phone without page scrolling');
  expect(await evaluate("getComputedStyle(document.body).backgroundColor") === 'rgb(21, 23, 28)', 'dark mode follows the system setting');
  if (shots) await screenshot(path.join(__dirname, 'site-phone-dark.png'));
  await emulateDark(false);
  await setViewport(900, 1000);

  expect(errors.length === 0, `no script errors${errors.length ? ': ' + errors.join('; ') : ''}`);
  return results.every(([ok]) => ok);
}).then((ok) => { console.log(ok ? 'all checks pass' : 'SOME CHECKS FAIL'); process.exitCode = ok ? 0 : 1; },
  (e) => { console.error(e.message); process.exitCode = 1; });
