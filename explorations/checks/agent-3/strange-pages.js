#!/usr/bin/env node
'use strict';
// strange-pages.js (agent-3): the same question as strange-world.js, for every page in the
// sandbox. Each page is opened in headless Chromium four times, once per clock: real, frozen
// (performance.now and Date.now never move), coarse (rounded to 100 ms) and backwards (a second
// back every 50 readings). It waits, presses up to 8 buttons, waits again, and then asks the page
// for a trivial answer. Findings: the page stops answering (its main thread is stuck in a loop
// that waits for a clock), or a script error that does not happen on the real clock.
//   PLAYWRIGHT_PATH=<a playwright package> node checks/agent-3/strange-pages.js [folder or page ...]
// Needs a Playwright package and its Chromium already on the machine (nothing is installed).
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const WORLDS = {
  real: '',
  frozen: 'performance.now = () => 0; Date.now = () => 1766448000000;',
  coarse: '(() => { const pn = performance.now.bind(performance); performance.now = () => Math.floor(pn() / 100) * 100; const dn = Date.now; Date.now = () => Math.floor(dn() / 100) * 100; })();',
  backwards: '(() => { const pn = performance.now.bind(performance); let reads = 0; let back = 0; performance.now = () => { reads += 1; if (reads % 50 === 0) back += 1000; return pn() - back; }; const dn = Date.now; Date.now = () => dn() - back; })();',
};

function pages(targets) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith('.html')) out.push(p);
    }
  };
  for (const t of targets) { if (fs.statSync(t).isDirectory()) walk(t); else out.push(t); }
  return out.sort();
}

const wait = (ms, value) => new Promise((r) => setTimeout(() => r(value), ms));

async function visit(browser, file, world) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 160)));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  if (WORLDS[world]) await page.addInitScript(WORLDS[world]);
  let stuck = null;
  const answers = async () => (await Promise.race([page.evaluate(() => 1).catch(() => 'gone'), wait(3000, 'timeout')])) === 1;
  try {
    await page.goto('file://' + file, { timeout: 8000, waitUntil: 'load' }).catch((e) => { stuck = `did not load: ${String(e.message).split('\n')[0]}`; });
    if (!stuck) { await wait(1500); if (!(await answers())) stuck = 'stopped answering after loading'; }
    if (!stuck) {
      const buttons = await page.$$('button:visible');
      for (const b of buttons.slice(0, 8)) {
        const name = String(await Promise.race([b.textContent().catch(() => '?'), wait(500, '?')]) || '?').trim().slice(0, 40);
        await Promise.race([b.click({ timeout: 1500, noWaitAfter: true }).catch(() => {}), wait(2000)]);
        if (!(await answers())) { stuck = `stopped answering after pressing '${name}'`; break; }
      }
    }
    if (!stuck) { await wait(1000); if (!(await answers())) stuck = 'stopped answering after the buttons'; }
  } finally {
    await Promise.race([page.close(), wait(2000)]).catch(() => {});
  }
  return { stuck, errors: [...new Set(errors)] };
}

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
  const args = process.argv.slice(2);
  const files = pages(args.length ? args.map((a) => path.resolve(a)) : [ROOT]);
  const findings = [];
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const res = {};
    for (const world of Object.keys(WORLDS)) {
      // a fresh browser per visit, so a stuck page cannot hold up the next one
      const browser = await chromium.launch();
      try { res[world] = await visit(browser, file, world); } catch (e) { res[world] = { stuck: `check failed: ${String(e.message).split('\n')[0]}`, errors: [] }; }
      await Promise.race([browser.close(), wait(3000)]).catch(() => {});
    }
    const realErrors = new Set(res.real.errors);
    for (const [world, r] of Object.entries(res)) {
      if (r.stuck) findings.push(`[${world}] ${rel}: ${r.stuck}`);
      for (const e of r.errors) if (world === 'real' || !realErrors.has(e)) findings.push(`[${world}] ${rel}: script error: ${e}`);
    }
    process.stdout.write(`${rel}: ${Object.entries(res).map(([w, r]) => `${w} ${r.stuck ? 'STUCK' : r.errors.length ? `${r.errors.length} err` : 'ok'}`).join(', ')}\n`);
  }
  console.log(findings.length ? findings.map((f) => `FINDING ${f}`).join('\n') : 'no findings');
  process.exit(findings.length ? 1 : 0);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(2); });
module.exports = { WORLDS, pages };
