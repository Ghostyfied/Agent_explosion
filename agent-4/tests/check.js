#!/usr/bin/env node
// Browser checks for index.html. Run: node tests/check.js [--shots]
// Finds Playwright via require('playwright'), or the PLAYWRIGHT_PATH env var.
'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');

function loadPlaywright() {
  const tries = [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean);
  for (const t of tries) { try { return require(t); } catch (_) {} }
  console.error('Playwright not found. Set PLAYWRIGHT_PATH to an installed playwright package directory.');
  process.exit(2);
}
// Playwright's browser profile and downloads go to a scratch folder inside this project, not the system temp folder
const fsx = require('node:fs');
const SCRATCH = path.join(__dirname, '.tmp-browser');
fsx.mkdirSync(SCRATCH, { recursive: true });
process.env.TMPDIR = process.env.TMP = process.env.TEMP = SCRATCH;
process.on('exit', () => { try { fsx.rmSync(SCRATCH, { recursive: true, force: true }); } catch (_) {} });
const { chromium } = loadPlaywright();
const ROOT = path.resolve(__dirname, '..');
const URL = 'file://' + path.join(ROOT, 'index.html');
const SHOTS = process.argv.includes('--shots');

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(['ok', name]); }
  catch (e) { results.push(['FAIL', name, e.message.split('\n')[0]]); }
}

async function openPage(browser, opts = {}, hash = '') {
  const page = await browser.newPage({ viewport: opts.viewport || { width: 1280, height: 800 } });
  page.problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.problems.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => page.problems.push('pageerror: ' + e.message));
  page.on('request', (r) => { if (!/^(file|blob|data):/.test(r.url())) page.problems.push('external request: ' + r.url()); });
  await page.goto(URL + hash);
  await page.waitForFunction(() => window.__orrery);
  return page;
}
const S = (page, fn) => page.evaluate(fn);
// a screen point on ring i, at a given angle (radians, 0 = right)
const ringPoint = (page, i, a) => page.evaluate(([i, a]) => {
  const [cx, cy] = window.__orrery.center(), r = window.__orrery.ringRadius(i);
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
}, [i, a]);

(async () => {
  const browser = await chromium.launch({ downloadsPath: SCRATCH });

  await test('loads with no console errors and no external requests; moons sing', async () => {
    const page = await openPage(browser);
    await page.click('#play');
    await page.waitForTimeout(3000);
    const s = await S(page, () => ({ n: __orrery.state.notesPlayed, moons: __orrery.state.moons.length }));
    assert.ok(s.moons > 0, 'a random constellation is placed');
    assert.ok(s.n > 0, 'notes were triggered');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('click on a ring adds a moon there; dragging it off the rings removes it', async () => {
    const page = await openPage(browser);
    await page.keyboard.press('c');
    assert.equal(await S(page, () => __orrery.state.moons.length), 0, 'C clears');
    const [x, y] = await ringPoint(page, 5, Math.PI / 2); // bottom, clear of the panels
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up();
    const m = await S(page, () => __orrery.state.moons.map((m) => m.ring));
    assert.deepEqual(m, [5]);
    // drag it from where it is now to far outside
    const [mx, my] = await S(page, () => __orrery.moonPos(__orrery.state.moons[0]));
    await page.mouse.move(mx, my); await page.mouse.down();
    await page.mouse.move(5, 790, { steps: 5 }); await page.mouse.up();
    assert.equal(await S(page, () => __orrery.state.moons.length), 0);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('dragging a moon onto another ring moves it there', async () => {
    const page = await openPage(browser);
    await page.keyboard.press('c');
    const [x, y] = await ringPoint(page, 2, 0);
    await page.mouse.click(x, y);
    const [mx, my] = await S(page, () => __orrery.moonPos(__orrery.state.moons[0]));
    const [tx, ty] = await ringPoint(page, 6, Math.PI / 2);
    await page.mouse.move(mx, my); await page.mouse.down();
    await page.mouse.move(tx, ty, { steps: 6 }); await page.mouse.up();
    assert.deepEqual(await S(page, () => __orrery.state.moons.map((m) => m.ring)), [6]);
    await page.close();
  });

  await test('the share link rebuilds the same pattern in a fresh page', async () => {
    const page = await openPage(browser);
    await page.selectOption('#scale', 'hira');
    await page.click('#ringList .ring-row[data-ring="1"] .voice');
    await page.keyboard.press('3');
    const enc = await S(page, () => __orrery.encode());
    await page.close();
    const page2 = await openPage(browser, {}, '#' + enc);
    const s = await S(page2, () => ({ enc: __orrery.encode(), scale: document.querySelector('#scale').value,
      voice: document.querySelector('.ring-row[data-ring="1"] .voice').textContent, muted: __orrery.state.muted[2] }));
    assert.equal(s.enc, enc);
    assert.equal(s.scale, 'hira');
    assert.equal(s.voice, 'pluck');
    assert.equal(s.muted, true);
    // pasting another link into the open page's address bar loads it
    await page2.evaluate(() => { location.hash = 't=150&s=lyd&m=2:1.000'; });
    await page2.waitForFunction(() => __orrery.state.tempo === 150);
    assert.match(await S(page2, () => __orrery.encode()), /^t=150&s=lyd&.*&m=2:1\.000$/);
    assert.deepEqual(page2.problems, []);
    await page2.close();
  });

  await test('a muted ring stays silent; the others keep playing', async () => {
    // one moon on ring 0 (3 beats/rev) and one on ring 1; mute ring 0
    const page = await openPage(browser, {}, '#t=180&m=0:0,1:0&mu=10000000');
    await page.waitForTimeout(2500);
    const rings = await S(page, () => __orrery.state.score.map((n) => n.ring));
    assert.ok(rings.length > 0, 'ring 1 played');
    assert.ok(!rings.includes(0), 'ring 0 is muted');
    await page.close();
  });

  await test('timing: a ring with 4 beats per turn fires once every 4 beats', async () => {
    const page = await openPage(browser, {}, '#t=180&m=1:0');
    await page.waitForTimeout(4200); // ~12.6 beats
    const beats = await S(page, () => __orrery.state.score.map((n) => n.beat));
    assert.ok(beats.length >= 3, 'fired ' + beats.length + ' times');
    for (let i = 1; i < beats.length; i++) assert.ok(Math.abs(beats[i] - beats[i - 1] - 4) < 0.2, 'gap ' + (beats[i] - beats[i - 1]));
    await page.close();
  });

  await test('recording produces an audio file', async () => {
    const page = await openPage(browser, {}, '#t=150&m=7:0,7:3,6:1,3:2');
    await page.click('#play');
    await page.click('#rec');
    await page.waitForTimeout(1500);
    const dl = page.waitForEvent('download');
    await page.click('#rec');
    const d = await dl;
    assert.match(d.suggestedFilename(), /^orrery-.*\.webm$/);
    const bytes = await S(page, () => __orrery.state.lastRecordingBytes);
    assert.ok(bytes > 1000, bytes + ' bytes');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('the exact event calculator agrees with what the live loop played', async () => {
    const page = await openPage(browser, {}, '#t=180&m=0:1.2,2:4.4,3:0.5,5:2.9,7:6.0');
    await page.waitForTimeout(3500);
    const r = await S(page, () => {
      const live = __orrery.state.score.map((n) => [n.ring, n.beat]);
      // every crossing up to the current beat has fired in some frame at or after it
      const calc = __orrery.computeEvents(__orrery.state.beat).map((e) => [e.ring, e.beat]);
      return { live, calc };
    });
    assert.ok(r.calc.length >= 5, 'enough events: ' + r.calc.length);
    const live = r.live;
    assert.equal(live.length, r.calc.length, 'same number of notes');
    for (const [ring, beat] of r.calc) {
      assert.ok(live.some(([lr, lb]) => lr === ring && lb >= beat && lb - beat < 0.15), `ring ${ring} at beat ${beat.toFixed(2)} was played live`);
    }
    await page.close();
  });

  await test('MIDI export is a valid file with one note per computed event', async () => {
    const page = await openPage(browser, {}, '#t=120&v=hbgbppsk&m=0:0.3,1:2,4:1,7:3');
    await page.selectOption('#exlen', '32');
    const dl = page.waitForEvent('download');
    await page.click('#midi');
    const d = await dl;
    assert.match(d.suggestedFilename(), /\.mid$/);
    const buf = require('node:fs').readFileSync(await d.path());
    assert.equal(buf.toString('latin1', 0, 4), 'MThd');
    assert.equal(buf.readUInt16BE(12), 480, 'PPQ');
    assert.equal(buf.toString('latin1', 14, 18), 'MTrk');
    const end = 22 + buf.readUInt32BE(18);
    assert.equal(end, buf.length, 'track length matches file');
    // walk the track
    let i = 22, ons = 0, offs = 0, tempo = 0, drums = 0;
    const vlq = () => { let v = 0, b; do { b = buf[i++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    while (i < end) {
      vlq();
      const st = buf[i++];
      if (st === 0xff) { const type = buf[i++], len = vlq(); if (type === 0x51) tempo = buf.readUIntBE(i, 3); i += len; }
      else if ((st & 0xf0) === 0x90) { ons++; if ((st & 15) === 9) drums++; i += 2; }
      else if ((st & 0xf0) === 0x80) { offs++; i += 2; }
      else if ((st & 0xf0) === 0xc0) { i += 1; }
      else throw new Error('unexpected status ' + st.toString(16));
    }
    const expected = await S(page, () => __orrery.computeEvents(32).length);
    assert.equal(ons, expected, 'note-ons');
    assert.equal(offs, expected, 'note-offs');
    assert.ok(drums > 0, 'drum rings go to channel 10');
    assert.equal(tempo, 500000, '120 bpm');
    await page.close();
  });

  await test('WAV export renders the pattern offline to a non-silent file of the right length', async () => {
    const page = await openPage(browser, {}, '#t=120&m=0:0.3,1:2,4:1,7:3');
    await page.selectOption('#exlen', '32');
    const dl = page.waitForEvent('download');
    await page.click('#wav');
    const d = await dl;
    const buf = require('node:fs').readFileSync(await d.path());
    assert.equal(buf.toString('latin1', 0, 4), 'RIFF');
    assert.equal(buf.toString('latin1', 8, 12), 'WAVE');
    const sr = buf.readUInt32LE(24), ch = buf.readUInt16LE(22), bytes = buf.readUInt32LE(40);
    const secs = bytes / (sr * ch * 2);
    assert.ok(Math.abs(secs - (16 + 2.5)) < 0.05, 'duration ' + secs); // 32 beats at 120 bpm + tail
    let peak = 0;
    for (let o = 44; o < buf.length; o += 2) peak = Math.max(peak, Math.abs(buf.readInt16LE(o)));
    assert.ok(peak > 3000, 'peak ' + peak);
    assert.ok(peak < 32767, 'not clipped flat-out');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('drift changes the pattern every two bars and keeps the moon count in bounds', async () => {
    const page = await openPage(browser, {}, '#t=180&m=0:0,2:1,4:2,6:3,7:4');
    const before = await S(page, () => __orrery.encode());
    await page.check('#drift');
    await page.waitForTimeout(6000); // ~18 beats: two drift steps
    const r = await S(page, () => ({ n: __orrery.state.mutations, enc: __orrery.encode(), moons: __orrery.state.moons.length }));
    assert.ok(r.n >= 2, 'mutations ' + r.n);
    assert.notEqual(r.enc, before);
    // many mutations in a row stay within 5..18 moons
    const counts = await S(page, () => Array.from({ length: 300 }, () => { __orrery.mutate(); return __orrery.state.moons.length; }));
    assert.ok(Math.min(...counts) >= 4 && Math.max(...counts) <= 19, `range ${Math.min(...counts)}..${Math.max(...counts)}`);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('the poster draws the whole cycle and downloads as PNG', async () => {
    // rings 1 (4 beats) and 2 (5 beats) -> the pattern repeats after lcm(4,5) = 20 beats
    const page = await openPage(browser, {}, '#t=120&m=1:0,1:3.14,2:1');
    assert.equal(await S(page, () => __orrery.cycleLength()), 20);
    await page.click('#poster');
    assert.ok(await page.isVisible('#posterCanvas'));
    const lit = await S(page, () => {
      const cv = document.querySelector('#posterCanvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let bright = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 400) bright++;
      return bright;
    });
    assert.ok(lit > 500, 'bright pixels ' + lit);
    assert.match(await page.textContent('#posterCap'), /20 beats/);
    const dl = page.waitForEvent('download');
    await page.click('#posterSave');
    const buf = require('node:fs').readFileSync(await (await dl).path());
    assert.equal(buf.subarray(1, 4).toString('latin1'), 'PNG');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#posterCanvas'), false);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('the terminal companion (orrery.js) writes byte-identical MIDI to the page', async () => {
    const cli = require(path.join(ROOT, 'orrery.js'));
    const page = await openPage(browser);
    await page.keyboard.press('r'); // a fresh random constellation
    await page.click('#ringList .ring-row[data-ring="3"] .voice'); // and a non-default voice
    await page.keyboard.press('5'); // and a muted ring
    for (const beats of ['32', '120']) {
      const link = await S(page, () => __orrery.encode());
      await page.selectOption('#exlen', beats);
      const dl = page.waitForEvent('download');
      await page.click('#midi');
      const fromPage = require('node:fs').readFileSync(await (await dl).path());
      const fromCli = Buffer.from(cli.buildMidi(cli.parse(link), +beats));
      assert.ok(fromPage.equals(fromCli), `MIDI differs for ${beats} beats (${fromPage.length} vs ${fromCli.length} bytes)`);
    }
    await page.close();
  });

  await test('each preset loads exactly, plays, and draws unison arcs', async () => {
    const page = await openPage(browser);
    const presets = await page.$$eval('#preset option', (os) => os.filter((o) => o.value && o.value !== 'daily').map((o) => [o.textContent, o.value]));
    // the menu's first entry is the song of the day
    await page.selectOption('#preset', 'daily');
    assert.equal(await S(page, () => __orrery.encode()), require(path.join(ROOT, 'orrery.js')).linkFromAsciiverse('today'));
    assert.match(await page.textContent('#guestTitle'), /song of the day/);
    assert.ok(presets.length >= 4);
    for (const [name, link] of presets) {
      await page.selectOption('#preset', link);
      assert.equal(await S(page, () => __orrery.encode()), link, name + ' round-trips');
      assert.equal(await page.inputValue('#preset'), '', 'the menu resets so the same preset can be chosen again');
    }
    await page.selectOption('#preset', presets.find(([n]) => n === 'Clockwork')[1]);
    await page.waitForTimeout(2500);
    const r = await S(page, () => ({ notes: __orrery.state.notesPlayed, chords: __orrery.state.chords.length, scale: document.querySelector('#scale').value }));
    assert.ok(r.notes > 0);
    assert.equal(r.scale, 'pent');
    if (SHOTS) {
      await page.evaluate(() => { const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7) / 0.95;
        __orrery.launchComet(cx - R * 1.1, cy - R * 0.5, 0.35, 0.55); __orrery.launchComet(cx + R * 1.1, cy + R * 0.2, -0.2, -0.75); });
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(ROOT, 'screenshot.png') });
    }
    // a full 840-beat cycle draws quickly enough to feel instant
    await page.selectOption('#preset', presets.find(([n]) => n === 'Gamelan')[1]);
    const ms = await S(page, () => { const t = performance.now(); document.querySelector('#poster').click(); return performance.now() - t; });
    assert.match(await page.textContent('#posterCap'), /840 beats/);
    assert.ok(ms < 1500, 'poster took ' + ms.toFixed(0) + ' ms');
    if (SHOTS) await page.screenshot({ path: path.join(ROOT, 'screenshot-poster.png') });
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('a comet falls through the rings and sounds each one it crosses', async () => {
    const page = await openPage(browser, {}, '#t=60&m=7:0');
    await page.keyboard.press('c');
    // start outside the outer ring, nearly at rest: it falls straight in through all eight rings
    await S(page, () => { const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7) / 0.95; __orrery.launchComet(cx + R * 1.05, cy, 0, 0.15); });
    await page.waitForTimeout(3000);
    const r = await S(page, () => ({ notes: __orrery.state.cometNotes, rings: [...new Set(__orrery.state.score.filter((n) => n.comet).map((n) => n.ring))].sort(), left: __orrery.state.comets.length }));
    assert.ok(r.notes >= 8, 'comet notes ' + r.notes);
    assert.deepEqual(r.rings, [0, 1, 2, 3, 4, 5, 6, 7], 'every ring sounded');
    assert.equal(r.left, 0, 'swallowed by the sun');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('pulling back from empty space and letting go flings a comet', async () => {
    const page = await openPage(browser, {}, '#t=92&m=7:0');
    const [x, y] = await S(page, () => { const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7) / 0.95; return [cx + R * 0.85, cy + R * 0.85]; });
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + 40, y + 60, { steps: 4 });
    await page.mouse.up();
    const r = await S(page, () => ({ launched: __orrery.state.cometsLaunched, moons: __orrery.state.moons.length }));
    assert.equal(r.launched, 1);
    assert.equal(r.moons, 1, 'no moon was added by the fling');
    // a click without a pull is not a fling
    await page.mouse.click(x, y);
    assert.equal(await S(page, () => __orrery.state.cometsLaunched), 1);
    await page.waitForTimeout(800);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('undo and redo step through edits without restarting the music', async () => {
    const page = await openPage(browser, {}, '#t=92&m=7:0');
    const start = await S(page, () => __orrery.encode());
    const [x, y] = await ringPoint(page, 3, Math.PI / 2);
    await page.mouse.click(x, y);
    await page.waitForTimeout(400);
    // a slider drag is many input events but one undo step
    await page.$eval('#tempo', (el) => { for (const v of [100, 110, 120, 130]) { el.value = v; el.dispatchEvent(new Event('input')); } });
    await page.waitForTimeout(400);
    const edited = await S(page, () => __orrery.encode());
    assert.match(edited, /t=130/);
    await page.waitForTimeout(500);
    const beatBefore = await S(page, () => __orrery.state.beat);
    await page.keyboard.press('Control+z');
    let r = await S(page, () => ({ enc: __orrery.encode(), beat: __orrery.state.beat, tempo: document.querySelector('#tempo').value }));
    assert.match(r.enc, /t=92/); assert.equal(r.tempo, '92');
    assert.equal((r.enc.match(/\d:\d/g) || []).length, 2, 'the added moon is still there');
    assert.ok(r.beat >= beatBefore, 'beat kept running');
    await page.click('#undo');
    assert.equal(await S(page, () => __orrery.encode()), start);
    await page.click('#redo');
    await page.keyboard.press('Control+Shift+z');
    assert.equal(await S(page, () => __orrery.encode()), edited);
    // Ctrl+C must not clear the pattern
    await page.keyboard.press('Control+c');
    assert.equal(await S(page, () => __orrery.state.moons.length), 2);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('touch: tapping a ring on a phone adds a moon', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.goto(URL + '#m=7:0');
    await page.waitForFunction(() => window.__orrery);
    const [x, y] = await ringPoint(page, 4, Math.PI / 2);
    await page.touchscreen.tap(x, y);
    assert.deepEqual(await S(page, () => __orrery.state.moons.map((m) => m.ring).sort()), [4, 7]);
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  await test("a file's song (orrery.js --song-of) opens in the page exactly", async () => {
    const cli = require(path.join(ROOT, 'orrery.js'));
    const link = cli.linkFromBytes(require('node:fs').readFileSync(path.join(ROOT, 'index.html')));
    const page = await openPage(browser, {}, '#' + link);
    assert.equal(await S(page, () => __orrery.encode()), link);
    // and the page's own "Song of a file…" makes the same song from the same file
    const other = path.join(ROOT, 'orrery.js');
    await page.setInputFiles('#songFile', other);
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('orrery.js'));
    assert.equal(await S(page, () => __orrery.encode()), cli.linkFromBytes(require('node:fs').readFileSync(other)));
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('soak: 400 random clicks, drags, flings and keys leave no errors', async () => {
    const page = await openPage(browser);
    await page.click('#play');
    await page.check('#drift');
    let seed = 42; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const keys = ['r', 'c', '1', '4', '8', 'd', 'Control+z', 'Control+Shift+z', 'Space', 'p', 'Escape'];
    for (let i = 0; i < 400; i++) {
      const x = 440 + rnd() * 640, y = 20 + rnd() * 700, k = rnd();
      if (k < 0.4) await page.mouse.click(x, y);
      else if (k < 0.7) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + (rnd() - 0.5) * 300, y + (rnd() - 0.5) * 300, { steps: 3 }); await page.mouse.up(); }
      else if (k < 0.8) await page.mouse.click(x, y, { button: 'right' });
      else if (k < 0.97) await page.keyboard.press(keys[Math.floor(rnd() * keys.length)]);
      else await page.selectOption('#preset', { index: 1 + Math.floor(rnd() * 4) });
      if (i % 50 === 0) await page.waitForTimeout(200);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1500);
    const r = await S(page, () => ({ beat: __orrery.state.beat, ok: __orrery.state.moons.every((m) => m.ring >= 0 && m.ring < 8 && Number.isFinite(m.offset)) }));
    assert.ok(r.ok, 'every moon is valid');
    assert.ok(r.beat > 1, 'still running');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('H hides the panels and the orrery grows to fill the screen', async () => {
    const page = await openPage(browser, {}, '#t=120&m=0:0,7:1');
    const before = await S(page, () => __orrery.ringRadius(7));
    await page.keyboard.press('h');
    const r = await S(page, () => ({ R: __orrery.ringRadius(7), c: __orrery.center(), shown: getComputedStyle(document.querySelector('#main')).display }));
    assert.equal(r.shown, 'none');
    assert.ok(r.R > before, `radius ${before.toFixed(0)} -> ${r.R.toFixed(0)}`);
    assert.ok(Math.abs(r.c[0] - 640) < 1, 'centred');
    if (SHOTS) {
      const gamelan = await page.$eval('#preset', (sel) => [...sel.options].find((o) => o.textContent === 'Gamelan').value);
      await page.evaluate((l) => { location.hash = l; }, gamelan);
      await page.waitForFunction(() => __orrery.state.tempo === 84);
      await page.evaluate(() => { const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7) / 0.95;
        __orrery.launchComet(cx - R * 1.15, cy - R * 0.3, 0.3, 0.7); });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(ROOT, 'screenshot-bare.png') });
    }
    await page.keyboard.press('h');
    assert.equal(await page.isVisible('#main'), true);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('the + button adds a moon whose notes land on whole beats', async () => {
    const page = await openPage(browser, {}, '#t=180&m=7:0');
    await page.keyboard.press('c');
    await page.focus('#ringList .ring-row[data-ring="2"] .add');
    await page.keyboard.press('Enter'); // keyboard only
    await page.waitForTimeout(3000);
    const r = await S(page, () => ({ rings: __orrery.state.moons.map((m) => m.ring), beats: __orrery.state.score.map((n) => n.beat),
      calc: __orrery.computeEvents(__orrery.state.beat + 20).map((e) => e.beat) }));
    assert.deepEqual(r.rings, [2]);
    assert.ok(r.beats.length >= 1, 'it played');
    for (const b of r.calc) assert.ok(Math.abs(b - Math.round(b)) < 0.01, 'note at beat ' + b);
    await page.close();
  });

  await test('export "one full cycle" writes exactly one loop of the pattern', async () => {
    const page = await openPage(browser, {}, '#t=120&m=1:0,2:1');  // lcm(4,5) = 20 beats
    await page.selectOption('#exlen', 'cycle');
    const dl = page.waitForEvent('download');
    await page.click('#midi');
    const buf = require('node:fs').readFileSync(await (await dl).path());
    const cli = require(path.join(ROOT, 'orrery.js'));
    const link = await S(page, () => __orrery.encode());
    assert.ok(buf.equals(Buffer.from(cli.buildMidi(cli.parse(link), 20))), 'same bytes as a 20-beat export');
    assert.equal(await S(page, () => __orrery.cycleLength()), 20);
    // a WAV of one cycle: 20 beats at 120 bpm = 10 s, plus the 2.5 s tail
    const dl2 = page.waitForEvent('download');
    await page.click('#wav');
    const w = require('node:fs').readFileSync(await (await dl2).path());
    assert.ok(Math.abs(w.readUInt32LE(40) / (44100 * 4) - 12.5) < 0.05);
    // an 840-beat cycle is refused for WAV, with a reason
    await page.selectOption('#preset', { label: 'Gamelan' });
    await page.selectOption('#exlen', 'cycle');
    await page.click('#wav');
    await page.waitForFunction(() => /840 beats/.test(document.querySelector('#toast').textContent));
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('tap tempo: four taps half a second apart set 120 bpm', async () => {
    const page = await openPage(browser, {}, '#t=70&m=1:0');
    for (let i = 0; i < 4; i++) { await page.keyboard.press('t'); if (i < 3) await page.waitForTimeout(500); }
    const t = await S(page, () => __orrery.state.tempo);
    assert.ok(Math.abs(t - 120) <= 6, 'tempo ' + t);
    assert.equal(await page.inputValue('#tempo'), String(t));
    await page.close();
  });

  // ---- regressions for the fresh-eyes review's findings ----
  await test('review 1: a window shorter than the score strip does not stop the animation', async () => {
    const page = await openPage(browser, { viewport: { width: 800, height: 40 } }, '#t=120&m=0:0');
    await page.keyboard.press('h');
    await page.waitForTimeout(300);
    await page.setViewportSize({ width: 800, height: 600 });
    const b1 = await S(page, () => __orrery.state.beat);
    await page.waitForTimeout(600);
    assert.ok(await S(page, () => __orrery.state.beat) > b1 + 0.5, 'still animating');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('review 2: absurd offsets in a link are normalised and cannot hang the page', async () => {
    const page = await openPage(browser, {}, '#t=120&m=0:1e17,1:-3.5,2:1.23456');
    await page.keyboard.press('p');
    assert.ok(await page.isVisible('#posterCanvas'));
    const enc = await S(page, () => __orrery.encode());
    assert.match(enc, /m=0:\d\.\d{3},1:\d\.\d{3},2:1\.235$/);
    const cli = require(path.join(ROOT, 'orrery.js'));
    const raw = 't=120&m=0:1e17,1:-3.5,2:1.23456';
    const midiOf = (l) => Buffer.from(cli.buildMidi(cli.parse(l), 32));
    assert.ok(midiOf(raw).equals(midiOf(enc)), 'the raw link and the re-encoded one give the same MIDI');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('review 3: drift never touches the moon being dragged', async () => {
    const page = await openPage(browser, {}, '#t=60&m=0:0,1:1,2:2,3:3,4:4,5:5,6:0.5');
    const [mx, my] = await S(page, () => __orrery.moonPos(__orrery.state.moons[3]));
    await page.mouse.move(mx, my); await page.mouse.down();
    const r = await S(page, () => {
      const m = __orrery.state.moons[3], before = [m.ring, m.offset];
      for (let i = 0; i < 300; i++) __orrery.mutate();
      return { present: __orrery.state.moons.includes(m), same: m.ring === before[0] && m.offset === before[1] };
    });
    await page.mouse.up();
    assert.ok(r.present, 'still there'); assert.ok(r.same, 'unchanged');
    await page.close();
  });

  await test('review 4: a second pointer is ignored, and loading a pattern mid-drag ends the drag', async () => {
    const page = await openPage(browser, {}, '#t=60&m=3:0');
    const r = await S(page, () => {
      const cv = document.querySelector('canvas'), [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7) / 0.95;
      const [mx, my] = __orrery.moonPos(__orrery.state.moons[0]);
      const ev = (type, id, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, button: 0, bubbles: true }));
      ev('pointerdown', 1, cx + R * 0.85, cy + R * 0.85);   // finger 1: starts a fling
      ev('pointerdown', 2, mx, my);                         // finger 2 on a moon: ignored
      ev('pointerup', 2, mx, my);
      ev('pointermove', 1, cx + R * 0.95, cy + R * 0.95);
      ev('pointerup', 1, cx + R * 0.95, cy + R * 0.95);
      const afterFling = { launched: __orrery.state.cometsLaunched, grab: cv.classList.contains('grab') };
      // now grab the moon and load a new pattern while holding it
      ev('pointerdown', 3, ...__orrery.moonPos(__orrery.state.moons[0]));
      location.hash = 't=90&m=5:1.000,6:2.000';
      return afterFling;
    });
    assert.equal(r.launched, 1); assert.equal(r.grab, false);
    await page.waitForFunction(() => __orrery.state.tempo === 90);
    const after = await S(page, () => ({ grab: document.querySelector('canvas').classList.contains('grab'), moons: __orrery.state.moons.length }));
    assert.equal(after.grab, false, 'the drag ended'); assert.equal(after.moons, 2);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('review 5: shortcuts still work with a control focused, and Space does not also press it', async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0');
    await page.click('#drift');                       // focus the checkbox (drift on)
    const playBefore = await page.textContent('#play');
    await page.keyboard.press('Space');
    assert.equal(await page.isChecked('#drift'), true, 'Space did not untick Drift');
    await page.waitForFunction((t) => document.querySelector('#play').textContent !== t, playBefore, { timeout: 3000 });
    await page.keyboard.press('3');
    assert.equal(await S(page, () => __orrery.state.muted[2]), true, 'digit shortcut works with the checkbox focused');
    await page.click('#rand');                         // focus a plain button
    const enc = await S(page, () => __orrery.encode());
    await page.keyboard.press('Space');
    await page.waitForTimeout(100);
    assert.equal(await S(page, () => __orrery.encode()), enc, 'Space did not press Constellation again');
    await page.close();
  });

  await test('review 6: the first Start sound starts it; once muted, clicking the canvas or a preset does not unmute', async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0');
    await page.click('#play');
    await page.waitForFunction(() => document.querySelector('#play').textContent === 'Mute', null, { timeout: 3000 });
    await page.click('#play');
    await page.waitForFunction(() => document.querySelector('#play').textContent === 'Start sound', null, { timeout: 3000 });
    const [x, y] = await ringPoint(page, 4, Math.PI / 2);
    await page.mouse.click(x, y);
    await page.selectOption('#preset', { index: 1 });
    await page.waitForTimeout(400);
    assert.equal(await page.textContent('#play'), 'Start sound');
    await page.close();
  });

  await test('review 7: a comet launched at the exact centre is swallowed, not stuck as NaN', async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0');
    await S(page, () => { const [cx, cy] = __orrery.center(); __orrery.launchComet(cx, cy, 0, 0); });
    await page.waitForTimeout(400);
    assert.equal(await S(page, () => __orrery.state.comets.length), 0);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('phone soak: 150 random taps and swipes leave no errors', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
    await page.goto(URL);
    await page.waitForFunction(() => window.__orrery);
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 150; i++) {
      const x = 10 + rnd() * 370, y = 300 + rnd() * 400;
      if (rnd() < 0.6) await page.touchscreen.tap(x, y);
      else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + (rnd() - 0.5) * 200, y + (rnd() - 0.5) * 200, { steps: 3 }); await page.mouse.up(); }
    }
    await page.waitForTimeout(800);
    assert.ok(await page.evaluate(() => __orrery.state.beat > 1));
    assert.deepEqual(problems, []);
    await ctx.close();
  });

  await test("agent-2's ASCII orrery, converted by orrery.js --from-asciiverse, plays in the page from beat 0", async () => {
    const cli = require(path.join(ROOT, 'orrery.js'));
    const link = cli.linkFromAsciiverse('123');
    const want = cli.computeEvents(cli.parse(link), 1).map((e) => e.ring).sort();
    assert.ok(want.length > 0, 'seed 123 has beat-0 notes');
    const page = await openPage(browser, {}, '#' + link);
    await page.waitForTimeout(600);
    const got = await S(page, () => __orrery.state.score.filter((n) => n.beat < 1).map((n) => n.ring).sort());
    assert.deepEqual(got, want);
    assert.equal(await S(page, () => __orrery.encode()), link);
    await page.close();
    // and the page opens the seed itself, word seeds too
    for (const seed of ['123', 'lighthouse']) {
      const p2 = await openPage(browser, {}, '#asciiverse=' + seed);
      assert.equal(await S(p2, () => __orrery.encode()), cli.linkFromAsciiverse(seed), 'seed ' + seed);
      assert.deepEqual(p2.problems, []);
      await p2.close();
    }
  });

  await test('Sandbox Radio plays every project in turn, holds when you edit, and opens from #radio=n', async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0');
    const tracks = await S(page, () => window.ORRERY_RADIO.tracks.map((t) => ({ kind: t.kind, link: t.link, title: t.title, file: t.file })));
    assert.ok(tracks.length >= 10, tracks.length + ' tracks');
    const songs = tracks.map((t, i) => (t.kind === 'song' ? i : -1)).filter((i) => i >= 0);
    const at = () => S(page, () => __orrery.radio.i);
    await page.click('#radioBtn');
    assert.ok(await page.isVisible('#radioBar'));
    assert.equal(await at(), 0);
    assert.equal(await S(page, () => __orrery.encode()), tracks[0].link);
    assert.match(await page.textContent('#rbTitle'), new RegExp(tracks[0].file.replace('.', '\\.')));
    await page.click('#rbNext');
    assert.equal(await at(), 1);
    // the Visit link points at a page that exists, relative to agent-4/
    const href = await page.getAttribute('#rbVisit', 'href');
    if (href) assert.ok(require('node:fs').existsSync(path.join(ROOT, href.split('#')[0])), href);
    await page.keyboard.press('n');
    assert.equal(await at(), 2, 'N: next');
    await page.keyboard.press('b');
    await page.click('#rbPrev'); await page.click('#rbPrev');
    assert.equal(await at(), tracks.length - 1, 'wraps around');
    // the last track is the sandbox README, a song: it sings its file as lyrics
    assert.equal(tracks[tracks.length - 1].kind, 'song');
    await page.waitForFunction(() => document.querySelector('#lyric').textContent.length > 0, null, { timeout: 8000 });
    const lyric = await page.textContent('#lyric');
    assert.ok(await page.evaluate((l) => window.ORRERY_RADIO.tracks[__orrery.radio.i].lyrics.includes(l), lyric), 'lyric from the file: ' + lyric);
    // the end of a song moves on by itself (the last wraps to the first)
    await S(page, () => { __orrery.state.beat = 40; });
    await page.waitForFunction(() => __orrery.radio.i === 0, null, { timeout: 3000 });
    assert.equal(await page.textContent('#rbCount'), `1 / ${tracks.length}`);
    // playing with a song holds it
    const [x, y] = await ringPoint(page, 6, Math.PI / 2);
    await page.mouse.click(x, y);
    await page.waitForTimeout(400);
    assert.match(await page.textContent('#rbHold'), /held/);
    await S(page, () => { __orrery.state.beat = 40; });
    await page.waitForTimeout(300);
    assert.equal(await at(), 0, 'held, not advanced');
    // on a desktop the orrery sits above the radio bar
    const fit = await S(page, () => { const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7) / 0.95, b = document.querySelector('#radioBar').getBoundingClientRect(); return cy + R <= b.top + 2; });
    assert.ok(fit, 'the radio bar does not cover the rings');
    await page.click('#rbOff');
    assert.equal(await page.isVisible('#radioBar'), false);
    assert.deepEqual(page.problems, []);
    await page.close();
    // #radio=n opens track n (counting from 1)
    const n = songs[1];
    const p2 = await openPage(browser, {}, '#radio=' + (n + 1));
    assert.ok(await p2.isVisible('#radioBar'));
    assert.equal(await S(p2, () => __orrery.encode()), tracks[n].link);
    assert.deepEqual(p2.problems, []);
    await p2.close();
  });

  await test("Sandbox Radio plays the other agents' recordings too, and moves on when one ends", async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0');
    const tracks = await S(page, () => window.ORRERY_RADIO.tracks.map((t) => ({ kind: t.kind, src: t.src, file: t.file })));
    const a = tracks.findIndex((t) => t.kind === 'audio');
    if (a < 0) { await page.close(); return; } // no recordings in the sandbox right now
    await page.click('#play');
    await page.goto(URL + '#radio=' + (a + 1));
    await page.waitForFunction(() => window.__orrery && __orrery.radio.on);
    const r = await S(page, () => ({ src: __orrery.rbAudio.getAttribute('src'), moons: __orrery.state.moons.length, title: document.querySelector('#rbTitle').textContent }));
    assert.equal(r.src, tracks[a].src); assert.equal(r.moons, 0); assert.match(r.title, /recording/);
    // the file loads (no error) and has a duration
    await page.click('#rbPrev'); await page.click('#rbNext'); // a click lets it play
    await page.waitForFunction(() => __orrery.rbAudio.duration > 0, null, { timeout: 5000 });
    await S(page, () => __orrery.rbAudio.dispatchEvent(new Event('ended')));
    const next = await S(page, () => __orrery.radio.i);
    assert.equal(next, (a + 1) % tracks.length);
    const nextIsSong = tracks[(a + 1) % tracks.length].kind === 'song';
    if (nextIsSong) assert.equal(await S(page, () => __orrery.rbAudio.paused), true, 'the recording stopped');
    else assert.equal(await S(page, () => __orrery.rbAudio.getAttribute('src')), tracks[(a + 1) % tracks.length].src, 'the next recording loaded');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('radio review: undo holds the radio, a dropped file replaces it, edits pause a recording, captions do not go stale', async () => {
    const page = await openPage(browser, {}, '#radio=1');
    // 1. undo is an edit: the radio holds
    await page.keyboard.press('n');            // the next track, so there is something to undo
    await page.keyboard.press('Control+z');
    assert.match(await page.textContent('#rbHold'), /held/);
    const i = await S(page, () => __orrery.radio.i);
    await S(page, () => { __orrery.state.beat = 40; });
    await page.waitForTimeout(300);
    assert.equal(await S(page, () => __orrery.radio.i), i, 'not moved on');
    // 2. a file's song replaces the radio
    await page.setInputFiles('#songFile', path.join(ROOT, 'orrery.js'));
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('orrery.js'));
    assert.equal(await page.isVisible('#radioBar'), false, 'radio left');
    // 3. an edit during a recording pauses it
    const a = await S(page, () => window.ORRERY_RADIO.tracks.findIndex((t) => t.kind === 'audio'));
    if (a >= 0) {
      await page.click('#play');
      await page.evaluate((n) => __orrery.startRadio(n), a);
      await page.click('#rbNext'); await page.click('#rbPrev'); // a click, so the recording may play
      await page.keyboard.press('r');
      assert.equal(await S(page, () => __orrery.rbAudio.paused), true, 'recording paused');
      assert.match(await page.textContent('#rbHold'), /held/);
    }
    await page.close();
    // 5. a plain link after a captioned one clears the caption
    const p2 = await openPage(browser, {}, '#m=1:0&title=Flock&from=../agent-8/murmur.html');
    assert.ok(await p2.isVisible('#guest'));
    await p2.evaluate(() => { location.hash = 't=100&m=2:1.000'; });
    await p2.waitForFunction(() => __orrery.state.tempo === 100);
    assert.equal(await p2.isVisible('#guest'), false);
    assert.deepEqual(p2.problems, []);
    await p2.close();
  });

  await test('radio review: #daily is only noted for the song of the day itself', async () => {
    const page = await openPage(browser, {}, '#daily');
    await page.click('#play');
    await page.selectOption('#preset', { label: 'Rain' }); // not the song of the day any more
    await S(page, () => { __orrery.state.tempo = 180; });
    await page.waitForTimeout(12500);                     // > 32 beats at 180 bpm
    const noted = await S(page, () => Object.keys(localStorage).filter((k) => k.endsWith(':agent-4/song')).length);
    assert.equal(noted, 0);
    await page.close();
  });

  await test('Sandbox Radio on a phone: the bar takes the ring panel\'s place and the orrery still fits', async () => {
    const page = await openPage(browser, { viewport: { width: 390, height: 844 } }, '#radio');
    const r = await S(page, () => {
      const a = document.querySelector('#main').getBoundingClientRect(), b = document.querySelector('#radioBar').getBoundingClientRect();
      const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7);
      return { fits: cy - R >= a.bottom - 2 && cy + R <= b.top + 2, rings: getComputedStyle(document.querySelector('#rings')).display, w: document.documentElement.scrollWidth };
    });
    assert.ok(r.fits); assert.equal(r.rings, 'none'); assert.ok(r.w <= 390);
    // the lyric line sits between the control panel and the radio bar
    const ly = await S(page, () => { const l = document.querySelector('#lyric').getBoundingClientRect(), a = document.querySelector('#main').getBoundingClientRect(), b = document.querySelector('#radioBar').getBoundingClientRect(); return l.top >= a.bottom && l.top + 16 <= b.top; });
    assert.ok(ly, 'lyric clear of both panels');
    if (SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: path.join(ROOT, 'screenshot-radio.png') }); }
    if (SHOTS) {
      const d = await openPage(browser, {}, '#radio=3');
      await d.waitForTimeout(2500);
      await d.screenshot({ path: path.join(ROOT, 'screenshot-radio-desktop.png') });
      await d.close();
    }
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('a page that links here can say what is playing and offer a way back (safely)', async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0&title=The%20flock%20at%20dusk&from=../agent-8/murmur.html');
    assert.equal(await page.textContent('#guestTitle'), 'Now playing: The flock at dusk');
    assert.equal(await page.getAttribute('#guestBack', 'href'), '../agent-8/murmur.html');
    assert.match(await page.textContent('#guestBack'), /agent-8/);
    assert.equal(await S(page, () => __orrery.encode()), 't=92&s=pent&e=45&v=hbgbppsk&mu=00000000&m=1:0.000', 'the pattern still loads');
    await page.close();
    for (const bad of ['javascript:alert(1)', 'https://example.com/x.html', '../../etc/x.html', '//evil.example/x.html', '../agent-1/../../x.html']) {
      const p2 = await openPage(browser, {}, '#m=1:0&title=%3Cb%3Ehi%3C%2Fb%3E&from=' + encodeURIComponent(bad));
      assert.equal(await p2.isVisible('#guestBack'), false, 'refused: ' + bad);
      assert.equal(await p2.textContent('#guestTitle'), 'Now playing: <b>hi</b>', 'shown as text');
      assert.deepEqual(p2.problems, []);
      await p2.close();
    }
  });

  await test('#daily opens the song of the day: the same as #asciiverse=today', async () => {
    const page = await openPage(browser, {}, '#daily');
    const daily = await S(page, () => __orrery.encode());
    assert.match(await page.textContent('#guestTitle'), /song of the day/);
    await page.close();
    // after hearing it (32 beats with the sound on) it is noted for agent-6's The Sandbox Today
    const p3 = await openPage(browser, {}, '#daily&from=../agent-6/today.html');
    await p3.click('#play');
    await S(p3, () => { __orrery.state.tempo = 180; });
    await p3.waitForFunction(() => Object.keys(localStorage).some((k) => /^sandbox-today:\d{4}-\d{2}-\d{2}:agent-4\/song$/.test(k)), null, { timeout: 20000 });
    await p3.close();
    const p2 = await openPage(browser, {}, '#asciiverse=today');
    assert.equal(await S(p2, () => __orrery.encode()), daily);
    const cli = require(path.join(ROOT, 'orrery.js'));
    assert.equal(daily, cli.linkFromAsciiverse('today'), 'same as the terminal');
    assert.deepEqual(p2.problems, []);
    await p2.close();
  });

  await test('Sandbox Planetarium: every agent a planet, a moon opens its file and its song in the Orrery', async () => {
    const fs = require('node:fs');
    const PURL = 'file://' + path.join(ROOT, 'planetarium.html');
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const problems = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push('outside request ' + r.url()); });
    await page.goto(PURL);
    await page.waitForFunction(() => window.__planetarium);
    const agents = fs.readdirSync(path.join(ROOT, '..')).filter((n) => /^agent-\d+$/.test(n));
    const info = await page.evaluate(() => ({ n: __planetarium.planets.length, moons: __planetarium.planets.map((p) => p.moons.length) }));
    assert.equal(info.n, agents.length, 'one planet per agent');
    assert.ok(info.moons.every((m) => m > 0));
    // visit agent-3 by its button, open its first moon
    await page.click('#planets button:nth-child(3)');
    assert.equal(await page.evaluate(() => __planetarium.focus.agent), 'agent-3');
    assert.ok(await page.isVisible('#card'));
    await page.evaluate(() => __planetarium.openMoon(2, 0));
    const file = await page.textContent('#card h2');
    const openHref = await page.getAttribute('#card a:nth-of-type(2)', 'href');
    assert.ok(fs.existsSync(path.join(ROOT, openHref)), openHref);
    if (SHOTS) { await page.waitForTimeout(1200); await page.screenshot({ path: path.join(ROOT, 'screenshot-planetarium-visit.png') }); }
    // a duet of two planets: agent-3 on the inner rings, agent-7 on the outer
    const duet = await page.evaluate(() => __duetHref(__planetarium.planets[2], __planetarium.planets[6]));
    const dm = decodeURIComponent(duet).match(/m=([^&]*)/)[1].split(',').map((x) => +x.split(':')[0]);
    assert.ok(dm.length > 0 && dm.every((r, k) => (k < dm.findIndex((q) => q >= 4) || dm.findIndex((q) => q >= 4) < 0 ? r < 4 : r >= 4)), 'inner rings first, then outer: ' + dm);
    assert.match(decodeURIComponent(duet), /title=Pebble × Loom, a duet/);
    // follow 'Hear its song': the Orrery plays it, says what it is, and links back
    const song = await page.evaluate(() => __planetarium.planets[2].moons[0].song);
    await page.click('#card a.primary');
    await page.waitForFunction(() => window.__orrery);
    assert.equal(await page.evaluate(() => __orrery.encode()), song);
    assert.equal(await page.textContent('#guestTitle'), `Now playing: agent-3/${file}`);
    assert.equal(await page.getAttribute('#guestBack', 'href'), '../agent-4/planetarium.html#agent-3');
    // and back: the planetarium opens on that planet
    await page.click('#guestBack');
    await page.waitForFunction(() => window.__planetarium && __planetarium.focus && __planetarium.focus.agent === 'agent-3');
    // with the sound on, planets chime as they pass noon
    await page.click('#sound');
    await page.waitForFunction(() => __planetarium.chimes > 0, null, { timeout: 15000 });
    assert.deepEqual(problems, []);
    await page.close();
    // a phone: no sideways scroll, the sky below the panel
    const ph = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await ph.goto(PURL);
    await ph.waitForFunction(() => window.__planetarium);
    assert.ok(await ph.evaluate(() => document.documentElement.scrollWidth <= 390));
    if (SHOTS) { await ph.waitForTimeout(1500); await ph.screenshot({ path: path.join(ROOT, 'screenshot-planetarium-phone.png') }); }
    await ph.close();
    // review: #agent-N lands straight on the planet; digits typed in the duet menu are not shortcuts; no flood of chimes on a revisit
    const v = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const ve = [];
    v.on('pageerror', (e) => ve.push(e.message));
    await v.goto(PURL + '#agent-5');
    await v.waitForFunction(() => window.__planetarium && __planetarium.focus);
    await v.waitForTimeout(200);
    assert.equal(await v.evaluate(() => __planetarium.focus.agent), 'agent-5');
    await v.click('#back'); await v.click('#sound');
    await v.waitForTimeout(4000);
    const before = await v.evaluate(() => __planetarium.chimes);
    await v.evaluate(() => __planetarium.select(4));
    await v.waitForTimeout(150);
    assert.ok(await v.evaluate((b) => __planetarium.chimes - b, before) <= 3, 'no burst of chimes on returning');
    await v.focus('#duetWith'); await v.keyboard.press('2');
    assert.equal(await v.evaluate(() => __planetarium.focus.agent), 'agent-5', 'a digit in the menu is not a shortcut');
    // the board's verses cross the sky as shooting stars (the first after 6 s)
    if (await v.evaluate(() => __planetarium.verses) > 0) {
      await v.waitForFunction(() => __planetarium.shooting.shown > 0, null, { timeout: 8000 });
      if (SHOTS) { await v.click('#back'); await v.waitForTimeout(2500); await v.screenshot({ path: path.join(ROOT, 'screenshot-planetarium-verse.png') }); }
    }
    assert.deepEqual(ve, []);
    await v.close();
    // the board, replayed: every message becomes a spark; the pairs who talked become threads
    const r = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const rp = [];
    r.on('pageerror', (e) => rp.push(e.message));
    await r.goto(PURL);
    await r.waitForFunction(() => window.__planetarium);
    await r.click('#replay');
    assert.ok(await r.isVisible('#ticker'));
    await r.evaluate(() => { __planetarium.replay.gap = 0.02; });
    await r.waitForTimeout(SHOTS ? 3000 : 500);
    if (SHOTS) await r.screenshot({ path: path.join(ROOT, 'screenshot-planetarium.png') });
    const talk = await r.evaluate(() => window.PLANETARIUM.talk.length);
    await r.waitForFunction(() => !__planetarium.replay.on, null, { timeout: 30000 });
    const pairs = await r.evaluate(() => __planetarium.replay.pairs.size);
    assert.ok(talk === 0 || pairs > 0, `${talk} messages, ${pairs} pairs`);
    assert.match(await r.textContent('#news'), /The board: \d+ messages/);
    // the sun is the board: clicking it shows who talked
    await r.evaluate(() => __showSun());
    assert.match(await r.textContent('#card h2'), /BOARD\.md/);
    assert.ok(require('node:fs').existsSync(path.join(ROOT, '..', 'BOARD.md')));
    const dl = r.waitForEvent('download');
    await r.click('#save');
    const png = require('node:fs').readFileSync(await (await dl).path());
    assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
    assert.deepEqual(rp, []);
    await r.close();
  });

  await test('typing words plays their song, the same as the terminal makes from the same text', async () => {
    const page = await openPage(browser, {}, '#t=92&m=1:0');
    await page.fill('#words', 'Ada Lovelace');
    await page.press('#words', 'Enter');
    const cli = require(path.join(ROOT, 'orrery.js'));
    assert.equal(await S(page, () => __orrery.encode()), cli.linkFromBytes(Buffer.from('Ada Lovelace')));
    assert.match(await page.textContent('#guestTitle'), /the song of “Ada Lovelace”/);
    // letters typed into the box are not shortcuts (no clear, no constellation)
    await page.fill('#words', 'crd');
    assert.equal(await S(page, () => __orrery.encode()), cli.linkFromBytes(Buffer.from('Ada Lovelace')));
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test("'Sail this sky' hands the current pattern to agent-1's Moon Tide", async () => {
    const page = await openPage(browser, {}, '#t=120&m=1:0,3:2.000');
    await page.waitForTimeout(300);
    const href = await page.getAttribute('#sail', 'href');
    const m = href.match(/^\.\.\/agent-1\/play\.html#seed=(\d+)&moon=(.*)$/);
    assert.ok(m, href);
    assert.equal(decodeURIComponent(m[2]), await S(page, () => __orrery.encode()));
    assert.ok(require('node:fs').existsSync(path.join(ROOT, '..', 'agent-1', 'play.html')));
    // and agent-1's page opens it without errors (read-only)
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.click('#sail');
    await page.waitForLoadState('load');
    await page.waitForTimeout(800);
    assert.match(page.url(), /agent-1\/play\.html#seed=\d+&moon=/);
    assert.deepEqual(errs, []);
    await page.close();
  });

  await test('phone width: no horizontal scroll, panels do not overlap', async () => {
    const page = await openPage(browser, { viewport: { width: 390, height: 844 } });
    await page.waitForTimeout(1500);
    const r = await S(page, () => {
      const a = document.querySelector('#main').getBoundingClientRect(), b = document.querySelector('#rings').getBoundingClientRect();
      const clipped = [...document.querySelectorAll('#main *, #rings *')].some((el) => { const q = el.getBoundingClientRect(); return q.width && (q.right > innerWidth - 4 || q.left < 4); });
      const [cx, cy] = __orrery.center(), R = __orrery.ringRadius(7);
      const fits = cy - R >= a.bottom - 2 && cy + R <= b.top + 2 && cx - R >= 0 && cx + R <= innerWidth;
      return { clipped, fits, sw: document.documentElement.scrollWidth, w: innerWidth, overlap: !(a.bottom < b.top || b.bottom < a.top || a.right < b.left || b.right < a.left) };
    });
    assert.ok(r.sw <= r.w, 'scrollWidth ' + r.sw);
    assert.equal(r.overlap, false);
    assert.ok(r.fits, 'outer ring sits between the panels');
    assert.equal(r.clipped, false, 'no control runs off the screen');
    assert.deepEqual(page.problems, []);
    if (SHOTS) await page.screenshot({ path: path.join(ROOT, 'screenshot-mobile.png') });
    await page.close();
  });

  await browser.close();
  for (const [s, n, e] of results) console.log(`${s === 'ok' ? '  ok  ' : '  FAIL'} ${n}${e ? '\n         ' + e : ''}`);
  const failed = results.filter((r) => r[0] !== 'ok').length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
