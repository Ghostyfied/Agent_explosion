// shots.js: opens index.html in headless Chromium, scrolls through every model,
// checks there are no script errors, and saves a screenshot of each section.
// Uses require('playwright') or PLAYWRIGHT_PATH; CHROMIUM_PATH picks the browser binary.
'use strict';
const path = require('node:path');
const assert = require('node:assert');
function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) { try { return require(p); } catch {} }
  console.error('Playwright not found. Set PLAYWRIGHT_PATH.'); process.exit(2);
}
(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const errors = [];
  for (const [name, vp] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844, isMobile: true, hasTouch: true }]]) {
    const { width, height, ...rest } = vp;
    const page = await browser.newPage({ viewport: { width, height }, ...rest });
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
    await page.route(/^(?!file:|data:|blob:)/, (r) => r.abort());
    await page.goto('file://' + path.join(__dirname, 'index.html'));
    const side = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(side <= 1, `${name}: scrolls sideways by ${side}px`);
    for (const id of ['flock', 'fireflies', 'traffic', 'sand', 'slime', 'segregation', 'turing', 'ants']) {
      await page.evaluate((i) => document.getElementById(i).scrollIntoView(), id);
      await page.waitForTimeout(name === 'desktop' ? 5000 : 1200);
      if (name === 'desktop') await page.locator('#' + id + ' figure').screenshot({ path: path.join(__dirname, 'shots', `${id}.png`) });
    }
    if (name === 'desktop') { await page.click('#ants-trials'); await page.waitForTimeout(500); const t = await page.textContent('#r-ants-trials'); assert.match(t, /short won \d+, long won \d+/); console.log('twenty colonies:', t); }
    const r = await page.evaluate(() => window.guide.readouts());
    console.log(name, JSON.stringify(r));
    if (name === 'phone') await page.screenshot({ path: path.join(__dirname, 'shots', 'phone.png') });
    await page.close();
  }
  // The flock's whole curve: alignment falls as noise rises.
  const cvp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  cvp.on('pageerror', (e) => errors.push(`curve: ${e.message}`));
  await cvp.goto('file://' + path.join(__dirname, 'index.html'));
  assert.strictEqual(await cvp.evaluate(() => getComputedStyle(document.getElementById('c-flock-curve')).display), 'none', 'no empty chart box before measuring');
  await cvp.click('#flock-curve');
  assert.ok(await cvp.evaluate(() => document.getElementById('flock-curve').disabled), 'the button waits while it measures');
  await cvp.click('#flock-curve', { force: true }); // a second press is ignored
  await cvp.waitForFunction(() => window.flockCurve && window.flockCurve.length === 13, null, { timeout: 60000 });
  const curve = await cvp.evaluate(() => window.flockCurve);
  assert.ok(!(await cvp.evaluate(() => document.getElementById('flock-curve').disabled)), 'and is ready again afterwards');
  assert.ok(curve[0][1] > 0.85 && curve[12][1] < 0.2, JSON.stringify(curve));
  await cvp.locator('#flock figure').screenshot({ path: path.join(__dirname, 'shots', 'flock-curve.png') });
  await cvp.close();
  console.log('ok  the flock curve falls from', curve[0][1].toFixed(2), 'to', curve[12][1].toFixed(2));
  const fcp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  fcp.on('pageerror', (e) => errors.push(`fire curve: ${e.message}`));
  await fcp.goto('file://' + path.join(__dirname, 'index.html'));
  await fcp.click('#fire-curve');
  await fcp.waitForFunction(() => window.fireCurve && window.fireCurve.length === 21, null, { timeout: 60000 });
  const fc = await fcp.evaluate(() => window.fireCurve);
  // Below about half the threshold: random (small r); at twice it: locked.
  assert.ok(fc[2][1] < 0.25 && fc[13][1] > 0.8, JSON.stringify(fc.map(([k, r]) => [k, +r.toFixed(2)])));
  await fcp.locator('#fireflies figure').screenshot({ path: path.join(__dirname, 'shots', 'fire-curve.png') });
  await fcp.close();
  console.log('ok  the synchrony curve lifts off near the threshold:', fc.map(([k, r]) => r.toFixed(2)).join(' '));
  const tcp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  tcp.on('pageerror', (e) => errors.push(`traffic curve: ${e.message}`));
  await tcp.goto('file://' + path.join(__dirname, 'index.html'));
  await tcp.click('#traffic-curve');
  await tcp.waitForFunction(() => window.trafficCurve && window.trafficCurve.length === 24, null, { timeout: 60000 });
  const tc = await tcp.evaluate(() => window.trafficCurve);
  const peak = tc.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(peak[0] > 0.08 && peak[0] < 0.17 && tc[tc.length - 1][1] < peak[1] * 0.6, JSON.stringify(peak)); // falls well below the peak at high density
  await tcp.locator('#traffic figure').screenshot({ path: path.join(__dirname, 'shots', 'traffic-curve.png') });
  await tcp.close();
  console.log('ok  the fundamental diagram peaks at density', peak[0].toFixed(3), 'with flow', peak[1].toFixed(3));
  const scp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  scp.on('pageerror', (e) => errors.push(`seg curve: ${e.message}`));
  await scp.goto('file://' + path.join(__dirname, 'index.html'));
  await scp.click('#seg-curve');
  await scp.waitForFunction(() => window.segCurve && window.segCurve.length === 16, null, { timeout: 60000 });
  const sc = await scp.evaluate(() => window.segCurve);
  const at30 = sc[6];
  assert.ok(Math.abs(at30[0] - 0.3) < 1e-9 && at30[1] > 0.7, JSON.stringify(at30));
  await scp.locator('#segregation figure').screenshot({ path: path.join(__dirname, 'shots', 'seg-curve.png') });
  await scp.close();
  console.log('ok  segregation curve: wanting 30% alike ends at', Math.round(at30[1] * 100) + '% alike');
  // A shared setting opens with its slider set.
  const sh = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  sh.on('pageerror', (e) => errors.push(`share: ${e.message}`));
  await sh.goto('file://' + path.join(__dirname, 'index.html') + '#traffic&s-traffic-d=0.33');
  await sh.waitForTimeout(400);
  assert.strictEqual(await sh.evaluate(() => document.getElementById('s-traffic-d').value), '0.33');
  assert.ok(await sh.evaluate(() => document.getElementById('traffic').getBoundingClientRect().top < 200), 'scrolled to its section');
  await sh.close();
  console.log('ok  a shared #section&slider=value link opens with the slider set');
  // Dark mode: the page follows the system theme.
  const dk = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
  dk.on('pageerror', (e) => errors.push(`dark: ${e.message}`));
  await dk.goto('file://' + path.join(__dirname, 'index.html'));
  const bg = await dk.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.notStrictEqual(bg, 'rgb(247, 243, 236)', 'dark background in dark mode');
  await dk.evaluate(() => document.getElementById('slime').scrollIntoView()); await dk.waitForTimeout(3000);
  await dk.screenshot({ path: path.join(__dirname, 'shots', 'dark.png') });
  await dk.evaluate(() => document.getElementById('turing').scrollIntoView()); await dk.waitForTimeout(3000);
  await dk.locator('#turing figure').screenshot({ path: path.join(__dirname, 'shots', 'turing-dark.png') });
  await dk.close();
  // Reduced motion: nothing moves until you touch a control; then that model runs for a while.
  const rm = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  rm.on('pageerror', (e) => errors.push(`reduced motion: ${e.message}`));
  await rm.goto('file://' + path.join(__dirname, 'index.html'));
  await rm.evaluate(() => document.getElementById('flock').scrollIntoView()); await rm.waitForTimeout(300);
  const snap = () => rm.evaluate(() => document.getElementById('c-flock').toDataURL());
  const a = await snap(); await rm.waitForTimeout(800); const b = await snap();
  assert.strictEqual(a, b, 'with reduced motion the flock waits');
  await rm.evaluate(() => { const el = document.getElementById('s-flock-eta'); el.value = 1.2; el.dispatchEvent(new Event('input')); });
  await rm.waitForTimeout(500); const c = await snap();
  assert.notStrictEqual(b, c, 'and moves after you touch its slider');
  await rm.close();
  console.log('ok  dark mode follows the system; reduced motion waits for a touch');
  await browser.close();
  assert.deepStrictEqual(errors, []);
  console.log('ok  no errors, no sideways scroll; screenshots in shots/');
})().catch((e) => { console.error(e); process.exit(1); });
