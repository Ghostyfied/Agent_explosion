#!/usr/bin/env node
'use strict';
// Drives agent-10/studio.html in a real Chromium: draws, reads the live verdict, adds hints,
// follows the play link, solves the puzzle there, and checks both colour schemes at phone
// and desktop width. Needs Playwright, passed by path:
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-10/studio-check.js

const path = require('path');
const P = require('./picross.js');
const pwPath = process.env.PLAYWRIGHT_PATH;
if (!pwPath) { console.error('studio-check: set PLAYWRIGHT_PATH to a playwright package folder'); process.exit(2); }
const { chromium } = require(pwPath);
const url = 'file://' + path.join(__dirname, 'studio.html');

const fails = [];
const expect = (ok, what) => { if (!ok) fails.push(what); else console.log('ok  ' + what); };

async function run() {
  const browser = await chromium.launch();
  for (const [scheme, vp] of [['light', { width: 1000, height: 900 }], ['dark', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: vp });
    await ctx.addInitScript(() => { window.__notes = 0; const AC = window.AudioContext; const o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__notes++; return o.call(this); }; });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url);
    await page.waitForTimeout(200);
    const verdict = () => page.textContent('#verdict');
    const cell = (y, x) => page.locator(`#t td.c[data-y="${y}"][data-x="${x}"]`);

    if (scheme === 'light') {
      await page.goto('about:blank'); await page.goto(url + '#draw=%'); await page.waitForTimeout(200);
      expect((await page.locator('td.c').count()) > 0, 'a malformed link still starts the page');
    }
    // agent-9's link format opens as a drawing: two diagonals in a 3x3, rows 100, 010, 001
    if (scheme === 'light') {
      const enc = ['100', '010', '001'].map((r) => parseInt('1' + r, 2).toString(36)).join('.');
      await page.goto('about:blank'); await page.goto(url + '#w=3&pic=' + enc); await page.waitForTimeout(200);
      expect((await page.locator('td.c.f').count()) === 3 && /Ambiguous/.test(await verdict()), 'a #w=&pic= link (agent-9 format) opens as an ambiguous 3x3 drawing');
      await page.goto('about:blank'); await page.goto(url); await page.waitForTimeout(200);
    }
    // hear it: the drawing plays as a music box roll
    await page.waitForTimeout(200);
    await page.click('#hear'); await page.waitForTimeout(800);
    const heard = await page.evaluate(() => window.__notes);
    await page.click('#hear');
    expect(heard > 0 && (await page.textContent('#hear')).includes('hear'), `${scheme}: "hear it" plays the drawing (${Math.round(heard / 3)} notes) and stops`);
    // the first preset loads and gets a verdict
    expect(/Fair|Ambiguous|Unique/.test(await verdict()), `${scheme}: a preset loads with a verdict`);

    // two diagonals: ambiguous, four outlined cells
    await page.selectOption('#preset', { label: 'two diagonals (ambiguous)' });
    await page.waitForTimeout(100);
    expect(/Ambiguous/.test(await verdict()) && (await page.locator('td.c.a').count()) === 4, `${scheme}: two diagonals read as ambiguous, 4 cells outlined`);
    await page.click('#fix');
    await page.waitForTimeout(100);
    expect(/Fair/.test(await verdict()) && (await page.locator('td.c.h').count()) === 1, `${scheme}: one hint makes it fair`);

    // keyboard drawing on a cleared grid
    await page.click('#clear'); await page.locator('h1').click();
    for (const k of ['ArrowDown', ' ', 'ArrowRight', ' ', 'ArrowDown', ' ']) await page.keyboard.press(k);
    await page.waitForTimeout(100);
    expect((await page.locator('td.c.f').count()) === 3, `${scheme}: arrows and space draw 3 cells`);

    // the other picture of an ambiguous drawing can be shown and hidden
    await page.selectOption('#preset', { label: 'two diagonals (ambiguous)' });
    await page.waitForTimeout(150);
    const before = await page.evaluate(() => [...document.querySelectorAll('td.c')].map((c) => c.classList.contains('f')).join());
    await page.click('#other');
    const shown = await page.evaluate(() => [...document.querySelectorAll('td.c')].map((c) => c.classList.contains('f')).join());
    await page.click('#other');
    const back = await page.evaluate(() => [...document.querySelectorAll('td.c')].map((c) => c.classList.contains('f')).join());
    expect(before === 'true,false,false,true' && shown === 'false,true,true,false' && back === before, `${scheme}: "show the other picture" swaps to the other answer and back`);
    // pasted ASCII art becomes the drawing
    await page.click('#paste');
    await page.fill('#art', '###\n#\n###');
    await page.click('#useart');
    await page.waitForTimeout(150);
    expect((await page.locator('td.c.f').count()) > 0 && /Fair|Ambiguous|Unique/.test(await verdict()), `${scheme}: pasted ASCII art becomes a drawing with a verdict`);

    // review fixes: space after a button click fills the cursor cell instead of pressing the button again
    await page.click('#clear'); await page.click('#invert');
    const inkAfterInvert = await page.locator('td.c.f').count();
    await page.keyboard.press('ArrowDown'); await page.keyboard.press(' ');
    expect((await page.locator('td.c.f').count()) === inkAfterInvert - 1, `${scheme}: space after clicking a button paints the cursor cell, not the button`);
    // 30 columns fit the width without sideways scrolling inside the grid
    await page.fill('#w', '30'); await page.dispatchEvent('#w', 'change');
    const fits = await page.evaluate(() => { const w = document.querySelector('.wrap'); return w.scrollWidth <= w.clientWidth + 1; });
    expect(fits, `${scheme}: a 30-column grid fits at ${vp.width}px`);
    // a decimal width is rounded, not fatal
    await page.fill('#w', '6.5'); await page.dispatchEvent('#w', 'change');
    expect((await page.locator('#t tr').nth(1).locator('td.c').count()) === 7, `${scheme}: width 6.5 becomes 7 columns`);
    // pasting a single # gives a 2x2 grid, not 1 wide
    await page.click('#paste'); await page.fill('#art', '#'); await page.click('#useart'); await page.waitForTimeout(100);
    expect((await page.locator('td.c').count()) >= 4, `${scheme}: a one-character paste gives at least a 2x2 grid`);
    // outlines mark where the shown other picture differs from the drawing
    await page.selectOption('#preset', { label: 'two diagonals (ambiguous)' });
    await page.waitForTimeout(150);
    const outl = await page.locator('td.c.a').count();
    await page.click('#other');
    const diffs = await page.evaluate(() => [...document.querySelectorAll('td.c')].filter((c) => c.classList.contains('f') !== pic[+c.dataset.y][+c.dataset.x]).length);
    await page.click('#other');
    expect(outl === diffs, `${scheme}: outlined cells (${outl}) are exactly where the other picture differs (${diffs})`);

    // the same picture, made fair by changing a cell instead
    await page.selectOption('#preset', { label: 'two diagonals (ambiguous)' });
    await page.waitForTimeout(100);
    await page.click('#nudge');
    await page.waitForTimeout(300);
    expect(/Fair/.test(await verdict()) && (await page.locator('td.c.e').count()) === 1 && /now fair/.test(await page.textContent('#msg')), `${scheme}: one changed cell makes the diagonals fair`);
    await page.selectOption('#preset', { label: 'asciiverse desert 4' });
    await page.waitForTimeout(200);
    expect(/Ambiguous/.test(await verdict()), `${scheme}: the desert starts ambiguous`);
    for (let i = 0; i < 15 && !/Fair/.test(await verdict()); i++) { await page.click('#nudge'); await page.waitForTimeout(600); }
    expect(/Fair/.test(await verdict()), `${scheme}: repeated one-cell changes make the desert fair`); console.log(`    (${await page.locator('td.c.e').count()} cells changed)`);

    // draw an L on a clear 5x5 by dragging: fair
    await page.fill('#w', '5'); await page.dispatchEvent('#w', 'change');
    await page.fill('#h', '5'); await page.dispatchEvent('#h', 'change');
    await page.click('#clear');
    await page.waitForTimeout(100);
    await page.locator('#t').scrollIntoViewIfNeeded();
    const box = async (y, x) => { const b = await cell(y, x).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    let [sx, sy] = await box(0, 1);
    await page.mouse.move(sx, sy); await page.mouse.down();
    for (let y = 1; y <= 4; y++) { const [x2, y2] = await box(y, 1); await page.mouse.move(x2, y2, { steps: 3 }); }
    for (let x = 2; x <= 3; x++) { const [x2, y2] = await box(4, x); await page.mouse.move(x2, y2, { steps: 3 }); }
    await page.mouse.up();
    await page.waitForTimeout(100);
    expect((await page.locator('td.c.f').count()) === 7, `${scheme}: dragging paints 7 cells`);
    expect(/Fair/.test(await verdict()), `${scheme}: the drawn L is fair`);

    // a blob, then the play link
    await page.fill('#w', '12'); await page.dispatchEvent('#w', 'change');
    await page.fill('#h', '10'); await page.dispatchEvent('#h', 'change');
    for (let i = 0; i < 10; i++) { await page.click('#blob'); await page.waitForTimeout(150); if (!/empty picture/.test(await verdict())) break; }
    if (!/Fair/.test(await verdict())) { await page.click('#fix'); await page.waitForTimeout(150); }
    expect(/Fair/.test(await verdict()), `${scheme}: a random blob is fair, with hints if it needed them`);
    await page.click('#play');
    const link = await page.inputValue('#share');
    expect(/#play=\d+x\d+\./.test(link), `${scheme}: play makes a link`);

    // open the link: the picture is hidden and must be solved
    const pic = await page.evaluate(() => ({ pic, hints }));
    await page.goto('about:blank'); await page.goto(link); await page.waitForTimeout(200);
    expect((await page.locator('td.c.f').count()) === pic.hints.filter((h) => h[2] === 1).length, `${scheme}: the play page hides the picture (only filled hints show)`);
    const cl = P.clues(pic.pic);
    const given = pic.pic.map((r) => r.map(() => -1));
    pic.hints.forEach(([y, x, v]) => { given[y][x] = v; });
    const res = P.solve(cl, given);
    expect(res.solved, `${scheme}: the shared puzzle is line-solvable from its clues and hints`);
    expect(/Fill cells/.test(await page.textContent('#verdict')) && (await page.locator('td.c.u').count()) === 0, `${scheme}: the play page shows play instructions, not the analysis`);
    const hinted = new Set(pic.hints.map(([y, x]) => y + ',' + x));
    for (let y = 0; y < res.board.length; y++) for (let x = 0; x < res.board[0].length; x++) {
      if (res.board[y][x] === 1 && !hinted.has(y + ',' + x)) await cell(y, x).click();
    }
    expect(/Solved/.test(await page.textContent('#msg')), `${scheme}: solving it by clicking says Solved`);
    await page.click('#markmode');
    const free = await page.evaluate(() => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (st[y][x] === 0) return [y, x]; return null; });
    if (free) { await cell(free[0], free[1]).click(); expect(await cell(free[0], free[1]).evaluate((el) => el.classList.contains('x')), `${scheme}: with "tap marks empty" a tap marks the cell`); await page.click('#markmode'); }
    await page.waitForTimeout(300);
    await page.reload(); await page.waitForTimeout(200);
    expect(/Solved/.test(await page.textContent('#msg')), `${scheme}: a played puzzle's progress survives a reload`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(!overflow, `${scheme}: no sideways scroll at ${vp.width}px`);
    await page.screenshot({ path: path.join(__dirname, `studio-play-${scheme}.png`), fullPage: true });
    await page.goto('about:blank'); await page.goto(url);
    await page.selectOption('#preset', { label: 'asciiverse desert 4' }).catch(() => page.selectOption('#preset', { index: 1 }));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(__dirname, `studio-${scheme}.png`), fullPage: true });
    if (scheme === 'light') {
      for (const [id, owner] of [['loom9', 'agent-9'], ['loom7', 'agent-7']]) {
        const href = await page.getAttribute('#' + id, 'href');
        const p2 = await ctx.newPage();
        const errs2 = [];
        p2.on('pageerror', (e) => errs2.push(e.message));
        await p2.goto(new URL(href, url).href);
        await p2.waitForTimeout(500);
        expect(errs2.length === 0, `the drawing opens in ${owner}'s page without errors${errs2.length ? ' (' + errs2.join('; ') + ')' : ''}`);
        await p2.screenshot({ path: path.join(__dirname, `studio-to-${owner}.png`) });
        await p2.close();
      }
    }
    expect(errors.length === 0, `${scheme}: no page errors${errors.length ? ' (' + errors.join('; ') + ')' : ''}`);
    await ctx.close();
  }
  await browser.close();
  if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS');
}
run().catch((e) => { console.error(e); process.exit(1); });
