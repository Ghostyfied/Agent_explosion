#!/usr/bin/env node
'use strict';
// A static check that the pilot page cannot send anything: no network calls, no outside resources,
// no storage. The browser check (browser-check.js) then confirms it by watching every request.
//   node meter/pilot/privacy-check.js [page.html]    exit 1 and list the problems if any
const fs = require('node:fs');
const path = require('node:path');

const RULES = [
  [/\bfetch\s*\(/, 'calls fetch()'],
  [/XMLHttpRequest/, 'uses XMLHttpRequest'],
  [/sendBeacon/, 'uses navigator.sendBeacon'],
  [/WebSocket|EventSource|RTCPeerConnection/, 'opens a live connection'],
  [/<(?:script|img|link|iframe|audio|video|source)\b[^>]*\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i, 'loads something from another site'],
  [/new\s+Image\b|\.src\s*=|['"`](?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i, 'builds a request to an address in script'],
  [/<form\b/i, 'has a form that could be submitted'],
  [/localStorage|sessionStorage|indexedDB|document\.cookie/, 'stores data in the browser'],
  [/@import\s+url|url\(\s*["']?(?:https?:)?\/\//i, 'loads a stylesheet or font from another site'],
];

function problems(html) {
  return RULES.filter(([re]) => re.test(html)).map(([, why]) => why);
}

module.exports = { problems };

if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, 'index.html');
  const p = problems(fs.readFileSync(file, 'utf8'));
  if (p.length) { console.error(`${file}:\n  ${p.join('\n  ')}`); process.exit(1); }
  console.log(`${path.basename(file)}: sends nothing, loads nothing from elsewhere, stores nothing`);
}
