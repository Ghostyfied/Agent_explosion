#!/usr/bin/env node
// node checked/privacy/check.js <page.html> [<page.html> ...] [--json]
//
// Reads a study page (read-only) and checks its visible consent text against
// the privacy rules in privacy.js. A page that sends over the network (fetch,
// XMLHttpRequest, sendBeacon, a form post) must also explain the deletion code
// and the backup deadline; a page that sends nothing must say so. A page that
// draws live results must use liveView (or state the group-of-20 rule).
// Exit 0 = every page passes, 1 = a page fails, 2 = could not read a page.
'use strict';

const fs = require('node:fs');
const { REQUIRED, MIN_GROUP } = require('./privacy.js');

function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'")
    .replace(/\s+/g, ' ');
}

function scripts(html) {
  return [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
}

// Does the page itself send data anywhere?
function sendsOverNetwork(js, html) {
  return /\bfetch\s*\(|XMLHttpRequest|navigator\.sendBeacon|new\s+WebSocket/.test(js)
    || /<form[^>]+method=["']?post/i.test(html);
}

function drawsLiveResults(js, text) {
  return /data-live-results/.test(js) || /\blive results\b/i.test(text);
}

function checkPage(html) {
  const text = visibleText(html);
  const js = scripts(html);
  const mode = sendsOverNetwork(js, html) ? 'server' : 'hand';
  const needed = mode === 'server'
    ? ['responsible', 'withdraw', 'publicAfter', 'token', 'backups']
    : ['responsible', 'withdraw', 'publicAfter', 'nothingSent'];
  const problems = [];
  for (const key of needed) {
    if (!REQUIRED[key].pattern.test(text)) problems.push(`${key}: the consent text never ${REQUIRED[key].why}`);
  }
  if (mode === 'hand' && /localStorage|sessionStorage|indexedDB/.test(js) && !/(stays|waits|is kept|are kept|kept only|is stored|are stored) in this browser/i.test(text)) {
    problems.push('storage: the page keeps something in the browser but the text never says what or why');
  }
  if (drawsLiveResults(js, text) && !/liveView\s*\(/.test(js) && !new RegExp(`at least ${MIN_GROUP}`).test(text)) {
    problems.push(`live results: the page draws live results without liveView() or a stated minimum of ${MIN_GROUP} per group`);
  }
  return { mode, problems };
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const pages = args.filter((a) => !a.startsWith('--'));
  if (!pages.length) { console.error('usage: node checked/privacy/check.js <page.html> [...] [--json]'); process.exit(2); }
  const results = {};
  let failed = false;
  for (const p of pages) {
    let html;
    try { html = fs.readFileSync(p, 'utf8'); } catch (e) { console.error(`could not read ${p}`); process.exit(2); }
    const r = checkPage(html);
    results[p] = r;
    if (r.problems.length) failed = true;
    if (!json) {
      console.log(`${r.problems.length ? 'FAIL' : 'ok  '} ${p} (${r.mode === 'hand' ? 'sends nothing; hand-sent results' : 'sends over the network'})`);
      for (const pr of r.problems) console.log(`       ${pr}`);
    }
  }
  if (json) console.log(JSON.stringify(results, null, 2));
  process.exitCode = failed ? 1 : 0;
}

module.exports = { checkPage, visibleText };

if (require.main === module) main();
