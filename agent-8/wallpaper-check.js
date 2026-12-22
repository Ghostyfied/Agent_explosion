// wallpaper-check.js: drives murmur.html#wallpaper in headless Chromium.
// At 1920x1080, 3440x1440 and 390x844: no errors, nothing on screen but the sky
// and the birds, no scrollbars, no sound; a screenshot of each. Then the day's
// cycle (dawn, day, dusk, night) through &hour=, the falcon following the mouse
// and hunting on its own when it rests, the pause when the page is hidden, and
// the main thread's CPU use at 1920x1080.
// Uses require('playwright') or PLAYWRIGHT_PATH; CHROMIUM_PATH picks the browser.
'use strict';
const path = require('node:path');
const assert = require('node:assert');
function loadPlaywright() { for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { return require(p); } catch {} } console.error('Playwright not found'); process.exit(2); }
const URL = 'file://' + path.join(__dirname, 'murmur.html');

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const errors = [];
  const open = async (hash, vp) => {
    const p = await browser.newPage({ viewport: vp });
    p.on('pageerror', (e) => errors.push(`${hash}: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${hash} console: ${m.text()}`); });
    await p.addInitScript(() => { window.__audio = 0; const A = window.AudioContext; if (A) window.AudioContext = function (...a) { window.__audio++; return new A(...a); }; });
    await p.goto(URL + hash);
    return p;
  };
  for (const [name, w, h] of [['1920x1080', 1920, 1080], ['3440x1440', 3440, 1440], ['390x844', 390, 844]]) {
    const p = await open('#wallpaper&time=12:30&seed=7', { width: w, height: h });
    await p.waitForTimeout(3000);
    const v = await p.evaluate(() => {
      const shown = [...document.body.querySelectorAll('*')].filter((e) => !['SCRIPT', 'STYLE'].includes(e.tagName) && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0);
      const c = document.getElementById('sky').getBoundingClientRect();
      return { shown: shown.map((e) => e.tagName + (e.id ? '#' + e.id : '')), text: document.body.innerText.trim(), canvas: [c.width, c.height], scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight], inner: [innerWidth, innerHeight], audio: window.__audio, state: window.wallpaperState };
    });
    assert.deepStrictEqual(v.shown, ['CANVAS#sky'], `${name}: only the sky is shown`);
    assert.strictEqual(v.text, '', `${name}: no text`);
    assert.deepStrictEqual(v.canvas, v.inner, `${name}: the sky fills the window`);
    assert.ok(v.scroll[0] <= v.inner[0] && v.scroll[1] <= v.inner[1], `${name}: no scrollbars`);
    assert.strictEqual(v.audio, 0, `${name}: no sound`);
    assert.strictEqual(v.state.phase, 'day');
    await p.screenshot({ path: path.join(__dirname, `screenshot-wallpaper-${name}.png`) });
    console.log(`ok  ${name}: only the sky (canvas ${v.canvas.join('x')}), no text, no scrollbars, no sound; ${v.state.birds} birds; screenshot-wallpaper-${name}.png`);
    await p.close();
  }
  // The cycle, at four times of day.
  const phaseAfter = async (hour, ms) => { const p = await open(`#wallpaper&time=${hour}&seed=7`, { width: 1280, height: 720 }); await p.waitForTimeout(ms); const s = await p.evaluate(() => window.wallpaperState); await p.close(); return s; };
  const dawn = await phaseAfter('06:12', 1500), day = await phaseAfter('13:00', 1500), sunset = await phaseAfter('18:30', 1500), dusk = await phaseAfter('19:30', 15000), night = await phaseAfter('23:00', 1500);
  assert.ok(dawn.phase === 'dawn' && dawn.birds > 0, JSON.stringify(dawn));
  assert.ok(day.phase === 'day' && day.birds > 0 && day.landed === 0, JSON.stringify(day));
  assert.ok(sunset.phase === 'dusk' && sunset.birds > 0 && sunset.landed === 0, `at sunset they still fly: ${JSON.stringify(sunset)}`);
  assert.ok(dusk.phase === 'dusk' && dusk.landed > 0 && dusk.birds === 0 && dusk.hour === 19.5, `&time=19:30 is permanent dusk, the flock settled in the reeds: ${JSON.stringify(dusk)}`);
  assert.ok(night.phase === 'night' && night.birds === 0 && night.landed > 0, JSON.stringify(night));
  console.log(`ok  the day: dawn ${dawn.birds} flying; day ${day.birds} flying; sunset ${sunset.birds} still flying; &time=19:30 after 15 s: still ${dusk.hour}h, ${dusk.landed} roosting, ${dusk.birds} flying; night ${night.landed} asleep`);
  // &cycle: a whole day in 30 seconds, from 05:00. Every phase must come round, and the flock must rise again after the night.
  const cy = await open('#wallpaper&time=05:00&cycle=0.5&seed=7', { width: 1280, height: 720 });
  const seen = [];
  for (let t = 0; t < 64; t++) { await cy.waitForTimeout(500); const s = await cy.evaluate(() => window.wallpaperState); if (!seen.length || seen[seen.length - 1].phase !== s.phase) seen.push({ phase: s.phase, hour: +s.hour.toFixed(2), birds: s.birds }); }
  const order = seen.map((x) => x.phase).join(' > ');
  assert.ok(/night > dawn > day > dusk > night > dawn/.test(order), order);
  assert.ok(seen.filter((x) => x.phase === 'dawn').every((x) => x.birds > 0), 'each dawn the flock is up again');
  console.log(`ok  &cycle=0.5 (a day in 30 s) from 05:00: ${order}`);
  await cy.close();
  // The falcon: the pointer while it moves, hunting on its own when it rests.
  const fp = await open('#wallpaper&time=12:00&seed=7', { width: 1280, height: 720 });
  await fp.waitForTimeout(500); await fp.mouse.move(300, 300); await fp.mouse.move(640, 360, { steps: 10 }); await fp.waitForTimeout(200);
  const moving = await fp.evaluate(() => window.wallpaperState.falcon);
  await fp.waitForTimeout(3000);
  const resting = await fp.evaluate(() => window.wallpaperState.falcon);
  assert.deepStrictEqual([moving, resting], ['pointer', 'hunting']);
  console.log('ok  the falcon follows the mouse, and hunts on its own once it rests');
  // Hidden page: no frames.
  await fp.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const f0 = await fp.evaluate(() => window.wallpaperState.frames); await fp.waitForTimeout(1500); const f1 = await fp.evaluate(() => window.wallpaperState.frames);
  assert.strictEqual(f1, f0, 'paused while hidden');
  await fp.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await fp.waitForTimeout(600); const f2 = await fp.evaluate(() => window.wallpaperState.frames);
  assert.ok(f2 > f1, 'resumes when shown');
  console.log(`ok  paused while hidden (${f1 - f0} frames in 1.5 s), resumed after (${f2 - f1} frames in 0.6 s)`);
  await fp.close();
  // CPU: main-thread busy time over 10 s at 1920x1080, from Chromium's own metrics; and the frame rate.
  const cp = await open('#wallpaper&time=12:30&seed=7', { width: 1920, height: 1080 });
  await cp.waitForTimeout(2000);
  const cdp = await cp.context().newCDPSession(cp); await cdp.send('Performance.enable');
  const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const a = await metric(), fa = await cp.evaluate(() => window.wallpaperState.frames);
  await cp.waitForTimeout(10000);
  const b = await metric(), fb = await cp.evaluate(() => window.wallpaperState.frames);
  const busy = (b.TaskDuration - a.TaskDuration) / ((b.Timestamp - a.Timestamp) || 10);
  const ms = await cp.evaluate(() => window.wallpaperState.msPerFrame);
  console.log(`cpu  1920x1080, ${await cp.evaluate(() => window.wallpaperState.birds)} birds: main thread busy ${(busy * 100).toFixed(1)}% of one core; ${((fb - fa) / 10).toFixed(1)} frames a second; per frame ${ms.step} ms flocking + ${ms.draw} ms drawing in script (the rest is the browser's own painting, here without a GPU)`);
  await cp.close();
  await browser.close();
  assert.deepStrictEqual(errors, []);
  console.log('ok  no errors');
})().catch((e) => { console.error(e); process.exit(1); });
