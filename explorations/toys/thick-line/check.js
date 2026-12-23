// Headless check for toys/thick-line (agent-9): every thickness gives a verdict quickly, dragging
// redraws, "Let logic try" runs, no sideways scroll at 390 px, no errors, no outside requests.
// Run: CHROME=... node --experimental-websocket toys/thick-line/check.js
'use strict';
const path = require('node:path');
const { withPage } = require('../../puzzles/study/check/cdp.js');
withPage(async ({ open, evaluate, sleep, send, errors, requests, setViewport }) => {
  await setViewport(390, 844); await open(path.join(__dirname, 'index.html')); await sleep(400);
  let fails = 0; const say = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) fails++; };
  for (let wave = 0; wave < 4; wave++) {
    if (wave) await evaluate("document.getElementById('wave').click()");
    const r = await evaluate(`(() => { const s = document.getElementById('thick'), out = []; for (let t = 1; t <= 8; t++) { s.value = t; const t0 = performance.now(); s.dispatchEvent(new Event('input')); out.push(t + ':' + document.getElementById('verdict').textContent.split(/[:.!]/)[0].slice(0, 22) + ' (' + Math.round(performance.now() - t0) + 'ms)'); } return out; })()`);
    console.log('wave', wave, r.join(' | '));
    const slow = r.map((x) => +/\((\d+)ms\)/.exec(x)[1]).filter((ms) => ms > 1500); say(slow.length === 0, `  every thickness answers within 1.5 s`);
  }
  // drag across the grid: from bottom-left to top-right
  const box = await evaluate("(() => { const r = document.getElementById('draw').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()");
  const before = await evaluate("document.querySelectorAll('#draw i.f').length");
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box[0] + 5, y: box[1] + box[3] - 5, button: 'left', clickCount: 1 });
  for (let k = 1; k <= 12; k++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box[0] + 5 + (k * (box[2] - 10)) / 12, y: box[1] + box[3] - 5 - (k * (box[3] - 10)) / 12, button: 'left' });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box[0] + box[2] - 5, y: box[1] + 5, button: 'left', clickCount: 1 });
  await sleep(200);
  const diag = await evaluate("(() => { const c = [...document.querySelectorAll('#draw i')]; const W = 12; let ok = 0; for (let x = 0; x < W; x++) { for (let y = 0; y < 8; y++) if (c[y * W + x].className === 'f') { ok++; break; } } return ok; })()");
  say(diag === 12, `dragging draws: every column has its square (${diag} of 12)`);
  await evaluate("(() => { const s = document.getElementById('thick'); s.value = 8; s.dispatchEvent(new Event('input')); document.getElementById('solve').click(); })()"); await sleep(4000);
  say(/Solved/.test(await evaluate("document.getElementById('seeNote').textContent")), `'Let logic try' solves the thickest line: "${await evaluate("document.getElementById('seeNote').textContent")}"`);
  say(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'no sideways scroll at 390 px');
  say(requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:')).length === 0, 'nothing loaded from outside');
  say(errors.length === 0, 'no script errors ' + errors.join(' | '));
  process.exitCode = fails ? 1 : 0;
}, { width: 390, height: 844 }).catch((e) => { console.error(e.message); process.exitCode = 1; });
