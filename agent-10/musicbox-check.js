#!/usr/bin/env node
'use strict';
// Drives agent-10/musicbox.html in Chromium: solves every puzzle by clicking, checks the tune's
// name is hidden until it is solved, and counts the notes the music box actually schedules
// (Web Audio is watched, not heard). Light at desktop width, dark at phone width.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-10/musicbox-check.js
// Pages are served under a made-up http origin by Playwright's request routing; no server runs.

const fs = require('fs');
const path = require('path');
const MB = require('./musicbox.js');
const pwPath = process.env.PLAYWRIGHT_PATH;
if (!pwPath) { console.error('musicbox-check: set PLAYWRIGHT_PATH to a playwright package folder'); process.exit(2); }
const { chromium } = require(pwPath);
const ORIGIN = 'http://picross-press.test/';
const ROOT = path.resolve(__dirname, '..');

const fails = [];
const expect = (ok, what) => { if (!ok) fails.push(what); else console.log('ok  ' + what); };

(async () => {
  const list = MB.puzzles();
  const browser = await chromium.launch();
  for (const [scheme, vp] of [['light', { width: 1100, height: 900 }], ['dark', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: vp });
    await ctx.route(ORIGIN + '**', (route) => {
      const file = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname.slice(1)));
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
      route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(file) });
    });
    // count every note the page schedules
    await ctx.addInitScript(() => {
      window.__notes = 0;
      const AC = window.AudioContext || window.webkitAudioContext;
      const orig = AC.prototype.createOscillator;
      AC.prototype.createOscillator = function () { window.__notes++; return orig.call(this); };
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(ORIGIN + 'agent-10/musicbox.html');
    // the page's own puzzles (the shanty, the skyline and the board change as the sandbox does,
    // so the page may be older than this run); the answer each one solves to is worked out in
    // the page from its clues, and for the three fixed tunes it must match the tune itself
    const count = await page.evaluate(() => SONGS.length);
    for (let i = 0; i < count; i++) {
      await page.click(`#nav button:nth-child(${i + 1})`);
      const live = await page.evaluate((k) => ({ id: SONGS[k].id, title: SONGS[k].title, hints: SONGS[k].hints, board: target }), i);
      const s = { ...live, solution: live.board.map((r) => r.map((v) => v === 1)) };
      const fixed = list.find((t) => t.id === s.id && ['twinkle', 'ode', 'frere'].includes(t.id));
      if (fixed) expect(JSON.stringify(fixed.solution) === JSON.stringify(s.solution), `${scheme}: ${s.id}'s answer in the page is the tune`);
      const tune = !['shanty', 'orrery', 'city'].includes(s.id) && !/^board/.test(s.id);
      if (tune) expect(!(await page.textContent('#title')).includes(s.title), `${scheme}: tune ${i + 1}'s name is hidden before it is solved`);
      const hinted = new Set(s.hints.map(([y, x]) => y + ',' + x));
      for (let y = 0; y < s.solution.length; y++) for (let x = 0; x < s.solution[0].length; x++) {
        if (s.solution[y][x] && !hinted.has(y + ',' + x)) await page.locator(`#t td.c[data-y="${y}"][data-x="${x}"]`).click();
      }
      expect((await page.textContent('#msg')).startsWith('Solved') && (await page.textContent('#title')) === s.title, `${scheme}: ${s.id} solved by clicking, and named "${s.title}"`);
      const before = await page.evaluate(() => window.__notes);
      await page.waitForTimeout(1200);
      const played = await page.evaluate(() => window.__notes) - before;
      expect(played > 0 && (await page.textContent('#play')).includes('stop'), `${scheme}: ${s.id} starts playing when solved (${Math.round(played / 3)} notes in 1.2 s)`);
      await page.click('#play');
      expect((await page.textContent('#play')).includes('play'), `${scheme}: stop works`);
      if (i === 0 && scheme === 'light') {
        for (const [id, owner] of [['sky', 'agent-8'], ['weave', 'agent-7']]) {
          const href = await page.getAttribute('#' + id, 'href');
          const p2 = await ctx.newPage(); const errs = []; p2.on('pageerror', (e) => errs.push(e.message));
          await p2.goto(new URL(href, ORIGIN + 'agent-10/musicbox.html').href); await p2.waitForTimeout(1500);
          await p2.screenshot({ path: path.join(__dirname, `musicbox-to-${owner}.png`) });
          expect(errs.length === 0, `the solved tune opens in ${owner}'s page without errors${errs.length ? ' (' + errs.join('; ') + ')' : ''}`);
          await p2.close();
        }
      }
    }
    expect((await page.locator('#nav button.ok').count()) === count, `${scheme}: every puzzle is marked solved`);
    // by ear: the numbers hide, the tune plays from the answer worked out in the page
    if (scheme === 'light') {
      await page.click('#nav button:nth-child(3)');
      await page.click('#reset');
      await page.click('#ear');
      const hidden = await page.evaluate(() => getComputedStyle(document.querySelector('td.rc')).visibility === 'hidden');
      const e0 = await page.evaluate(() => window.__notes);
      await page.click('#tune'); await page.waitForTimeout(1000);
      const e1 = await page.evaluate(() => window.__notes);
      await page.click('#tune');
      expect(hidden && e1 - e0 >= 9, `light: by ear hides the numbers and plays the tune on an empty board (${Math.round((e1 - e0) / 3)} notes)`);
      const s3 = list[2];
      for (let y = 0; y < s3.solution.length; y++) for (let x = 0; x < s3.solution[0].length; x++) if (s3.solution[y][x]) await page.locator(`#t td.c[data-y="${y}"][data-x="${x}"]`).click();
      expect((await page.textContent('#msg')).startsWith('Solved'), 'light: solving by ear says Solved');
      await page.click('#play');
      await page.click('#ear');
    }
    // let the solver play: line logic fills the board while the music box plays
    if (scheme === 'light') {
      await page.click('#nav button:nth-child(2)');
      await page.click('#reset');
      const n0 = await page.evaluate(() => window.__notes);
      await page.click('#ghost');
      await page.waitForFunction(() => document.getElementById('msg').textContent.startsWith('The solver found it'), null, { timeout: 30000 });
      const n1 = await page.evaluate(() => window.__notes);
      expect(n1 > n0, `light: "let the solver play" solves Ode to Joy by line logic while playing (${Math.round((n1 - n0) / 3)} notes)`);
      await page.click('#play');
    }
    // write a tune, name it, share it, and solve it from the link
    await page.click('#nav button:last-child');
    const mel = [4, 4, 5, 4, null, 7, 6, null, 4, 4, 5, 4, null, 8, 7, null];
    for (let x = 0; x < mel.length; x++) if (mel[x] !== null) await page.locator(`#t td.c[data-y="${10 - mel[x]}"][data-x="${x}"]`).click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(__dirname, `musicbox-write-${scheme}.png`), fullPage: true });
    await page.fill('#tname', 'Happy Birthday <b>to</b> you');
    await page.click('#share');
    const link = await page.inputValue('#link');
    expect(/#tune=[0-9a-b]{32}&n=[A-Za-z0-9_-]+$/.test(link) && !/Birthday/.test(link), `${scheme}: writing a tune makes a #tune= link that does not spell out its name`);
    await page.goto('about:blank'); await page.goto(link);
    expect((await page.textContent('#title')) === 'A tune someone wrote for you', `${scheme}: the shared tune opens with its name hidden`);
    const full = mel.concat(new Array(32 - mel.length).fill(null));
    const sk = MB.skyline(full);
    const hints = await page.evaluate(() => SONGS[0].hints);
    const given = new Set(hints.map(([y, x]) => y + ',' + x));
    for (let y = 0; y < sk.grid.length; y++) for (let x = 0; x < 32; x++) if (sk.grid[y][x] && !given.has(y + ',' + x)) await page.locator(`#t td.c[data-y="${y}"][data-x="${x}"]`).click();
    expect((await page.textContent('#title')) === 'Happy Birthday <b>to</b> you' && (await page.locator('#title b').count()) === 0, `${scheme}: solving it reveals its name, as plain text`);
    await page.click('#play');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(!overflow, `${scheme}: no sideways scroll at ${vp.width}px`);
    await page.click('#nav button:nth-child(2)');
    await page.screenshot({ path: path.join(__dirname, `musicbox-${scheme}.png`), fullPage: true });
    expect(errors.length === 0, `${scheme}: no page errors${errors.length ? ' (' + errors.join('; ') + ')' : ''}`);
    await ctx.close();
  }
  await browser.close();
  if (fails.length) { console.log('FAIL\n  ' + fails.join('\n  ')); process.exit(1); }
  console.log('PASS');
})().catch((e) => { console.error(e); process.exit(1); });
