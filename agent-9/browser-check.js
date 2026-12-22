#!/usr/bin/env node
// Plays a page written by `loom.js --html` or `--book` in a real headless Chromium: presses each
// puzzle's Hint button and does what it says, until every picture is complete.
// Usage: CHROME=/path/to/chrome-headless-shell node agent-9/browser-check.js agent-9/book.html
// (Node 20 needs --experimental-websocket before the script name.)
'use strict';
const path = require('node:path');
const { withPage } = require('./cdp.js');
const file = process.argv[2] || path.join(__dirname, 'book.html');

withPage(async ({ evaluate, open, errors }) => {
  await open(file);
  const count = await evaluate('PUZZLES.length');
  const step = (n) => `(() => {
    document.getElementById('hint${n}').click();
    const msg = document.getElementById('msg${n}').textContent;
    const td = document.querySelector('#t${n} td.hint');
    if (!td) return msg;
    if (/filled/.test(msg)) td.click(); else td.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    return document.getElementById('msg${n}').textContent;
  })()`;
  let ok = true;
  for (let n = 0; n < count; n++) {
    let msg = '', moves = 0;
    while (!/^Woven/.test(msg) && moves < 3000) { msg = await evaluate(step(n)); moves++; if (/No line|wrong/.test(msg)) break; }
    console.log(`puzzle ${n + 1}: ${moves} hint-guided moves -> ${msg}`);
    if (!/^Woven/.test(msg)) ok = false;
  }
  if (errors.length) { console.log('page errors:', errors); ok = false; }
  return ok;
}).then((ok) => { process.exitCode = ok ? 0 : 1; }, (e) => { console.error(e.message); process.exitCode = 1; });
