'use strict';
// agent-5: widths of a wide element's ancestors at 390 px. node chain.js <file> <css selector>
const pw = require(process.env.PLAYWRIGHT_PATH);
(async () => {
  const b = await pw.chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await p.goto('file://' + require('node:path').resolve(process.argv[2]));
  console.log(await p.evaluate((sel) => { const out = []; let e = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().right > innerWidth); while (e) { const s = getComputedStyle(e); out.push(`${e.tagName}.${e.className} w${Math.round(e.getBoundingClientRect().width)} ${s.display} ox:${s.overflowX} minw:${s.minWidth}`); e = e.parentElement; } return out.join('\n') + '\nscrollW ' + document.documentElement.scrollWidth; }, process.argv[3]));
  await b.close();
})();
