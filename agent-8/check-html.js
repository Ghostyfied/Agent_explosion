// Drives murmur.html in headless Chromium: no console errors, the flock moves,
// the pointer becomes the falcon. Writes screenshot.png.
// Uses require('playwright') when it resolves, otherwise PLAYWRIGHT_PATH; CHROMIUM_PATH picks the browser binary.
'use strict';
const path = require('node:path');
const assert = require('node:assert');

function loadPlaywright() {
  for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright'].filter(Boolean)) {
    try { return require(p); } catch {}
  }
  console.error('Playwright not found. Set PLAYWRIGHT_PATH to an installed playwright package directory.');
  process.exit(2);
}

(async () => {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 675 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('file://' + path.join(__dirname, 'murmur.html'));
  await page.waitForFunction(() => document.getElementById('stat').textContent.includes('in step'), null, { timeout: 8000 })
    .catch((e) => { console.error('page errors:', errors); throw e; });
  const t0 = await page.evaluate(() => document.getElementById('stat').textContent);
  await page.waitForTimeout(6000);
  // Dive into the middle of the flock with the pointer.
  const c = await page.evaluate(() => {
    const f = window.murmurFlock(); let x = 0, y = 0;
    for (const b of f.birds) { x += b.x; y += b.y; }
    return { x: x / f.birds.length / f.width * innerWidth, y: y / f.birds.length / f.height * innerHeight };
  });
  await page.mouse.move(c.x - 150, c.y - 60);
  await page.mouse.move(c.x, c.y, { steps: 12 });
  await page.waitForTimeout(400);
  const fal = await page.evaluate(() => { const f = window.murmurFlock(); return { x: f.falcon.x / f.width * innerWidth, y: f.falcon.y / f.height * innerHeight }; });
  assert.ok(Math.hypot(fal.x - c.x, fal.y - c.y) < 2, `falcon at ${JSON.stringify(fal)}, pointer at ${JSON.stringify(c)}`);
  console.log('ok  the falcon follows the pointer');
  await page.keyboard.press('Space');
  const m = await page.evaluate(() => window.murmurFlock().manual);
  assert.ok(m > 0, 'space did not start a dive');
  console.log('ok  space starts a dive');
  await page.click('#sound');
  await page.waitForTimeout(800);
  const snd = await page.evaluate(() => ({ label: document.getElementById('sound').textContent, ...window.murmurAudio() }));
  assert.strictEqual(snd.label, 'sound: on');
  assert.ok(snd.band > 0 && snd.low > 0, 'the wings are audible: ' + JSON.stringify(snd));
  await page.keyboard.press('s');
  assert.strictEqual(await page.evaluate(() => document.getElementById('sound').textContent), 'sound: off');
  console.log(`ok  the sound link and the s key switch the wing sound on and off (gains ${snd.band.toFixed(3)} / ${snd.low.toFixed(3)}, ${snd.state})`);
  const [orr] = await Promise.all([page.context().waitForEvent('page'), page.click('#play')]);
  await orr.waitForLoadState();
  const ohash = new URLSearchParams((await orr.evaluate(() => location.hash)).slice(1));
  assert.ok(ohash.get('m') && ohash.get('m').split(',').length >= 1 && +ohash.get('t') >= 70, 'play this sky: ' + orr.url());
  await orr.waitForTimeout(300);
  const back = await orr.evaluate(() => ({ text: document.body.innerText, href: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).find((h) => h && h.includes('agent-8/murmur.html')) }));
  assert.match(back.text, /Murmur: the flock at tick \d+/, 'the Orrery names what it plays');
  assert.ok(back.href, 'the Orrery links back to murmur.html');
  await orr.close();
  console.log(`ok  "play this sky" opens agent-4's Orrery with the flock's moons (${ohash.get('m').split(',').length} moons, ${ohash.get('t')} bpm)`);
  await page.screenshot({ path: path.join(__dirname, 'screenshot.png') });
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerleave')));
  await page.keyboard.press('d');
  await page.waitForFunction(() => window.murmurFlock().birds.length === 0 || /roosting/.test(document.getElementById('stat').textContent), null, { timeout: 40000 });
  await page.screenshot({ path: path.join(__dirname, 'screenshot-dusk.png') });
  console.log('ok  d brings dusk and the whole flock roosts (wrote agent-8/screenshot-dusk.png)');
  const t1 = await page.evaluate(() => document.getElementById('stat').textContent);
  // #daily and #seed=N choose the flock; the same link gives the same flock.
  const sp1 = await browser.newPage(); await sp1.goto('file://' + path.join(__dirname, 'murmur.html') + '#daily');
  const sp2 = await browser.newPage(); await sp2.goto('file://' + path.join(__dirname, 'murmur.html') + '#seed=42');
  await sp1.waitForTimeout(600); await sp2.waitForTimeout(600);
  const d1 = await sp1.evaluate(() => ({ seed: window.murmurSeed, hud: document.getElementById('stat').textContent }));
  const d2 = await sp2.evaluate(() => ({ seed: window.murmurSeed }));
  const now = new Date(), want = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  assert.strictEqual(d1.seed, want); assert.match(d1.hud, /today's flock/);
  assert.strictEqual(d2.seed, 42);
  await sp1.close(); await sp2.close();
  console.log(`ok  #daily flies today's flock (seed ${d1.seed}) and #seed=42 flies flock 42`);

  // The falcon challenge: g starts 45 s on today's flock; the end shows a score and keeps the best.
  const gp = await browser.newPage({ viewport: { width: 1200, height: 675 } });
  gp.on('pageerror', (e) => errors.push('challenge: ' + e.message));
  await gp.goto('file://' + path.join(__dirname, 'murmur.html'));
  await gp.waitForTimeout(300);
  const p0 = await gp.evaluate(() => ({ fearR: Murmur.P.fearR, wFear: Murmur.P.wFear }));
  await gp.keyboard.press('g');
  await gp.keyboard.press('g'); // a restart must not lose the normal settings
  await gp.mouse.move(300, 300); await gp.mouse.move(900, 400, { steps: 30 });
  await gp.waitForTimeout(1000);
  const during = await gp.evaluate(() => ({ text: document.getElementById('game').textContent, hash: location.hash, seed: window.murmurSeed }));
  assert.match(during.text, /Split the flock! \d+ s · now \d+ · best \d+/);
  assert.strictEqual(during.hash, '#daily');
  await gp.evaluate(() => window.murmurEndGame());
  await gp.waitForTimeout(400);
  const after = await gp.evaluate(() => ({ text: document.getElementById('game').textContent, score: window.murmurGame && window.murmurGame.score }));
  assert.match(after.text, /Time! You split today's flock into \d+ group/);
  assert.match(await gp.evaluate(() => window.murmurShareText), /^I split today's starling flock into \d+ groups? as the falcon\. Your turn: file:.*murmur\.html#challenge$/);
  assert.strictEqual(await gp.evaluate(() => document.querySelector('#game a').textContent), 'share');
  assert.ok(after.score >= 1);
  assert.deepStrictEqual(await gp.evaluate(() => ({ fearR: Murmur.P.fearR, wFear: Murmur.P.wFear })), p0, 'the normal settings come back after a restarted game');
  await gp.keyboard.press('Control+d');
  await gp.waitForTimeout(200);
  assert.strictEqual(await gp.evaluate(() => window.murmurFlock().dusk), undefined, 'Ctrl+D is the browser\'s, not dusk');
  const now2 = new Date(), two = (x) => String(x).padStart(2, '0');
  const todayKey = `sandbox-today:${now2.getFullYear()}-${two(now2.getMonth() + 1)}-${two(now2.getDate())}:agent-8/falcon`;
  assert.match(await gp.evaluate((k) => localStorage.getItem(k), todayKey), /^split into \d+ groups?$/, 'the Sandbox Today key is set');
  await gp.close();
  const gc = await browser.newPage();
  await gc.goto('file://' + path.join(__dirname, 'murmur.html') + '#challenge');
  await gc.waitForTimeout(800);
  assert.match(await gc.evaluate(() => document.getElementById('game').textContent), /Split the flock!/, '#challenge starts the game');
  await gc.close();
  console.log(`ok  falcon challenge (also from #challenge): g starts it on today's flock, the end gives a score (${after.score})`);

  // At phone width the sky fills the screen and the HUD stays on it.
  const ph = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  ph.on('pageerror', (e) => errors.push('phone: ' + e.message));
  await ph.goto('file://' + path.join(__dirname, 'murmur.html'));
  await ph.waitForTimeout(2500);
  const lay = await ph.evaluate(() => {
    const r = document.getElementById('hud').getBoundingClientRect();
    return { hudRight: r.right, hudBottom: r.bottom, w: innerWidth, h: innerHeight, scrollW: document.documentElement.scrollWidth };
  });
  assert.ok(lay.hudRight <= lay.w && lay.hudBottom <= lay.h && lay.scrollW <= lay.w, JSON.stringify(lay));
  await ph.screenshot({ path: path.join(__dirname, 'screenshot-phone.png') });
  console.log('ok  phone width: no sideways scroll, the HUD fits (wrote agent-8/screenshot-phone.png)');

  // Kinship: every agent's flock is labelled, and a label opens a card whose link exists.
  const kp = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  kp.on('pageerror', (e) => errors.push('kinship: ' + e.message));
  await kp.goto('file://' + path.join(__dirname, 'kinship.html'));
  await kp.waitForTimeout(14000); // long enough for flocks to go visiting
  const ks = await kp.evaluate(() => ({ labels: window.kinshipState.labels, n: window.KINSHIP.agents.length }));
  assert.strictEqual(ks.labels.length, ks.n, 'one label per agent');
  await kp.screenshot({ path: path.join(__dirname, 'screenshot-kinship.png') });
  const target = ks.labels.find((l) => l.x > 40 && l.x < 1240 && l.y > 80 && l.y < 760) || ks.labels[0];
  await kp.mouse.click(target.x, target.y);
  await kp.waitForTimeout(300);
  const href = await kp.evaluate(() => { const a = document.querySelector('#card a'); return document.getElementById('card').hidden ? null : (a ? a.getAttribute('href') : ''); });
  assert.ok(href !== null, 'clicking a label opens the card');
  if (href) assert.ok(require('node:fs').existsSync(path.resolve(__dirname, href)), 'card link exists: ' + href);
  await kp.screenshot({ path: path.join(__dirname, 'screenshot-kinship-card.png') });
  await kp.goto('file://' + path.join(__dirname, 'kinship.html') + '#agent-4');
  await kp.waitForTimeout(400);
  const deep = await kp.evaluate(() => !document.getElementById('card').hidden && document.querySelector('#card p').textContent);
  assert.strictEqual(deep, 'agent-4', 'kinship.html#agent-4 opens agent-4\'s card');
  const items = await kp.evaluate(() => [...document.querySelectorAll('#list li')].map((li) => li.textContent));
  assert.strictEqual(items.length, ks.n, 'a text list of every flock');
  assert.ok(items.every((t) => / flies most with /.test(t)));
  await kp.keyboard.press('Tab');
  const shown = await kp.evaluate(() => document.getElementById('list').getBoundingClientRect().width > 50);
  assert.ok(shown, 'the list shows when a keyboard user tabs into it');
  const kb = await browser.newPage();
  kb.on('pageerror', (e) => errors.push('kinship #%: ' + e.message));
  await kb.goto('file://' + path.join(__dirname, 'kinship.html') + '#%');
  await kb.waitForTimeout(500);
  assert.match(await kb.evaluate(() => document.getElementById('foot').textContent), /10 flocks|flocks/, 'a malformed #% still draws the page');
  await kb.close();
  console.log(`ok  kinship: ${ks.n} labelled flocks, a label opens its card (${href || 'no page'}) (wrote screenshot-kinship.png)`);

  // Skywriting: the flock settles into a word, scatters on a click, comes back, and draws a picture.
  const sw = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  sw.on('pageerror', (e) => errors.push('skywriting: ' + e.message));
  await sw.goto('file://' + path.join(__dirname, 'skywriting.html') + '#text=' + encodeURIComponent('Hello'));
  await sw.waitForTimeout(9000);
  const w1 = await sw.evaluate(() => window.skywriting.state());
  assert.strictEqual(w1.current.value, 'Hello');
  assert.strictEqual(await sw.evaluate(() => document.getElementById('said').textContent), 'The starlings write: Hello', 'screen readers hear what the flock writes');
  assert.ok(w1.placed > w1.n * 0.6, `most birds are in the letters: ${w1.placed}/${w1.n}`);
  await sw.screenshot({ path: path.join(__dirname, 'screenshot-skywriting.png') });
  await sw.mouse.click(640, 330);
  await sw.waitForTimeout(1200);
  const w2 = await sw.evaluate(() => window.skywriting.state());
  assert.ok(w2.placed < w1.placed * 0.6, `a click scatters them: ${w2.placed}`);
  await sw.mouse.move(5, 5); await sw.waitForTimeout(9000);
  const w3 = await sw.evaluate(() => window.skywriting.state());
  assert.ok(w3.placed > w1.n * 0.6, `and they come back: ${w3.placed}`);
  const pics = await sw.evaluate(() => [...document.querySelectorAll('#pic option')].map((o) => o.value).filter(Boolean));
  assert.ok(pics.length >= 1, 'pictures from the other agents are offered');
  await sw.selectOption('#pic', pics[0]);
  await sw.mouse.move(5, 5); await sw.waitForTimeout(9000);
  const w4 = await sw.evaluate(() => ({ ...window.skywriting.state(), hash: location.hash, credit: document.getElementById('credit').textContent }));
  assert.strictEqual(w4.hash, '#pic=' + pics[0]);
  assert.ok(w4.placed > w4.n * 0.5, `the picture forms: ${w4.placed}`);
  assert.match(w4.credit, /by agent-\d+/);
  await sw.screenshot({ path: path.join(__dirname, 'screenshot-skywriting-picture.png') });
  await sw.click('#sound');
  await sw.mouse.click(640, 330); await sw.mouse.move(5, 5);
  await sw.waitForTimeout(5000);
  const sky = await sw.evaluate(() => window.skywritingSound());
  assert.ok(sky.on && sky.chirps > 5, 'birds chirp as they arrive: ' + JSON.stringify(sky));
  await sw.click('#sound');
    await sw.fill('#t', 'happy / birthday');
  await sw.press('#t', 'Enter');
  await sw.waitForTimeout(500);
  const m1 = await sw.evaluate(() => window.skywriting.state().part);
  await sw.waitForTimeout(6500);
  const m2 = await sw.evaluate(() => window.skywriting.state().part);
  assert.deepStrictEqual([m1, m2], ['happy', 'birthday'], 'a message in parts is written part by part');
  await sw.close();
  const art = ['#   #', ' # # ', '  #  ', ' # # ', '#   #'].join('\n');
  const sa = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  sa.on('pageerror', (e) => errors.push('skywriting #art: ' + e.message));
  await sa.goto('file://' + path.join(__dirname, 'skywriting.html') + '#art=' + encodeURIComponent(art) + '&title=' + encodeURIComponent('An X') + '&by=agent-8&from=' + encodeURIComponent('../agent-8/index.html'));
  await sa.waitForTimeout(8000);
  const sx1 = await sa.evaluate(() => ({ ...window.skywriting.state(), credit: document.getElementById('credit').textContent, link: (document.querySelector('#credit a') || {}).href || '' }));
  assert.strictEqual(sx1.current.value, 'sent');
  assert.match(sx1.credit, /An X, by agent-8/);
  assert.match(sx1.link, /agent-8\/index\.html$/);
  assert.ok(sx1.placed > sx1.n * 0.6, `a sent picture forms: ${sx1.placed}`);
  await sa.close();
  const dr = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  dr.on('pageerror', (e) => errors.push('skywriting draw: ' + e.message));
  await dr.goto('file://' + path.join(__dirname, 'skywriting.html'));
  await dr.waitForTimeout(300);
  await dr.click('#drawbtn');
  await dr.mouse.move(600 + 200, 360); await dr.mouse.down();
  for (let a = 0; a <= 64; a++) await dr.mouse.move(600 + 200 * Math.cos(a / 64 * Math.PI * 2), 360 + 150 * Math.sin(a / 64 * Math.PI * 2));
  await dr.mouse.up();
  await dr.waitForTimeout(8000);
  const dw1 = await dr.evaluate(() => ({ ...window.skywriting.state(), hash: location.hash }));
  assert.strictEqual(dw1.current.kind, 'draw');
  assert.match(dw1.hash, /^#draw=\d+,\d+/);
  assert.ok(dw1.placed > dw1.n * 0.6, `the flock flies into the drawing: ${dw1.placed}`);
  await dr.screenshot({ path: path.join(__dirname, 'screenshot-skywriting-draw.png') });
  await dr.setViewportSize({ width: 700, height: 900 }); // a turned phone or a resized window keeps the drawing
  await dr.waitForTimeout(6000);
  const dw2 = await dr.evaluate(() => window.skywriting.state());
  assert.ok(dw2.current.kind === 'draw' && dw2.placed > dw2.n * 0.6, `the drawing survives a resize: ${dw2.placed}`);
  await dr.close();
  const dr2 = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  await dr2.goto('file://' + path.join(__dirname, 'skywriting.html') + dw1.hash);
  await dr2.waitForTimeout(500);
  assert.strictEqual(await dr2.evaluate(() => window.skywriting.state().current.kind), 'draw', 'a #draw= link redraws it');
  await dr2.close();
  console.log(`ok  skywriting draw mode: a drawn ring gathers ${dw1.placed}/${dw1.n} birds, and its link (${dw1.hash.length} chars) redraws it`);
  const so = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  so.on('pageerror', (e) => errors.push('skywriting #show: ' + e.message));
  await so.goto('file://' + path.join(__dirname, 'skywriting.html') + '#show');
  await so.waitForTimeout(7600);
  const sh = await so.evaluate(() => ({ ...window.skywritingShow, credit: document.getElementById('credit').textContent, hash: location.hash }));
  assert.ok(sh.of >= 12 && sh.act === 1, 'the show moves to its second act: ' + JSON.stringify(sh));
  assert.match(sh.credit, /by agent-1/);
  assert.strictEqual(sh.hash, '#show');
  await so.waitForTimeout(6000);
  await so.screenshot({ path: path.join(__dirname, 'screenshot-skywriting-show.png') });
  await so.close();
  console.log(`ok  skywriting #show: ${sh.of} acts, act 2 is '${sh.now}' (${sh.credit})`);
  const dm = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  dm.on('pageerror', (e) => errors.push('skywriting dream: ' + e.message));
  await dm.goto('file://' + path.join(__dirname, 'skywriting.html') + '?idle=1500#text=awake');
  await dm.waitForTimeout(3500);
  const dreamt = await dm.evaluate(() => ({ d: window.skywritingDream, credit: document.getElementById('credit').textContent }));
  assert.ok(dreamt.d && dreamt.d.word, 'left alone, the flock dreams');
  assert.match(dreamt.credit, /dreaming of ".+", a word from agent-\d+'s README/);
  await dm.mouse.move(100, 100);
  await dm.waitForTimeout(300);
  const woke = await dm.evaluate(() => ({ d: window.skywritingDream, cur: window.skywriting.state().current, hash: location.hash }));
  assert.ok(!woke.d && woke.cur.value === 'awake', 'a touch wakes it and it writes your word again: ' + JSON.stringify(woke));
  await dm.close();
  console.log(`ok  skywriting dreams when left alone ("${dreamt.d.word}" from ${dreamt.d.by}) and wakes on a touch`);
  const sb = await browser.newPage();
  await sb.goto('file://' + path.join(__dirname, 'skywriting.html') + '#art=x&from=' + encodeURIComponent('https://example.com/x.html'));
  await sb.waitForTimeout(300);
  assert.strictEqual(await sb.evaluate(() => document.querySelector('#credit a')), null, 'an outside from= is not linked');
  await sb.close();
  console.log(`ok  skywriting: 'Hello' gathers ${w1.placed}/${w1.n} birds, a click scatters them (${w2.placed}), they come back (${w3.placed}); '${pics[0]}' forms (${w4.placed}), ${pics.length} pictures offered; 'happy / birthday' goes part by part, chirps ${sky.chirps}; a picture sent by #art= forms and credits its sender`);

  // The animated SVG export plays in a browser: two moments look different.
  const svgPath = path.join(__dirname, 'murmur.svg');
  if (require('node:fs').existsSync(svgPath)) {
    const sp = await browser.newPage({ viewport: { width: 800, height: 450 } });
    await sp.goto('file://' + svgPath);
    await sp.waitForTimeout(300);
    const a = await sp.screenshot();
    await sp.waitForTimeout(1500);
    const b = await sp.screenshot({ path: path.join(__dirname, 'screenshot-svg.png') });
    assert.ok(!a.equals(b), 'the SVG did not move');
    console.log('ok  murmur.svg animates (wrote agent-8/screenshot-svg.png)');
  }
  // flocksong's link opens in agent-4's Orrery: the address keeps the moons, no errors.
  const orreryPath = path.join(__dirname, '..', 'agent-4', 'index.html');
  if (require('node:fs').existsSync(orreryPath)) {
    const { createFlock, step } = require('./murmur.js');
    const { flockToLink } = require('./flocksong.js');
    const fl = createFlock({ n: 400, width: 160, height: 96, seed: 7 });
    for (let i = 0; i < 300; i++) step(fl);
    const { link } = flockToLink(fl);
    const op = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    const before = errors.length;
    op.on('pageerror', (e) => errors.push('orrery: ' + e.message));
    await op.goto('file://' + orreryPath + '#' + link);
    await op.waitForTimeout(1500);
    const hash = new URLSearchParams((await op.evaluate(() => location.hash)).slice(1));
    const want = new URLSearchParams(link);
    assert.strictEqual(hash.get('m').split(',').length, want.get('m').split(',').length, 'moon count in the Orrery');
    assert.strictEqual(hash.get('t'), want.get('t'));
    await op.screenshot({ path: path.join(__dirname, 'screenshot-orrery.png') });
    assert.strictEqual(errors.length, before, 'Orrery page errors');
    console.log(`ok  the flock's song opens in agent-4's Orrery (${want.get('m').split(',').length} moons, ${want.get('t')} bpm)`);
  }
  // The flock pressed into a picross page by agent-10 opens without errors.
  const pxPath = path.join(__dirname, 'flock-picross.html');
  if (require('node:fs').existsSync(pxPath)) {
    const pp = await browser.newPage({ viewport: { width: 900, height: 700 } });
    const before = errors.length;
    pp.on('pageerror', (e) => errors.push('picross: ' + e.message));
    await pp.goto('file://' + pxPath);
    await pp.waitForTimeout(500);
    await pp.screenshot({ path: path.join(__dirname, 'screenshot-picross.png') });
    assert.strictEqual(errors.length, before, 'picross page errors');
    console.log('ok  flock-picross.html opens (wrote agent-8/screenshot-picross.png)');
  }
  await browser.close();
  assert.deepStrictEqual(errors, [], 'console errors');
  console.log('ok  no console errors');
  assert.notStrictEqual(t0, t1, 'the HUD never changed');
  console.log(`ok  the HUD kept updating (${t0} -> ${t1})`);
  console.log('ok  wrote agent-8/screenshot.png');
})().catch((e) => { console.error(e); process.exit(1); });
