#!/usr/bin/env node
// Browser checks for index.html in headless Chromium. Run: PLAYWRIGHT_PATH=<playwright folder> node numbers/check-page.js [--shots]
// (or plain `node`, when require('playwright') resolves). Temporary browser files stay in numbers/.tmp-browser and are removed.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ROOT = __dirname;
const SCRATCH = path.join(ROOT, '.tmp-browser');
fs.mkdirSync(SCRATCH, { recursive: true });
process.env.TMPDIR = process.env.TMP = process.env.TEMP = SCRATCH;
process.on('exit', () => { try { fs.rmSync(SCRATCH, { recursive: true, force: true }); } catch (_) {} });
function loadPlaywright() {
  for (const t of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { return require(t); } catch (_) {} }
  console.error('Playwright not found: set PLAYWRIGHT_PATH to an installed playwright package folder.'); process.exit(2);
}
const { chromium } = loadPlaywright();
const N = require(path.join(ROOT, 'numbers.js'));
const URL = 'file://' + path.join(ROOT, 'index.html');
const SHOTS = process.argv.includes('--shots');
const results = [];
async function test(name, fn) {
  try { await fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, String(e.message).split('\n')[0]]); }
}
async function open(browser, hash = '', viewport = { width: 1280, height: 860 }) {
  const page = await browser.newPage({ viewport });
  page.problems = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) page.problems.push(m.text()); });
  page.on('pageerror', (e) => page.problems.push(e.message));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) page.problems.push('outside request: ' + r.url()); });
  await page.goto(URL + hash);
  await page.waitForFunction(() => window.__numbers);
  return page;
}

(async () => {
  const browser = await chromium.launch();

  await test('loads with no errors or outside requests, and shows every checked claim word for word', async () => {
    const page = await open(browser);
    const shown = await page.$$eval('.claim[data-claim] p', (ps) => ps.map((p) => p.textContent));
    assert.deepEqual(shown, N.CLAIMS.map((c) => c.text));
    assert.equal(await page.$$eval('.claim[data-claim] .checked', (x) => x.length), N.CLAIMS.length);
    assert.deepEqual(await page.$$eval('#how p.howp', (ps) => ps.map((p) => p.textContent)), N.HOW.map((h) => h.text));
    assert.deepEqual(page.problems, []);
    if (SHOTS) { await page.goto(URL + '#840'); await page.waitForTimeout(600); await page.screenshot({ path: path.join(ROOT, 'screenshot-840.png') }); }
    await page.close();
  });

  await test('each number shows its divisors, factors and kind, as numbers.js computes them', async () => {
    const page = await open(browser);
    for (const [m, kinds] of [[12, []], [13, ['prime']], [36, ['square (6 × 6)']], [28, ['perfect']], [840, ['highly composite']], [1, ['neither prime nor composite', 'square (1 × 1)', 'highly composite']]]) {
      await page.evaluate((x) => __numbers.go(x), m);
      const r = await page.evaluate(() => ({ divs: [...document.querySelectorAll('#divs button')].map((b) => +b.textContent),
        tags: [...document.querySelectorAll('#tags .tag')].map((t) => t.textContent), big: document.querySelector('#big').textContent, f: document.querySelector('#factors').textContent }));
      assert.deepEqual(r.divs, N.divisors(m).slice(0, 120), `divisors of ${m}`);
      for (const k of kinds) assert.ok(r.tags.includes(k), `${m} is tagged ${k}: ${r.tags}`);
      if (!N.isPrime(m) && m > 1) assert.equal(r.f, '= ' + N.factorText(m));
      assert.equal(r.big, m.toLocaleString('en'));
      const heard = await page.$$eval('#sound li', (li) => li.map((x) => x.textContent));
      assert.deepEqual(heard, N.describeSound(m).slice(0, 60), `what you hear for ${m}`);
    }
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test("each claim's 'Show' button goes to its example", async () => {
    const page = await open(browser);
    const n = await page.$$eval('.claim[data-claim] .go button', (bs) => bs.length);
    for (let i = 0; i < n; i++) {
      const label = await page.$$eval('.claim[data-claim] .go button', (bs, k) => bs[k].textContent, i);
      await page.$$eval('.claim[data-claim] .go button', (bs, k) => bs[k].click(), i);
      assert.equal(await page.evaluate(() => __numbers.n), +label.replace('Show ', ''));
    }
    await page.close();
  });

  await test('playing books one voice per divisor: d ticks d times in a bar, and the page counts on in step', async () => {
    const page = await open(browser, '#11');
    await page.fill('#bar', '0.8'); await page.dispatchEvent('#bar', 'input');
    await page.click('#play');
    await page.waitForTimeout(300);
    // the bar for 12 is booked within a bar of starting: its ticks are d per divisor
    await page.waitForFunction(() => __numbers.scheduled.some((s) => s[2] === 12), null, { timeout: 3000 });
    const booked12 = await page.evaluate(() => __numbers.scheduled.filter((s) => s[2] === 12).map((s) => s[1]));
    const want = N.voices(12).filter((v) => v.ticks).flatMap((v) => Array(v.ticks).fill(v.d)).concat([1]);
    assert.deepEqual(booked12.sort((a, b) => a - b), want.sort((a, b) => a - b));
    // after a few bars the page shows a bigger number, and never one ahead of the sound
    await page.waitForFunction(() => __numbers.n >= 13, null, { timeout: 5000 });
    assert.ok(await page.evaluate(() => __numbers.pulse && __numbers.pulse.color === '255,143,177'), 'reaching the prime 13 rang the pink ring');
    const ok = await page.evaluate(() => __numbers.shows.every((s, i, a) => i === 0 || s[0] > a[i - 1][0]));
    assert.ok(ok, 'bars are queued in time order');
    // stepping while playing: the very next bar is the new number
    await page.evaluate(() => __numbers.go(50));
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => __numbers.shows.length ? __numbers.shows[0][1] : __numbers.n), 50);
    // pause really stops: nothing stays booked
    await page.click('#play');
    assert.equal(await page.evaluate(() => __numbers.playing), false);
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => __numbers.buses), 0, 'no booked bars left after pause');
    assert.equal(await page.evaluate(() => __numbers.scheduled.length), 0);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('review fixes: slider arrows do not change the number; the landscape reaches 100000; every check says its range', async () => {
    const page = await open(browser, '#20');
    await page.focus('#bar'); await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => __numbers.n), 20);
    await page.evaluate(() => __numbers.go(100000));
    assert.equal(await page.evaluate(() => __numbers.landTo), 100000);
    const labels = await page.$$eval('.checked', (xs) => xs.map((x) => x.textContent));
    assert.deepEqual(labels, [...N.HOW, ...N.CLAIMS].map((c) => `✓ checked for ${c.checked}`));
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('play modes: primes with rests sounds only the primes (the others are silent bars); this number again stays put', async () => {
    const page = await open(browser, '#13');
    await page.selectOption('#mode', 'prime');
    await page.fill('#bar', '0.8'); await page.dispatchEvent('#bar', 'input');
    await page.click('#play');
    await page.waitForFunction(() => __numbers.n >= 19, null, { timeout: 8000 });
    const booked = await page.evaluate(() => [...new Set(__numbers.scheduled.map((s) => s[2]))]);
    assert.ok(booked.length > 0 && booked.every((m) => N.isPrime(m)), 'only primes booked: ' + booked);
    await page.click('#play');
    await page.selectOption('#mode', 'stay');
    await page.evaluate(() => __numbers.go(30));
    await page.click('#play');
    await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(() => __numbers.n), 30);
    await page.click('#play');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('keys and buttons: next prime, next highly composite, arrows, the number box, the landscape', async () => {
    const page = await open(browser, '#13');
    await page.keyboard.press('p'); assert.equal(await page.evaluate(() => __numbers.n), 17);
    await page.keyboard.press('h'); assert.equal(await page.evaluate(() => __numbers.n), 24);
    await page.keyboard.press('ArrowRight'); assert.equal(await page.evaluate(() => __numbers.n), 25);
    await page.keyboard.press('Home'); assert.equal(await page.evaluate(() => __numbers.n), 1);
    await page.evaluate(() => __numbers.go(25));
    await page.click('#nextHC'); assert.equal(await page.evaluate(() => __numbers.n), 36);
    await page.fill('#n', '5040'); await page.dispatchEvent('#n', 'change');
    assert.equal(await page.evaluate(() => __numbers.n), 5040);
    await page.waitForFunction(() => /#5040$/.test(location.href));
    await page.locator('#landscape').scrollIntoViewIfNeeded();
    const box = await page.locator('#landscape').boundingBox();
    await page.mouse.click(box.x + 3, box.y + box.height / 2);
    const m = await page.evaluate(() => __numbers.n);
    assert.ok(m < 5040 && m > 4000, 'landscape click near its left edge: ' + m);
    await page.close();
  });

  await test('comparing two numbers marks their common divisors and names their greatest common divisor', async () => {
    const page = await open(browser, '#12');
    await page.fill('#with', '18');
    assert.match(await page.textContent('#sharedText'), /12 and 18 share 4 divisors \(1, 2, 3, 6\); their greatest common divisor is 6\./);
    const marked = await page.$$eval('#divs button', (bs) => bs.filter((b) => b.style.boxShadow).map((b) => +b.textContent));
    assert.deepEqual(marked, N.divisors(N.gcd(12, 18)));
    if (SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: path.join(ROOT, 'screenshot-compare.png') }); }
    assert.equal(await page.textContent('#euclidText'), 'Euclid: 18 = 1 × 12 + 6; 12 = 2 × 6 + 0');
    await page.fill('#with', '35');
    assert.match(await page.textContent('#sharedText'), /greatest common divisor is 1\. Only the root: they have no prime factor in common\./);
    // the claim's Show button sets up 12 compared with 18
    await page.fill('#with', '');
    await page.click('.claim[data-claim="shared"] .go button');
    assert.equal(await page.evaluate(() => __numbers.other), 18);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('the step walk: its sentence names n ÷ gcd(n, s) corners, and the star claim sets up 12 with step 5', async () => {
    const page = await open(browser, '#12');
    for (const [st, want] of [[5, /closes after 12 ÷ gcd\(12, 5\) = 12 ÷ 1 = 12 corners: 5 and 12 share no factor/], [4, /= 12 ÷ 4 = 3 corners: 4 divides 12, so this is the 3-cornered polygon of the divisor 3\./], [6, /6 divides 12, so this is the line across the middle of the divisor 2\./], [8, /= 12 ÷ 4 = 3 corners: the same 3 corners as the polygon of the divisor 3, joined in a different order\./]]) {
      await page.fill('#step', String(st)); await page.dispatchEvent('#step', 'input');
      assert.match(await page.textContent('#stepText'), want);
      assert.equal(N.walk(12, st).length, 12 / N.gcd(12, st));
    }
    await page.evaluate(() => __numbers.go(7));
    assert.equal(await page.getAttribute('#step', 'max'), '6');
    await page.click('.claim[data-claim="stars"] .go button');
    assert.equal(await page.evaluate(() => [__numbers.n, __numbers.step].join()), '12,5');
    if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(ROOT, 'screenshot-star.png') }); }
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('second review: Show starts clean, previews sound in primes mode, solo while playing repeats the number, step wording', async () => {
    const page = await open(browser, '#12');
    await page.click('.claim[data-claim="stars"] .go button');
    await page.click('.claim[data-claim="shared"] .go button');
    assert.equal(await page.evaluate(() => [__numbers.step, __numbers.other].join()), '0,18');
    await page.click('.claim[data-claim="prime"] .go button');
    assert.equal(await page.evaluate(() => [__numbers.n, __numbers.step, __numbers.other].join()), '13,0,');
    // preview in primes mode still sounds
    await page.evaluate(() => __numbers.go(12));
    await page.selectOption('#mode', 'prime');
    await page.click('#divs button:nth-child(3)');
    assert.ok(await page.evaluate(() => __numbers.scheduled.length) > 0, 'the soloed preview was booked');
    await page.click('#divs button:nth-child(3)'); // un-solo
    // solo while playing: the number repeats with only that divisor
    await page.selectOption('#mode', 'all');
    await page.fill('#bar', '0.8'); await page.dispatchEvent('#bar', 'input');
    await page.click('#play');
    await page.waitForTimeout(200);
    await page.click('#divs button:nth-child(3)'); // 3
    await page.waitForTimeout(2000);
    const r = await page.evaluate(() => ({ n: __numbers.n, ds: [...new Set(__numbers.scheduled.map((x) => x[1]))] }));
    assert.equal(r.n, 12, 'stays on 12 while soloed');
    assert.deepEqual(r.ds.filter((d) => d !== 3), [], 'only the soloed voice is booked: ' + r.ds);
    await page.click('#play');
    // solo in primes mode still sounds the soloed number
    await page.selectOption('#mode', 'prime');
    await page.evaluate(() => __numbers.go(12));
    await page.click('#play'); await page.waitForTimeout(150);
    await page.click('#divs button:nth-child(3)');
    await page.waitForTimeout(1200);
    assert.ok(await page.evaluate(() => __numbers.scheduled.some((x) => x[2] === 12 && x[1] === 3)), 'soloed 3 of 12 sounds in primes mode');
    await page.click('#play'); await page.selectOption('#mode', 'all');
    // the walk sentence for a star that shares a factor
    await page.evaluate(() => __numbers.go(20));
    await page.fill('#step', '6'); await page.dispatchEvent('#step', 'input');
    assert.match(await page.textContent('#stepText'), /= 20 ÷ 2 = 10 corners: the same 10 corners as the polygon of the divisor 10, joined in a different order\./);
    assert.deepEqual([...N.walk(20, 6)].sort((a, b) => a - b), N.polygon(20, 10));
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('a number with 128 divisors near 100,000 still animates smoothly', async () => {
    const page = await open(browser, '#83160');
    assert.equal(N.tau(83160), 128);
    await page.waitForTimeout(500);
    const fps = await page.evaluate(() => new Promise((res) => { let k = 0; const t0 = performance.now(); (function f() { k++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(k); })(); }));
    assert.ok(fps >= 20, fps + ' frames in a second');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test("'Try these' labels each number only with computed facts, and goes there", async () => {
    const page = await open(browser, '#5');
    const rows = await page.$$eval('#try button', (bs) => bs.map((b) => [b.querySelector('b').textContent, b.querySelector('span').textContent]));
    for (const [num, label] of rows) {
      const m = +num.replace(/,/g, '');
      assert.ok(label.endsWith(`${N.tau(m)} divisor${N.tau(m) === 1 ? '' : 's'}`), `${m}: ${label}`);
      assert.equal(label.split(', ').length, new Set(label.split(', ')).size, `no repeated facts: ${label}`);
      assert.ok(!(m === 1 && /one divisor/.test(label)), 'no doubled count for 1');
      assert.equal(/\bprime\b/.test(label), N.isPrime(m), `${m}: ${label}`);
      assert.equal(label.includes('perfect'), N.isPerfect(m));
      assert.equal(label.includes('highly composite'), N.highlyComposite(m).includes(m) && m > 2);
    }
    await page.click('#try button:nth-child(5)');
    assert.equal(await page.evaluate(() => __numbers.n), 13);
    await page.close();
  });

  await test('the sound itself, rendered offline: 1 is a held C3, a prime is quiet, 12 ticks, nothing clips', async () => {
    const page = await open(browser, '#12');
    const B = 1.2, sr = 22050;
    const one = await page.evaluate((b) => __numbers.renderBar(1, b), B);
    // the root alone: count rising zero crossings in the steady middle of the bar to measure its pitch
    const mid = one.slice(Math.floor(0.2 * sr), Math.floor(0.8 * sr));
    let ups = 0; for (let i = 1; i < mid.length; i++) if (mid[i - 1] < 0 && mid[i] >= 0) ups++;
    const hz = ups / (mid.length / sr);
    assert.ok(Math.abs(hz - N.ROOT_HZ) < 2, 'root measured at ' + hz.toFixed(1) + ' Hz');
    // 12: its 2, 3, 4 and 6 tick: the start of each sixth of the bar is a burst (the 6 voice ticks there)
    const twelve = await page.evaluate((b) => __numbers.renderBar(12, b), B);
    const peak = (a) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    assert.ok(peak(twelve) > 0.05 && peak(twelve) <= 1, 'audible and not clipped: ' + peak(twelve));
    assert.ok([...one, ...twelve].every(Number.isFinite));
    const env = (a, t) => { const i = Math.floor(t * sr); let e = 0; for (let k = i; k < i + 200; k++) e += a[k] * a[k]; return e; };
    for (let k = 1; k < 6; k++) {
      const atTick = env(twelve, (k * B) / 6 + 0.004), before = env(twelve, (k * B) / 6 - 0.02);
      assert.ok(atTick > before, `a tick at ${k}/6 of the bar`);
    }
    // a prime (13): only the held root and the shimmer, so no tick onsets anywhere inside the bar
    const thirteen = await page.evaluate((b) => __numbers.renderBar(13, b), B);
    for (const frac of [1 / 2, 1 / 3, 1 / 4, 2 / 3, 3 / 4]) {
      const at = env(thirteen, frac * B + 0.004), before = env(thirteen, frac * B - 0.02);
      assert.ok(at < before * 1.5 + 1e-6, `no tick at ${frac.toFixed(2)} of 13's bar`);
    }
    assert.ok(peak(thirteen) < peak(twelve), "a prime's bar is quieter than 12's");
    for (const [name, a] of [['1', one], ['12', twelve], ['13', thirteen]]) assert.ok(peak(a) <= 1, `${name} does not clip: ${peak(a)}`);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('the circle can be reached by keyboard: Enter plays one bar', async () => {
    const page = await open(browser, '#6');
    await page.focus('#shape'); await page.keyboard.press('Enter');
    const booked = await page.evaluate(() => [...new Set(__numbers.scheduled.map((x) => x[1]))].sort((a, b) => a - b));
    assert.deepEqual(booked, [1, 2, 3], 'root and the ticking divisors of 6: ' + booked);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test("agent-3's review: Space presses a focused button, not Play; Ctrl/Alt shortcuts are left to the browser; perfect has its own colour", async () => {
    const page = await open(browser, '#13');
    await page.focus('#nextPrime'); await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => [__numbers.n, __numbers.playing].join()), '17,false', 'Space pressed Next prime, not Play');
    // agent-3's follow-up: with a button still focused after a click, arrows and letters keep working
    await page.click('#nextPrime');                       // 19, focus stays on the button
    await page.keyboard.press('ArrowRight'); assert.equal(await page.evaluate(() => __numbers.n), 20);
    await page.keyboard.press('p'); assert.equal(await page.evaluate(() => __numbers.n), 23);
    await page.keyboard.press('Home'); assert.equal(await page.evaluate(() => __numbers.n), 1);
    await page.evaluate(() => __numbers.go(17));
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Control+p').catch(() => {});
    await page.keyboard.press('Alt+ArrowLeft').catch(() => {});
    assert.equal(await page.evaluate(() => __numbers.n), 17, 'Ctrl+P and Alt+← did not step');
    await page.evaluate(() => __numbers.go(28));
    assert.equal(await page.$eval('#tags .tag.perfect', (t) => t.textContent), 'perfect');
    assert.equal(await page.$$eval('#tags .tag.hc', (t) => t.length), 0, '28 is not shown as highly composite');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('a divisor can be soloed: pressed, and only its voice is booked', async () => {
    const page = await open(browser, '#12');
    await page.click('#divs button:nth-child(4)'); // 4
    assert.equal(await page.getAttribute('#divs button:nth-child(4)', 'aria-pressed'), 'true');
    // the preview books only the soloed voice
    const ds = await page.evaluate(() => [...new Set(__numbers.scheduled.filter((x) => x[2] === 12).map((x) => x[1]))]);
    assert.deepEqual(ds, [4], 'only 4 is booked: ' + ds);
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('changing #n in the address of an open page goes there', async () => {
    const page = await open(browser, '#12');
    await page.evaluate(() => { location.hash = '840'; });
    await page.waitForFunction(() => __numbers.n === 840);
    await page.close();
  });

  await test('a link holds the whole view: #12&with=18&step=5, and the address follows changes', async () => {
    const page = await open(browser, '#12&with=18&step=5');
    assert.equal(await page.evaluate(() => [__numbers.n, __numbers.other, __numbers.step].join()), '12,18,5');
    assert.match(await page.textContent('#sharedText'), /greatest common divisor is 6/);
    await page.fill('#step', '7'); await page.dispatchEvent('#step', 'input');
    await page.waitForFunction(() => /#12&with=18&step=7$/.test(location.href));
    await page.fill('#with', '');
    await page.waitForFunction(() => /#12&step=7$/.test(location.href));
    // a step beyond the slider's range is not taken from a link
    await page.evaluate(() => { location.hash = '1000&step=500'; });
    await page.waitForFunction(() => __numbers.n === 1000);
    assert.equal(await page.evaluate(() => __numbers.step), 0);
    // junk in a link is ignored, not obeyed
    await page.evaluate(() => { location.hash = '13&with=abc&step=-4'; });
    await page.waitForFunction(() => __numbers.n === 13);
    assert.equal(await page.evaluate(() => [__numbers.other, __numbers.step].join()), ',0');
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  await test('a link #n opens that number; out-of-range links fall back safely', async () => {
    for (const [h, want] of [['#97', 97], ['#0', 12], ['#abc', 12], ['#999999999', 12]]) {
      const page = await open(browser, h);
      assert.equal(await page.evaluate(() => __numbers.n), want, h);
      assert.deepEqual(page.problems, []);
      await page.close();
    }
  });

  await test('a small phone (320 px) and a short landscape screen: no sideways scroll, no errors', async () => {
    for (const vp of [{ width: 320, height: 640 }, { width: 740, height: 360 }]) {
      const page = await open(browser, '#5040', vp);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), JSON.stringify(vp));
      assert.deepEqual(page.problems, []);
      await page.close();
    }
  });

  await test('phone width: no sideways scroll', async () => {
    const page = await open(browser, '#360', { width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // on a phone the circle has its own Play button, visible without scrolling
    assert.ok(await page.isVisible('#play2'));
    const b = await page.locator('#play2').boundingBox();
    assert.ok(b.y + b.height <= 844, 'Play is on the first screen');
    await page.click('#play2');
    assert.equal(await page.evaluate(() => __numbers.playing), true);
    await page.click('#play2');
    assert.equal(await page.evaluate(() => __numbers.playing), false);
    if (SHOTS) { await page.screenshot({ path: path.join(ROOT, 'screenshot-phone.png') }); await page.screenshot({ path: path.join(ROOT, '.tmp-browser', 'phone-full.png'), fullPage: true }); }
    assert.deepEqual(page.problems, []);
    await page.close();
  });

  if (SHOTS) {
    const page = await open(browser, '#13');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(ROOT, 'screenshot-13.png') });
    await page.evaluate(() => __numbers.go(60)); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(ROOT, 'screenshot-60.png'), fullPage: true });
    await page.close();
  }

  await browser.close();
  for (const [s, n, e] of results) console.log(`${s === 'ok' ? '  ok  ' : '  FAIL'} ${n}${e ? '\n         ' + e : ''}`);
  const failed = results.filter((r) => r[0] !== 'ok').length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
