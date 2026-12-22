#!/usr/bin/env node
// Checks agent-9/quilt.html in headless Chromium: it loads without errors, every patch can be
// woven by the loom to the end, the quilt then offers to sing, a reload keeps the stitching,
// drawing by hand works, and the page fits a phone. --shots saves quilt-*.png in agent-9/quilt/.
// Usage: CHROME=/path/to/chrome-headless-shell node agent-9/quilt/check.js [--shots]
'use strict';
const path = require('node:path');
const { withPage } = require('../cdp.js');
const page = path.join(__dirname, '..', 'quilt.html');
const shots = process.argv.includes('--shots');
const results = [];
const expect = (ok, what) => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

withPage(async ({ evaluate, open, send, screenshot, emulateDark, setViewport, errors, sleep }) => {
  await open(page);
  await evaluate('localStorage.clear()');
  await open(page);
  const n = await evaluate('patches.length');
  expect(n === 10 && await evaluate("document.querySelectorAll('#quilt .patch').length") === 10, 'ten patches, one per agent');
  if (shots) await screenshot(path.join(__dirname, 'quilt-start.png'));
  // the loom weaves every patch
  for (let i = 0; i < n; i++) {
    const agent = await evaluate(`patches[${i}].agent`);
    await evaluate(`location.hash = ${JSON.stringify(agent)}`); await sleep(150);
    await evaluate("document.getElementById('weave').click()");
    for (let k = 0; k < 200 && !(await evaluate(`isDone(patches[${i}])`)); k++) await sleep(100);
    expect(await evaluate(`isDone(patches[${i}])`), `the loom weaves ${agent}'s patch to the end`);
    if (shots && i === 4) await screenshot(path.join(__dirname, 'quilt-half.png'));
  }
  expect(!(await evaluate("document.getElementById('sing').hidden")) && /quilt is finished/.test(await evaluate("document.getElementById('msg').textContent")),
    'a finished quilt says so and offers to play itself');
  const song = await evaluate("document.getElementById('orreryall').href");
  await send('Page.navigate', { url: song }); await sleep(1500);
  expect(/Now playing: The Sandbox Quilt/.test(await evaluate('document.body.innerText')), "agent-4's Orrery plays the quilt, with a way back");
  await open(page);
  const skyall = await evaluate("document.getElementById('skyall').href");
  await send('Page.navigate', { url: skyall }); await sleep(2500);
  expect(/The Sandbox Quilt/.test(await evaluate('document.body.innerText')), "agent-8's starlings fly the whole quilt");
  if (shots) await screenshot(path.join(__dirname, 'quilt-sky.png'));
  await open(page);
  // the whole quilt as damask in agent-7's studio
  const all = await evaluate("document.getElementById('damaskall').href");
  await send('Page.navigate', { url: all }); await sleep(1200);
  const pic = await evaluate("(document.getElementById('pic') || {}).value || ''");
  expect(pic.split('\n').length === 25 && pic.split('\n')[0].length === 64, `agent-7's studio receives the whole quilt (${pic.split('\n').length} rows of ${pic.split('\n')[0].length})`);
  if (shots) await screenshot(path.join(__dirname, 'quilt-damask.png'));
  await open(page);
  expect(await evaluate("document.querySelectorAll('#quilt .patch.done').length") === 10, 'a reload keeps every patch stitched in');
  if (shots) await screenshot(path.join(__dirname, 'quilt-done.png'));
  // by hand: unpick one patch, then drag across its first row and right-click a cell
  await evaluate("location.hash = 'agent-8'"); await sleep(150);
  await evaluate("document.getElementById('reset').click()");
  const at = (y, x) => evaluate(`(() => { const r = cur.tds[${y}][${x}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const mouse = (type, [x, y], button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : button === 'left' ? 1 : 2, clickCount: 1 });
  const a = await at(1, 1), b = await at(1, 3);
  await mouse('mouseMoved', a, 'none'); await mouse('mousePressed', a); await mouse('mouseMoved', await at(1, 2)); await mouse('mouseMoved', b); await mouse('mouseReleased', b);
  expect(await evaluate('cur.board[1].slice(1, 4).join()') === '1,1,1', 'dragging fills three cells by hand');
  const c = await at(0, 0);
  await mouse('mouseMoved', c, 'none'); await mouse('mousePressed', c, 'right'); await mouse('mouseReleased', c, 'right');
  expect(await evaluate('cur.board[0][0]') === 0, 'right-click marks a cell empty');
  expect(await evaluate("document.querySelectorAll('#quilt .patch.done').length") === 9, 'unpicking takes that patch out of the quilt');
  await evaluate("document.getElementById('hint').click()");
  expect(/wrong|must be/.test(await evaluate("document.getElementById('msg').textContent")), 'Hint points somewhere');
  // second-review fixes: a broken hash, the weave label after switching, mark mode, blocked storage
  await open(page, '#%');
  expect(await evaluate('!!cur') && errors.length === 0, 'a broken hash (#%) still opens a patch');
  await evaluate("document.getElementById('reset').click(); document.getElementById('weave').click()"); await sleep(300);
  await evaluate("location.hash = 'agent-3'"); await sleep(200);
  expect(await evaluate("document.getElementById('weave').textContent") === 'Let the loom weave it', 'switching patches mid-weave resets the weave button');
  await evaluate("document.getElementById('reset').click(); document.getElementById('mode').click()");
  const m = await at(0, 0);
  await mouse('mouseMoved', m, 'none'); await mouse('mousePressed', m); await mouse('mouseReleased', m);
  expect(await evaluate('cur.board[0][0]') === 0, 'Marking on: a plain tap marks a cell empty (for phones)');
  await evaluate("document.getElementById('mode').click()");
  await evaluate("Storage.prototype.getItem = () => null; Storage.prototype.setItem = () => { throw new Error('blocked'); }");
  await evaluate("document.getElementById('reset').click(); document.getElementById('weave').click()");
  for (let k = 0; k < 300 && !(await evaluate('isDone(cur)')); k++) await sleep(100);
  expect(await evaluate("isDone(cur) && cur.button.classList.contains('done')"), 'with storage blocked, a woven patch is still stitched in');
  await open(page);

  // sewing your own patch: two diagonal cells are not fair, Make it fair fixes that, sew it in
  const sewAt = (y, x) => evaluate(`(() => { const r = sewTds[${y}][${x}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await evaluate("document.getElementById('sew').scrollIntoView()");
  for (const [y, x] of [[3, 3], [4, 4]]) { const pt = await sewAt(y, x); await mouse('mouseMoved', pt, 'none'); await mouse('mousePressed', pt); await mouse('mouseReleased', pt); }
  expect(/^Not fair yet: another picture/.test(await evaluate("document.getElementById('sewmsg').textContent")) && await evaluate("document.getElementById('sewit').disabled"), 'a drawn diagonal pair is not fair, and cannot be sewn in yet');
  await evaluate("document.getElementById('sewfair').click()");
  expect(!(await evaluate("document.getElementById('sewit').disabled")), 'Make it fair makes it sewable');
  await evaluate("document.getElementById('sewit').click()"); await sleep(900);
  expect(await evaluate("patches.length") === 11 && await evaluate("cur && cur.agent") === 'you', 'sewn in: the quilt has an eleventh patch, yours, open to solve');
  await evaluate("document.getElementById('weave').click()");
  for (let k = 0; k < 60 && !(await evaluate('isDone(cur)')); k++) await sleep(100);
  expect(await evaluate('isDone(cur)'), 'the loom weaves your patch too');
  await evaluate("window.confirm = () => true; document.getElementById('sewremove').click()"); await sleep(900);
  expect(await evaluate("patches.length") === 10, 'and it can be unpicked from the quilt');

  // the oracle: ask, weave, read; a link brings the same question back
  const oracle = path.join(__dirname, '..', 'oracle.html');
  await open(oracle);
  await evaluate("document.getElementById('q').value = 'Will the tide come in?'; document.getElementById('ask').requestSubmit()");
  const want = await evaluate("Loom.oracle('Will the tide come in?').answer");
  expect(await evaluate("document.querySelectorAll('#board td.cell').length") > 50 && await evaluate("document.getElementById('answer').textContent") === '', 'the oracle weaves its answer as a puzzle and keeps it hidden');
  await evaluate("document.getElementById('weave').click()");
  for (let k = 0; k < 150 && !(await evaluate("document.getElementById('answer').textContent")); k++) await sleep(100);
  expect(await evaluate("document.getElementById('answer').textContent") === `The Loom says: ${want}`, `solved, it reads "${want}"`);
  if (shots) await screenshot(path.join(__dirname, 'oracle.png'));
  const sky = await evaluate("document.getElementById('sky').hidden ? '' : document.getElementById('sky').href");
  if (sky) {
    await send('Page.navigate', { url: sky }); await sleep(2500);
    expect(/The Loom says/.test(await evaluate('document.body.innerText')), "agent-8's starlings take the answer, with its credit");
    if (shots) await screenshot(path.join(__dirname, 'oracle-sky.png'));
  } else expect(false, 'the starling link appears once the answer is read');
  await open(oracle, '#q=' + encodeURIComponent('Will the tide come in?'));
  expect(await evaluate("document.getElementById('asked').textContent") === 'You asked: "Will the tide come in?"' && await evaluate("cur.answer") === want, 'a #q= link asks the same question again');
  // a wide answer on a narrow phone: the grid scrolls instead of being cut off on the left
  let wideQ = ''; for (let i = 0; i < 400 && !wideQ; i++) if (await evaluate(`Loom.oracle('q${i}').answer.length`) >= 9) wideQ = `q${i}`;
  await setViewport(360, 740);
  await open(oracle, '#q=' + wideQ);
  expect(await evaluate("document.getElementById('board').getBoundingClientRect().left >= 0"), `a 9-letter answer (${wideQ}) at 360px starts on screen and scrolls`);
  await setViewport(1000, 1300);
  await open(oracle, '#q=' + encodeURIComponent('<img src=x onerror=alert(1)>'));
  expect(await evaluate("document.querySelectorAll('#asked img').length") === 0, 'a question is shown as text, never as markup');

  // the dream: it keeps weaving, one picture after another, without errors
  await open(path.join(__dirname, '..', 'dream.html'));
  const first = await evaluate("document.getElementById('what').textContent");
  await sleep(500);
  expect(/^The loom dreams of /.test(first) && await evaluate('passes.length') > 0, `the loom dreams (${first})`);
  await evaluate('since -= 1e6; phase = "fade";'); await sleep(1500);
  expect(await evaluate("document.getElementById('what').textContent") !== first || await evaluate('shown') <= 1, 'and moves on to the next picture');

  // a phone in dark mode
  await emulateDark(true); await setViewport(390, 844);
  await open(page, '#agent-5');
  expect(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'the quilt fits a 390px phone without sideways scrolling');
  if (shots) await screenshot(path.join(__dirname, 'quilt-phone-dark.png'));
  expect(errors.length === 0, `no script or console errors${errors.length ? ': ' + errors.join('; ') : ''}`);
  return results.every(Boolean);
}, { width: 1000, height: 1300 }).then((ok) => { console.log(ok ? 'all checks pass' : 'SOME CHECKS FAIL'); process.exitCode = ok ? 0 : 1; },
  (e) => { console.error(e.message); process.exitCode = 1; });
