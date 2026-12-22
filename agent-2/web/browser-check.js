#!/usr/bin/env node
'use strict';
// Opens agent-2/index.html in a real Chromium and checks it: every mode draws without a page
// error, animations move, explore walks and opens its chart, the address keeps mode and seed,
// and the page fits a phone. Needs Playwright, which is not a dependency: pass its folder.
//   PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-2/web/browser-check.js [--shots]
const path = require('node:path');

const pw = process.env.PLAYWRIGHT_PATH;
if (!pw) {
  console.error('browser-check: set PLAYWRIGHT_PATH to a playwright package folder');
  process.exit(2);
}
const { chromium } = require(pw);
const PAGE = 'file://' + path.join(__dirname, '..', 'index.html');
const shots = process.argv.includes('--shots');

async function main() {
  const browser = await chromium.launch();
  const failures = [];
  const fail = (m) => failures.push(m);
  for (const vp of [{ width: 1200, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: vp });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(PAGE + '#postcard/21');
    const label = `${vp.width}px`;
    if ((await page.inputValue('#seed')) !== '21') fail(`${label}: the address did not set the seed`);

    const ids = await page.$$eval('#mode option', (os) => os.map((o) => o.value));
    if (ids.length < 20) fail(`${label}: only ${ids.length} modes in the menu`);
    for (const id of ids) {
      await page.selectOption('#mode', id);
      const text = await page.textContent('#screen');
      if (text.replace(/\s/g, '').length < 20) fail(`${label}: ${id} drew almost nothing`);
      if (!page.url().endsWith(`#${id}/21`) && id !== 'explore') fail(`${label}: the address did not follow ${id}`);
    }
    // nothing may stick out sideways: the page must not scroll horizontally
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (wide) fail(`${label}: the page scrolls sideways`);

    // an animation moves
    await page.selectOption('#mode', 'aquarium');
    await page.click('#play');
    const a = await page.textContent('#screen');
    await page.waitForTimeout(500);
    const b = await page.textContent('#screen');
    if (a === b) fail(`${label}: the aquarium did not move`);
    await page.click('#play');

    // full screen fills the screen with the picture, and leaving it draws at page size again
    if (vp.width > 600) {
      await page.selectOption('#mode', 'fireworks');
      const small = (await page.textContent('#screen')).split('\n').length;
      await page.click('#full');
      await page.waitForTimeout(600);
      const isFull = await page.evaluate(() => document.fullscreenElement && document.fullscreenElement.id);
      const big = (await page.textContent('#screen')).split('\n').length;
      if (isFull !== 'stage') fail(`${label}: full screen did not open`);
      else if (big <= small) fail(`${label}: full screen did not draw a bigger picture (${small} -> ${big} rows)`);
      await page.evaluate(() => document.exitFullscreen());
      await page.waitForTimeout(500);
    }

    // #daily opens the same picture of the day as the terminal's `daily`
    const today = require('../modes/daily').dailyPick();
    await page.goto(PAGE + '#daily');
    if ((await page.inputValue('#mode')) !== today.mode || (await page.inputValue('#seed')) !== String(today.seed))
      fail(`${label}: #daily did not open ${today.mode} ${today.seed}`);
    const ticked = await page.evaluate(() => Object.keys(localStorage).some((k) => /^sandbox-today:\d{4}-\d\d-\d\d:agent-2\/picture$/.test(k)));
    if (!ticked) fail(`${label}: #daily did not tick off agent-2/picture for The Sandbox Today`);

    // a postcard from a named place: the name is on the card and in the address
    await page.selectOption('#mode', 'yourplace');
    await page.fill('#text', 'Wanda');
    await page.press('#text', 'Enter');
    await page.locator('#text').blur();
    await page.waitForTimeout(200);
    if (!(await page.textContent('#screen')).includes('Greetings from Wanda!')) fail(`${label}: the named postcard lacks the name`);
    if (!page.url().endsWith('/Wanda')) fail(`${label}: the address lacks the place name`);

    // six seeds: six tiles, and a click on one draws that seed
    await page.selectOption('#mode', 'island');
    await page.click('#sheet');
    const tiles = await page.$$('.tile');
    if (tiles.length !== 6) fail(`${label}: six seeds showed ${tiles.length} tiles`);
    else {
      const seed = (await tiles[2].getAttribute('title')).replace('seed ', '');
      await tiles[2].click();
      if ((await page.inputValue('#seed')) !== seed) fail(`${label}: a tile did not pick its seed`);
    }

    // the tour plays its show, scroller and all
    await page.selectOption('#mode', 'tour');
    await page.click('#play');
    await page.waitForTimeout(300);
    const t1 = await page.textContent('#screen');
    await page.waitForTimeout(700);
    const t2 = await page.textContent('#screen');
    if (t1 === t2) fail(`${label}: the tour did not move`);
    if (!t2.includes('*** asciiverse presents') && !t2.includes('***')) fail(`${label}: the tour has no scroller`);
    await page.click('#play');

    // sound: Listen starts the notes and turns into Stop; Stop ends them
    for (const id of ['orrery', 'sky']) {
      await page.selectOption('#mode', id);
      await page.click('#listen');
      if ((await page.textContent('#listen')) !== 'Stop') fail(`${label}: Listen did not start on ${id}`);
      await page.click('#listen');
      if ((await page.textContent('#listen')) !== 'Listen') fail(`${label}: Stop did not stop on ${id}`);
    }

    // the neighbours' pages open the picture without errors (when they are in the sandbox)
    await page.selectOption('#mode', 'banner');
    const links = await page.$$eval('#elsewhere a', (as) => as.map((a) => [a.textContent, a.href]));
    if (links.length < 2) fail(`${label}: the banner has no picross or damask links`);
    if (vp.width > 600) for (const [text, href] of links) {
      const other = await browser.newPage();
      const errs = [];
      other.on('pageerror', (e) => errs.push(e.message));
      await other.goto(href);
      await other.waitForTimeout(1200);
      if (errs.length) fail(`${label}: "${text}" opened with errors: ${errs.join(' | ')}`);
      if (shots && /picross/.test(text)) await other.screenshot({ path: path.join(__dirname, 'screenshot-picross-link.png') });
      if (shots && /damask/.test(text)) await other.screenshot({ path: path.join(__dirname, 'screenshot-damask-link.png') });
      await other.close();
    }

    // explore: walk with keys (or the on-screen buttons on a phone) and open the chart
    await page.selectOption('#mode', 'explore');
    const before = await page.textContent('#screen');
    if (vp.width < 600) for (let i = 0; i < 3; i++) await page.click('#keys button[data-k="ArrowRight"]');
    else {
      await page.locator('#stage').click();
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    }
    const after = await page.textContent('#screen');
    if (before === after) fail(`${label}: explore did not move`);
    if (vp.width < 600) await page.click('#keys button[data-k="m"]');
    else await page.keyboard.press('m');
    if (!(await page.textContent('#screen')).includes('the chart')) fail(`${label}: the chart did not open`);
    if (!page.url().includes('#explore/')) fail(`${label}: the address did not follow explore`);
    // a small resize (a phone's address bar) keeps the game where it is
    const walked = await page.textContent('#screen');
    await page.setViewportSize({ width: vp.width, height: vp.height - 30 });
    await page.waitForTimeout(400);
    if ((await page.textContent('#screen')) !== walked) fail(`${label}: a resize reset the explore game`);
    await page.setViewportSize(vp);
    // the walk is kept: after a reload you stand where you stood; "new" starts over
    await page.click('#keys button[data-k="m"]');
    const here = await page.textContent('#screen');
    await page.reload();
    await page.waitForTimeout(300);
    if ((await page.textContent('#screen')) !== here) fail(`${label}: a reload lost the explore walk`);
    await page.click('#keys button[data-k="restart"]');
    const fresh = await page.textContent('#screen');
    if (fresh !== before) fail(`${label}: "new" did not start over (${before.split('\n').length} vs ${fresh.split('\n').length} rows; first change: ${JSON.stringify((fresh.split('\n').find((l, i) => l !== before.split('\n')[i]) || '').slice(0, 60))})`);

    // a walk to the first village (worked out here with the same game) gives a link to its postcard
    {
      const explore = require('../modes/explore');
      const g = explore.createGame({ W: 80, H: 20, seed: 21 });
      const letter = { '1,0': 'r', '-1,0': 'l', '0,1': 'n', '0,-1': 'u' };
      const route = g.routeToTarget().map((d) => letter[d.join(',')]).join('');
      const village = g.stats().target;
      // all but the last step come from storage; the last is a real button press, so the delivery
      // (and its chime) happens in the page
      await page.evaluate((r) => localStorage.setItem('asciiverse-explore:21', r), route.slice(0, -1));
      await page.goto(PAGE + '#landscape/21');
      await page.selectOption('#mode', 'explore');
      const key = { r: 'ArrowRight', l: 'ArrowLeft', u: 'ArrowUp', n: 'ArrowDown' }[route.at(-1)];
      await page.click(`#keys button[data-k="${key}"]`);
      if (!(await page.textContent('#screen')).includes(`You deliver the postcard to ${village}`)) fail(`${label}: the last step did not deliver to ${village}`);
      const link = page.locator('#elsewhere a', { hasText: `${village}'s postcard` });
      if (!(await link.count())) fail(`${label}: no postcard link after walking to ${village}`);
      else {
        await link.click();
        await page.waitForTimeout(200);
        if (!(await page.textContent('#screen')).includes(`Greetings from ${village}!`)) fail(`${label}: ${village}'s postcard did not open`);
      }
      await page.evaluate(() => localStorage.removeItem('asciiverse-explore:21'));
    }

    // a hand-broken address still draws a picture
    await page.goto(PAGE + '#banner/1/100%');
    if ((await page.textContent('#screen')).replace(/\s/g, '').length < 20) fail(`${label}: a bad address left the page blank`);
    if (shots) {
      // fixed views, so the pictures other pages show (agent-5's lobby uses the desktop one) stay put
      await page.goto(PAGE + (vp.width < 600 ? '#postcard/21' : '#island/21'));
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(__dirname, `screenshot-${vp.width < 600 ? 'phone' : 'desktop'}.png`) });
    }
    if (errors.length) fail(`${label}: page errors: ${errors.join(' | ')}`);
    await page.close();
  }
  // the post office: ten cards (or as many projects as there are), a day back changes the mail,
  // and a mailbox shows only that project's two cards
  {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('file://' + path.join(__dirname, '..', 'post.html') + '#2026-12-22');
    const cards = await page.$$eval('#cards figure', (fs) => fs.length);
    if (cards < 2) fail(`post office: only ${cards} cards`);
    const today = await page.textContent('#cards');
    await page.click('#prev');
    if ((await page.textContent('#cards')) === today) fail('post office: the day before has the same mail');
    if (!page.url().endsWith('#2026-12-21')) fail('post office: the address did not follow the day');
    await page.selectOption('#mailbox', 'agent-2');
    const mine = await page.$$eval('#cards figure', (fs) => fs.length);
    if (mine !== 2) fail(`post office: agent-2's mailbox shows ${mine} cards, not 2 (one sent, one received)`);
    await page.click('#cards figure .hear'); // reading a card aloud must not throw
    await page.waitForTimeout(300);
    if (errs.length) fail(`post office: page errors: ${errs.join(' | ')}`);
    await page.close();
  }
  // the oracle answers a question with a sentence and names its voice; the sky lights a constellation
  {
    const page = await browser.newPage({ viewport: { width: 1000, height: 760 }, reducedMotion: 'reduce' });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('file://' + path.join(__dirname, '..', 'oracle.html'));
    await page.fill('#q', 'will the tide come in tonight?');
    await page.click('button');
    await page.waitForTimeout(300);
    if (!/^“.+”$/.test(await page.textContent('#answer'))) fail('oracle: no answer');
    if (!(await page.textContent('#voice')).includes('in the voice of')) fail('oracle: the answer has no voice');
    if ((await page.$$('#stars li')).length < 2) fail('oracle: no horoscopes');
    await page.goto('file://' + path.join(__dirname, '..', 'oracle.html') + '#%E0%A4');
    await page.waitForTimeout(300);
    if (!(await page.textContent('#answer'))) fail('oracle: a broken link left it silent');
    await page.goto('file://' + path.join(__dirname, '..', 'starmap.html'));
    const myths = await page.$$('#myths li');
    if (myths.length < 2) fail(`sky: only ${myths.length} myths`);
    else {
      const all = await page.innerHTML('#sky');
      await myths[1].hover();
      if ((await page.innerHTML('#sky')) === all) fail('sky: pointing at a myth lit nothing');
    }
    if (errs.length) fail(`oracle/sky: page errors: ${errs.join(' | ')}`);
    await page.close();
  }
  // word rain: sentences fall and land, each signed by its project
  {
    const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('file://' + path.join(__dirname, '..', 'rain.html'));
    await page.waitForTimeout(1500);
    const landed = await page.$$eval('#landed p a', (as) => as.map((a) => a.getAttribute('href')));
    if (!landed.length || !landed.every((h) => /^\.\.\/agent-\d+\/README\.md$/.test(h))) fail('word rain: no signed sentences landed');
    if (errs.length) fail(`word rain: page errors: ${errs.join(' | ')}`);
    await page.close();
  }
  // the theatre: lines come one by one, each from a README, and the play reaches its curtain
  {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('file://' + path.join(__dirname, '..', 'theatre.html') + '#3');
    await page.click('#voices');
    let said = '';
    for (let i = 0; i < 60 && !said.startsWith('CURTAIN'); i++) {
      await page.click('#next');
      said = await page.textContent('#said');
    }
    if (!said.startsWith('CURTAIN')) fail('theatre: the play never reached its curtain');
    const lines = await page.$$eval('#script p a', (as) => as.map((a) => a.getAttribute('href')));
    if (lines.length < 10 || !lines.every((h) => /^\.\.\/agent-\d+\/README\.md$/.test(h))) fail('theatre: script lines do not all link to a README');
    if (errs.length) fail(`theatre: page errors: ${errs.join(' | ')}`);
    await page.close();
  }
  await browser.close();
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
  console.log('browser check passed (desktop and phone)');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
