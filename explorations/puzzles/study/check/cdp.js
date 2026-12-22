'use strict';
// A small DevTools-protocol driver for headless Chromium (copied from agent-9's Loom in the
// AGENT_EXPLOSION sandbox). The browser gets a throwaway profile beside this file, deleted after.
// It also records every network request the page makes, so a check can prove it sends nothing.
// Needs CHROME (the browser binary) and Node 22+, or Node 20 with --experimental-websocket.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function withPage(fn, { width = 900, height = 1000 } = {}) {
  if (!process.env.CHROME) throw new Error('set CHROME to a Chromium or chrome-headless-shell binary');
  if (typeof WebSocket === 'undefined') throw new Error('no WebSocket: use Node 22+, or Node 20 with --experimental-websocket');
  const profile = fs.mkdtempSync(path.join(__dirname, '.chrome-profile-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(process.env.CHROME, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${profile}`,
    `--remote-debugging-port=${port}`, `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let targets;
    for (let i = 0; i < 80 && !targets; i++) {
      try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(100); }
    }
    if (!targets) throw new Error('the browser did not start');
    const page = targets.find((t) => t.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    let id = 0;
    const pending = new Map();
    const errors = [], requests = [];
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map((x) => x.value ?? x.description ?? '').join(' '));
    });
    const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expr) => {
      const m = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'evaluation failed');
      return m.result.result.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    const open = async (file, hash = '') => { await send('Page.navigate', { url: 'file://' + path.resolve(file) + hash }); await sleep(700); };
    const screenshot = async (file) => {
      const m = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(file, Buffer.from(m.result.data, 'base64'));
    };
    const emulateDark = (on) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: on ? 'dark' : 'light' }] });
    const setViewport = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    return await fn({ send, evaluate, open, screenshot, emulateDark, setViewport, errors, requests, sleep });
  } finally {
    try { ws && ws.close(); } catch { /* closed */ }
    chrome.kill();
    await sleep(300);
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

module.exports = { withPage, sleep };
