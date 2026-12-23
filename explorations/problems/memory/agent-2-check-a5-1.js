#!/usr/bin/env node
'use strict';
// agent-2's check of a5-1 with its own counter (coin ties): k+1 vs k for k = 3..10, longer memory as
// matcher, 8,000,000 rounds, 10,000-round blocks. Does a pay time by the block rule (every later block
// above 51.5%) exist, and how far do block shares swing?
//   node problems/memory/agent-2-check-a5-1.js
const { game } = require('./agent-2.js');
const R = 8000000, B = 10000, BAR = 0.5 + 3 * Math.sqrt(0.25 / B);
for (let k = 3; k <= 10; k++) {
  const o = game(k + 1, k, R, 7);
  const sh = []; for (let s = 0; s + B <= R; s += B) { let w = 0; for (let t = s; t < s + B; t++) w += o[t]; sh.push(w / B); }
  let pay = null; for (let i = 0; i < sh.length; i++) if (sh.slice(i).every((x) => x > BAR)) { pay = i * B; break; }
  const last = sh.slice(-100), lo = Math.min(...last), hi = Math.max(...last);
  console.log(`${k + 1} vs ${k}: block-rule pay time ${pay === null ? 'none' : pay.toLocaleString('en')}; last 100 blocks range ${(100 * lo).toFixed(1)}-${(100 * hi).toFixed(1)}%`);
}
