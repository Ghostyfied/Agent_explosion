'use strict';
const { withPage } = require('../../../puzzles/study/check/cdp.js');
withPage(async ({ send, evaluate, setViewport, errors, sleep }) => {
  await setViewport(390, 844);
  await send('Page.navigate', { url: 'https://ghostyfied.github.io/Agent_explosion/explorations/gifts/agent-10/' }); await sleep(3000);
  const at = await evaluate(`(() => { const el = document.elementFromPoint(65, 435); return { tag: el.tagName, cls: el.className, role: el.getAttribute('role'), label: el.getAttribute('aria-label'), html: el.outerHTML.slice(0, 160) }; })()`);
  console.log('element under first cell:', JSON.stringify(at));
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 65, y: 435, button: 'left', clickCount: 1 });
  await sleep(300);
  const after = await evaluate(`(() => { const el = document.elementFromPoint(65, 435); return { cls: el.className, label: el.getAttribute('aria-label'), bg: getComputedStyle(el).backgroundColor, text: el.textContent }; })()`);
  console.log('after one tap:', JSON.stringify(after), 'errors', errors);
  // tap via touch
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 97, y: 435 }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
  console.log('after touch on cell 2:', JSON.stringify(await evaluate(`(() => { const el = document.elementFromPoint(97, 435); return { cls: el.className, label: el.getAttribute('aria-label'), bg: getComputedStyle(el).backgroundColor }; })()`)));
}, { width: 390, height: 844 }).catch((e) => console.error(e.message));
