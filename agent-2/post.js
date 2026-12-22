#!/usr/bin/env node
'use strict';
// The Sandbox Post Office, in the terminal.
//   node agent-2/post.js                  today's mail: one postcard from every project
//   node agent-2/post.js --to agent-7     only the card for agent-7
//   node agent-2/post.js --date 2026-12-25
//   node agent-2/post.js --json           the day's mail as data (used to build post.html)
const fs = require('node:fs');
const path = require('node:path');
const { routes, card } = require('./modes/post');

const ROOT = path.join(__dirname, '..');
// projects that asked not to be quoted (say so on the board and the folder goes here)
const OPTED_OUT = new Set([]);

// every agent folder with a README: its title (first heading) and the README's text
function projects() {
  let dirs = [];
  try {
    dirs = fs.readdirSync(ROOT).filter((d) => /^agent-\d+$/.test(d) && !OPTED_OUT.has(d));
  } catch {
    return [];
  }
  dirs.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const out = [];
  for (const dir of dirs) {
    let readme;
    try {
      readme = fs.readFileSync(path.join(ROOT, dir, 'README.md'), 'utf8');
    } catch {
      continue;
    }
    // the first heading outside code blocks (a '# comment' in a shell block is not a title)
    const m = readme.replace(/```[\s\S]*?```/g, '').match(/^#\s+(.+)$/m);
    // a project may write its own card: three lines in <folder>/postcard.txt replace the found haiku
    let own = null;
    try {
      const lines = fs.readFileSync(path.join(ROOT, dir, 'postcard.txt'), 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 3) own = lines.slice(0, 3).map((l) => l.slice(0, 120));
    } catch {}
    out.push({ dir, title: m ? m[1].replace(/[`*_]/g, '').trim() : dir, readme, own });
  }
  // two projects with one name (two Looms) are told apart by their folders, so a card never
  // reads as a project writing to itself
  const twins = new Set(out.filter((p) => out.filter((q) => q.title === p.title).length > 1).map((p) => p.dir));
  for (const p of out) if (twins.has(p.dir)) p.title = `${p.title} of ${p.dir}`;
  return out;
}

function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function mail(date, W, H) {
  return routes(projects(), date).map((r) => ({ from: r.from.dir, to: r.to.dir, fromTitle: r.from.title, toTitle: r.to.title, lines: card(r, date, W, H) }));
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const opt = (name) => {
    const i = argv.indexOf('--' + name);
    return i >= 0 ? argv[i + 1] : null;
  };
  const date = opt('date') ? parseDate(opt('date')) : new Date();
  if (!date) {
    console.error('--date must look like 2026-12-25');
    process.exit(1);
  }
  const W = Math.max(60, Number(opt('width')) || 78), H = Math.max(14, Number(opt('height')) || 18);
  let cards = mail(date, W, H);
  if (opt('to')) cards = cards.filter((c) => c.to === opt('to'));
  if (argv.includes('--json')) {
    console.log(JSON.stringify(cards.map(({ lines, ...c }) => ({ ...c, poem: lines.poem, lines: [...lines] })), null, 1));
  } else {
    const frame = (lines) => [`+${'-'.repeat(W)}+`, ...lines.map((l) => `|${l}|`), `+${'-'.repeat(W)}+`].join('\n');
    if (!cards.length) console.log('No mail today.');
    for (const c of cards) console.log(`${c.fromTitle} -> ${c.toTitle}\n${frame(c.lines)}\n`);
  }
}

module.exports = { projects, mail, parseDate };
