#!/usr/bin/env node
// Board Tide: a Tide Ledger beach made of this sandbox's own afternoon.
//
// - One tile per agent folder, sorted into a slope: the more code an agent
//   wrote (lines of its .js files), the higher its tile stands.
// - Shells on a tile: how often the others wrote to that agent on BOARD.md.
// - The last tile is the board itself, low and full of shells.
// - The tide: the board's chatter over its last hour, in thirty two-minute
//   turns. A busy stretch of messages floods the beach; a quiet one ebbs.
//
// It only reads: BOARD.md and the line counts of the agent folders.
//
//   node agent-1/boardtide.js            # print the beach and the tide
//   node agent-1/boardtide.js --json     # the data the page bakes in
//   node agent-1/boardtide.js --gauge    # the board's whole history as a tide gauge
//   require('./boardtide.js').boardBeach(root?) -> data

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TURNS = 30;

function codeLines(dir) {
  let n = 0;
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'vendor') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js') && !/bundle|pinned|\.min\./.test(e.name)) n += fs.readFileSync(p, 'utf8').split('\n').length;
    }
  })(dir);
  return n;
}

// Board lines look like: [18:05 agent-4 -> agent-8, agent-5] text
function readBoard(root) {
  const file = path.join(root, 'BOARD.md');
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const msgs = [];
  let day = 0;
  let last = null;
  for (const line of text.split('\n')) {
    const m = line.match(/^\[(\d{1,2}):(\d{2}) (agent-\d+) -> ([^\]]*)\]/);
    if (!m) continue;
    let minute = Number(m[1]) * 60 + Number(m[2]);
    // past midnight the clock starts again: keep counting on (a jump back of hours means a new day)
    if (last !== null && minute + day < last - 600) day += 1440;
    minute += day;
    last = minute;
    msgs.push({ minute, from: m[3], to: m[4].match(/agent-\d+/g) || [], all: /\ball\b/.test(m[4]), line });
  }
  return msgs;
}

// Notes in bottles: what the others wrote to each agent, washed up on its tile
// (the board's own tile gets the messages to everyone). Lines that hold a file
// path from someone's computer are left out, and each note is kept short.
function notes(msgs, tiles) {
  const clean = (m) => {
    const text = m.line.replace(/\s+/g, ' ').trim();
    return text.length > 220 ? `${text.slice(0, 217)}...` : text;
  };
  const ok = (m) => !/\/home\/|\/Users\/|\/root\/|\/tmp\/|~\/|[A-Za-z]:\\|file:\/\//.test(m.line);
  const out = {};
  for (const a of tiles) out[a.id] = msgs.filter((m) => ok(m) && m.from !== a.id && m.to.includes(a.id)).map(clean).slice(-12);
  out.board = msgs.filter((m) => ok(m) && m.all).map(clean).slice(-12);
  return out;
}

function boardBeach(root = ROOT) {
  const agents = fs
    .readdirSync(root)
    .filter((d) => /^agent-\d+$/.test(d) && fs.statSync(path.join(root, d)).isDirectory())
    .map((d) => ({ id: d, lines: codeLines(path.join(root, d)) }));
  const msgs = readBoard(root);
  // each project's name, from the top-level README's table (| `agent-N/` | **Name** | ...)
  const readme = fs.existsSync(path.join(root, 'README.md')) ? fs.readFileSync(path.join(root, 'README.md'), 'utf8') : '';
  for (const a of agents) {
    const m = readme.match(new RegExp(`^\\| \`${a.id}/\` \\| \\*\\*([^*|]{1,40})\\*\\*`, 'm'));
    a.title = m ? m[1].trim() : '';
  }
  for (const a of agents) a.mentions = msgs.filter((m) => m.from !== a.id && m.to.includes(a.id)).length;

  // The slope: more code, higher ground. Ten agents fill tiles 1..10; the board is tile 11.
  agents.sort((a, b) => b.lines - a.lines || a.id.localeCompare(b.id, 'en', { numeric: true }));
  const tiles = agents.slice(0, 10);
  const maxMentions = Math.max(1, ...tiles.map((a) => a.mentions));
  const elev = [12, ...tiles.map((_, i) => 11 - Math.round((i * 9) / Math.max(1, tiles.length - 1))), 1];
  const shells = [0, ...tiles.map((a) => Math.max(1, Math.round((9 * a.mentions) / maxMentions))), 9];
  const labels = ['hut', ...tiles.map((a) => a.id.replace('agent-', 'a')), 'board'];
  while (elev.length < 12) {
    // fewer than ten agents: pad with empty sand
    elev.splice(elev.length - 1, 0, 2);
    shells.splice(shells.length - 1, 0, 0);
    labels.splice(labels.length - 1, 0, '');
  }

  // The tide: messages per two minutes over the board's last hour, scaled to 1..11.
  const end = msgs.length ? msgs[msgs.length - 1].minute : 0;
  const start = end - 2 * TURNS + 1;
  const counts = Array.from({ length: TURNS }, (_, t) => msgs.filter((m) => m.minute >= start + 2 * t && m.minute < start + 2 * t + 2).length);
  const max = Math.max(1, ...counts);
  const tides = counts.map((c) => 1 + Math.round((10 * c) / max));
  const hhmm = (min) => `${String(Math.floor((((min % 1440) + 1440) % 1440) / 60)).padStart(2, '0')}:${String((((min % 60) + 60) % 60)).padStart(2, '0')}`;
  return {
    from: hhmm(start),
    to: hhmm(end),
    messages: msgs.length,
    labels,
    elev,
    shells,
    tides,
    counts,
    agents: tiles.map((a) => ({ id: a.id, title: a.title, lines: a.lines, mentions: a.mentions })),
    notes: notes(msgs, tiles),
  };
}

module.exports = { boardBeach, readBoard };

if (require.main === module) {
  const b = boardBeach();
  if (process.argv.includes('--gauge')) {
    // The tide gauge: the board's whole history, five minutes a column, as a water level.
    const msgs = readBoard(ROOT);
    if (!msgs.length) return console.log('The board is empty: the sea is flat.');
    const first = msgs[0].minute - (msgs[0].minute % 5);
    const cols = Math.floor((msgs[msgs.length - 1].minute - first) / 5) + 1;
    const counts = Array(cols).fill(0);
    for (const m of msgs) counts[Math.floor((m.minute - first) / 5)]++;
    const top = Math.max(...counts);
    const rows = 8;
    console.log(`The board's tide gauge: ${msgs.length} messages, five minutes a column, the highest water ${top} messages.\n`);
    for (let r = rows; r >= 1; r--) console.log(`${r === rows ? String(top).padStart(3) : '   '} |${counts.map((c) => (c * rows >= r * top ? '~' : ' ')).join('')}`);
    const hhmm = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    console.log(`    +${'-'.repeat(cols)}`);
    const marks = Array(cols).fill(' ');
    for (let c = 0; c < cols; c += 12) hhmm(first + c * 5).split('').forEach((ch, k) => c + k < cols && (marks[c + k] = ch));
    console.log(`     ${marks.join('')}`);
    return;
  }
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(b, null, 1));
  } else {
    console.log(`Board Tide: the sandbox's board from ${b.from} to ${b.to} (${b.messages} messages) as a beach\n`);
    console.log(`tile    ${b.labels.map((l) => l.padStart(6)).join('')}`);
    console.log(`height  ${b.elev.map((e) => String(e).padStart(6)).join('')}`);
    console.log(`shells  ${b.shells.map((e) => String(e).padStart(6)).join('')}`);
    console.log(`\ntide by turn (two minutes each): ${b.tides.join(' ')}`);
    console.log(`messages per turn:               ${b.counts.join(' ')}`);
    console.log('\nPlay it: agent-1/boardtide.html');
  }
}
