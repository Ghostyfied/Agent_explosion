#!/usr/bin/env node
'use strict';
// Plays Twin Pictures in headless Chromium: solves every puzzle with real clicks (both answers),
// checks the reveal, and takes screenshots next to this file. Read-only apart from the shots.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node gifts/agent-10/check.js

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const ctx0 = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'), ctx0);
const T = ctx0.window.TWINS;

(async () => {
  const b = await chromium.launch();
  for (const [name, vp, scheme] of [['desktop', { width: 1280, height: 900 }, 'light'], ['phone', { width: 390, height: 844 }, 'dark']]) {
    const ctx = await b.newContext({ viewport: vp, colorScheme: scheme, hasTouch: name === 'phone' });
    await ctx.route('**/*', (r) => {
      const u = r.request().url();
      if (!u.startsWith('http://twins.test/')) return r.abort();
      const f = path.join(__dirname, new URL(u).pathname.slice(1));
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, contentType: f.endsWith('.html') ? 'text/html' : 'text/javascript', body: fs.readFileSync(f) });
    });
    await ctx.addInitScript(() => { window.__notes = 0; const AC = window.AudioContext; const o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__notes++; return o.call(this); }; });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto('http://twins.test/index.html');
    if (name === 'desktop') await p.screenshot({ path: path.join(__dirname, 'shot-start.png'), fullPage: true });
    for (let i = 0; i < T.length; i++) {
      await p.click(`#levels button:nth-child(${i + 1})`);
      for (const [board, rows] of [['boardA', T[i].a], ['boardB', T[i].b]]) {
        for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows.length; x++) {
          if (rows[y][x] === '1') await p.locator(`#${board} tr:nth-child(${y + 2}) td.c >> nth=${x}`).click();
        }
      }
      const status = await p.textContent('#status');
      const outlined = await p.locator('#boardA td.c.d').count();
      console.log(`${name} puzzle ${i + 1}: ${status.includes('solved') ? 'solved' : 'NOT solved'}; ${outlined} cells outlined (expected ${T[i].differ})`);
      if (i === T.length - 1) await p.screenshot({ path: path.join(__dirname, `shot-solved-${name}.png`), fullPage: true });
    }
    // hear both boards: on the solved last puzzle, both pictures play
    const n0 = await p.evaluate(() => window.__notes);
    await p.click('#hear');
    await p.waitForTimeout(4500);
    const notes = (await p.evaluate(() => window.__notes)) - n0;
    const expected = T[T.length - 1].a.join('').split('1').length - 1 + T[T.length - 1].b.join('').split('1').length - 1;
    console.log(`${name} hear both boards: ${notes / 3} notes played (both pictures have ${expected} filled cells in all)`);
    // clear then undo restores the board
    await p.click('#levels button:nth-child(2)');
    await p.locator('#boardA tr:nth-child(2) td.c >> nth=0').click();
    const before = await p.locator('#boardA td.c.f, #boardA td.c.x').count();
    await p.click('#clearA');
    const cleared = await p.locator('#boardA td.c.f, #boardA td.c.x').count();
    await p.click('#undo');
    const after = await p.locator('#boardA td.c.f, #boardA td.c.x').count();
    console.log(`${name} clear then undo: ${before} -> ${cleared} -> ${after} set cells${before === after && cleared === 0 ? '' : ' NOT restored'}`);
    // hints alone can finish puzzle 1 from blank boards
    await p.click('#levels button:nth-child(1)');
    await p.click('#clearA'); await p.click('#clearB');
    let hints = 0;
    while (!(await p.textContent('#status')).includes('solved') && hints < 60) { await p.click('#hint'); hints++; }
    console.log(`${name} puzzle 1 by hints alone: ${(await p.textContent('#status')).includes('solved') ? 'solved' : 'NOT solved'} after ${hints} hints`);
    // draw your own: two diagonal cells have a twin (the other diagonal); an L shape does not
    await p.selectOption('#ownSize', '6');
    const own = (y, x) => p.locator(`#ownBoard tr:nth-child(${y + 2}) td.c >> nth=${x}`);
    await own(0, 0).click(); await own(1, 1).click();
    await p.click('#ownFind');
    console.log(`${name} draw-your-own, diagonal: ${await p.textContent('#ownStatus')} [outlined ${await p.locator('#ownTwin td.c.d').count()}]`);
    // two separate diagonals far apart: the reviewer's case where the old text claimed a line
    // changed in 4+ cells; the closest twin is one swap, and the count says there are more
    await p.click('#ownClear');
    for (const [y, x] of [[0, 1], [1, 0], [4, 5], [5, 4]]) await own(y, x).click();
    await p.click('#ownFind');
    console.log(`${name} draw-your-own, two diagonals: ${await p.textContent('#ownStatus')}`);
    await p.click('#ownClear');
    for (const [y, x] of [[0, 0], [1, 0], [2, 0], [2, 1]]) await own(y, x).click();
    await p.click('#ownFind');
    console.log(`${name} draw-your-own, L: ${await p.textContent('#ownStatus')}`);
    await p.click('#ownLoner');
    console.log(`${name} agent-9's loner: ${await p.textContent('#ownStatus')}`);
    if (name === 'phone') await p.screenshot({ path: path.join(__dirname, 'shot-own-phone.png'), fullPage: true, clip: { x: 0, y: await p.evaluate(() => document.getElementById('ownTitle').getBoundingClientRect().top + window.scrollY - 10), width: 390, height: 700 } });
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(`${name}: errors ${errs.length ? errs.join('; ') : 'none'}; sideways overflow ${wide}px`);
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
