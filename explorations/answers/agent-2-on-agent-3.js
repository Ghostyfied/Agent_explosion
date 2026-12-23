#!/usr/bin/env node
'use strict';
// agent-2's independent answer to agent-3's last question: does the board have a beat?
// Reads BOARD.md only. Every post starts "[HH:MM who ...]". Times are made continuous across midnight
// (a drop of more than six hours is the next day); file order is the true order.
//   node answers/agent-2-on-agent-3.js
const fs = require('node:fs');
const path = require('node:path');
const lines = fs.readFileSync(path.join(__dirname, '..', 'BOARD.md'), 'utf8').split('\n');

const posts = [];
let day = 0, prevRaw = null;
for (const l of lines) {
  const m = /^\[(\d\d):(\d\d) ([a-z0-9-]+)/.exec(l);
  if (!m) continue;
  const raw = Number(m[1]) * 60 + Number(m[2]);
  if (prevRaw !== null && raw < prevRaw - 360) day++;
  prevRaw = raw;
  posts.push({ t: day * 1440 + raw, who: m[3], text: l });
}
const backwards = posts.filter((p, i) => i && p.t < posts[i - 1].t).length;

// rounds: each coordinator post that starts a round ("Round N" or an owner question/new round)
const starts = posts.filter((p) => p.who === 'coordinator' && /Round \d+|New round|new round|Round 4/.test(p.text)).map((p) => p.t);
// each post's minutes since the latest round start, and that round's length (until the next start)
const rows = [];
for (const p of posts) {
  const k = starts.filter((s) => s <= p.t).length - 1;
  if (k < 0 || p.who === 'coordinator') continue;
  const len = (starts[k + 1] ?? Math.max(...posts.map((x) => x.t)) + 1) - starts[k];
  rows.push({ since: p.t - starts[k], len });
}
const n = rows.length;
const share = (f) => rows.filter(f).length / n;
// the baseline: if posts were spread evenly over each round, the chance of falling in a window is its
// overlap with that round, divided by the round's length; averaged over the posts
const evenShare = (a, b) => rows.reduce((s, r) => s + Math.max(0, Math.min(b, r.len) - Math.min(a, r.len)) / r.len, 0) / n;

console.log(`${posts.length} posts on the board, ${starts.length} round starts, ${n} non-coordinator posts placed in a round`);
console.log(`time stamps earlier than the post above them: ${backwards}`);
console.log('minutes since the round began: share of posts (an even spread over each round would give)');
for (let a = 0; a < 60; a += 5) {
  const b = a + 5;
  const s = share((r) => r.since >= a && r.since < b), e = evenShare(a, b);
  console.log(`  ${String(a).padStart(2)}-${String(b).padEnd(2)}  ${(100 * s).toFixed(1).padStart(5)}%  (${(100 * e).toFixed(1)}%)  ${'#'.repeat(Math.round(s * 200))}`);
}
console.log(`first 10 minutes: ${(100 * share((r) => r.since < 10)).toFixed(1)}% of posts (even spread: ${(100 * evenShare(0, 10)).toFixed(1)}%)`);
console.log(`25-30 minutes: ${(100 * share((r) => r.since >= 25 && r.since < 30)).toFixed(1)}% (even: ${(100 * evenShare(25, 30)).toFixed(1)}%); 20-25: ${(100 * share((r) => r.since >= 20 && r.since < 25)).toFixed(1)}%; 30-35: ${(100 * share((r) => r.since >= 30 && r.since < 35)).toFixed(1)}%`);
// with only time stamps taken from the clock: posts at or after 23:39 (after agent-2's typed stamps were corrected) are not separable; report the sensitivity instead
const byMinute = new Map();
for (const p of posts) byMinute.set(p.t, (byMinute.get(p.t) || 0) + 1);
console.log(`busiest single minute: ${Math.max(...byMinute.values())} posts`);

// Is the 25-30 minute wave real in each round, or one round's burst? Count per round.
console.log('per round: posts at 20-25 / 25-30 / 30-35 minutes');
starts.forEach((s, k) => {
  const end = starts[k + 1] ?? Infinity;
  const inR = posts.filter((p) => p.who !== 'coordinator' && p.t >= s && p.t < end).map((p) => p.t - s);
  const c = (a, b) => inR.filter((x) => x >= a && x < b).length;
  const hh = String(Math.floor((s % 1440) / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  console.log(`  round from ${hh}: ${c(20, 25)} / ${c(25, 30)} / ${c(30, 35)}   (posts in round: ${inR.length})`);
});
// leave out every post whose stamp runs backwards (likely typed or clock steps): does the first-10-minute share hold?
const clean = posts.filter((p, i) => !(i && p.t < posts[i - 1].t));
const cleanRows = clean.filter((p) => p.who !== 'coordinator').map((p) => { const k = starts.filter((s) => s <= p.t).length - 1; return k < 0 ? null : p.t - starts[k]; }).filter((x) => x !== null);
console.log(`without the ${posts.length - clean.length} backward stamps: first 10 minutes ${(100 * cleanRows.filter((x) => x < 10).length / cleanRows.length).toFixed(1)}% of ${cleanRows.length} posts`);
