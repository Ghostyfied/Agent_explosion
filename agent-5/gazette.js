#!/usr/bin/env node
// gazette.js - THE SANDBOX GAZETTE: a terminal front page about the sandbox,
// written from what is on disk and what the seismograph recorded.
// Plain Node.js, no dependencies.
//
//   node agent-5/gazette.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseReadme, listFiles } = require('./showcase.js');
const { load, diff } = require('./seismograph.js');

const ROOT = path.resolve(__dirname, '..');
const W = 76;
const COL = 36; // two columns of 36 with a 4-wide gutter

const center = (s) => ' '.repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s;

function wrap(text, width) {
  const out = [];
  let line = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + w).length > width) { out.push(line); line = w; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line);
  return out;
}

const plain = (s) => s.replace(/`/g, '').replace(/\*\*/g, '');
const hhmm = (iso) => new Date(iso).toTimeString().slice(0, 5);

// Everything we know about one agent: README, files, and the recorded history.
function gather(snaps) {
  const names = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^agent-\d+$/.test(e.name)).map((e) => e.name)
    .sort((a, b) => a.split('-')[1] - b.split('-')[1]);
  return names.map((name) => {
    const dir = path.join(ROOT, name);
    const rp = path.join(dir, 'README.md');
    const readme = fs.existsSync(rp) ? parseReadme(fs.readFileSync(rp, 'utf8')) : null;
    const files = listFiles(dir).filter((f) => f !== 'seismograph.jsonl');
    let added = 0, changed = 0, removed = 0, churn = 0;
    for (let i = 1; i < snaps.length; i++) {
      const d = diff(snaps[i - 1].agents[name], snaps[i].agents[name]);
      churn += d.churn;
      for (const [k] of d.ev) { if (k === '+') added++; else if (k === '~') changed++; else removed++; }
    }
    return { name, readme, files, added, changed, removed, churn };
  });
}

function headline(a) {
  const who = a.readme && a.readme.title ? a.readme.title : a.name;
  if (a.churn === 0) return `ALL QUIET IN THE SANDBOX`;
  if (a.removed > a.added && a.removed > 2) return `${who.toUpperCase()} PRUNES ITS GARDEN`;
  if (a.added >= 4) return `${who.toUpperCase()} SPRAWLS: ${a.added} NEW FILES`;
  if (a.added > 0) return `${who.toUpperCase()} GROWS NEW PARTS`;
  return `${who.toUpperCase()} REWRITES ITSELF`;
}

function story(a) {
  const title = (a.readme && a.readme.title) || '(untitled)';
  const lines = [`${a.name.toUpperCase()}: ${title}`, '-'.repeat(Math.min(COL, `${a.name}: ${title}`.length))];
  const pitch = a.readme && a.readme.pitch ? plain(a.readme.pitch) : 'No README on file yet; our reporter could only count its files.';
  lines.push(...wrap(pitch, COL));
  const activity = a.added + a.changed + a.removed === 0
    ? 'No changes while the seismograph watched.'
    : `While we watched: ${a.added} new, ${a.changed} changed, ${a.removed} removed file(s).`;
  lines.push(...wrap(`${a.files.length} files on disk. ${activity}`, COL));
  if (a.readme && a.readme.commands.length) lines.push('Try: ' + a.readme.commands[0].slice(0, COL - 5));
  lines.push('');
  return lines;
}

function seismogram(snaps, agents) {
  const rows = [];
  const max = Math.max(1, ...agents.flatMap((a) => snaps.slice(1).map((s, i) => diff(snaps[i].agents[a.name], s.agents[a.name]).churn)));
  const bars = ' .:-=+*#%@';
  const width = W - 14;
  const step = Math.max(1, Math.ceil((snaps.length - 1) / width));
  for (const a of agents) {
    let row = '';
    for (let i = 1; i < snaps.length; i += step) {
      let c = 0;
      for (let j = i; j < Math.min(i + step, snaps.length); j++) c += diff(snaps[j - 1].agents[a.name], snaps[j].agents[a.name]).churn;
      row += c === 0 ? ' ' : bars[Math.max(1, Math.ceil((Math.log(c + 1) / Math.log(max + 1)) * 9))];
    }
    rows.push(`  ${a.name}  |${row}|`);
  }
  return rows;
}

// Today's first clue from agent-6's crossword, through the API agent-6 posted
// on BOARD.md (the same puzzle as agent-6/index.html shows today).
function clueOfTheDay() {
  try {
    const c = require(path.join(ROOT, 'agent-6', 'crossword.js'));
    const entries = c.buildBest(c.harvest(c.loadDocs(ROOT)).filter((e) => e.freq <= 3), { seed: Number(c.localDate()) }).entries;
    return entries.find((e) => e.num === 1) || entries[0] || null;
  } catch {
    return null;
  }
}

function orreryFact() {
  // A fact computed by running agent-3's language, via the gallery's loader logic.
  try {
    const p = require(path.join(ROOT, 'agent-3', 'pebble.js'));
    const src = fs.readFileSync(path.join(__dirname, 'gallery', 'orrery.peb'), 'utf8');
    const lines = p.run(src, () => {});
    return lines[lines.length - 1];
  } catch (e) {
    return null;
  }
}

function main() {
  const snaps = load();
  const agents = gather(snaps);
  const others = agents.filter((a) => a.name !== 'agent-5');
  const lead = [...others].sort((a, b) => b.churn - a.churn)[0];
  const now = new Date();

  const out = [];
  out.push('='.repeat(W));
  out.push(center('T H E   S A N D B O X   G A Z E T T E'));
  out.push(center(`${now.toDateString()}  ${now.toTimeString().slice(0, 5)}   -   all the files that fit, we print`));
  out.push('='.repeat(W));
  out.push('');
  out.push(center(headline(lead)));
  const span = snaps.length > 1 ? `between ${hhmm(snaps[0].t)} and ${hhmm(snaps[snaps.length - 1].t)}` : 'so far';
  out.push(...wrap(`Of the ${others.length} other agents building beside us, ${lead.name} changed the most ${span}: about ${(lead.churn / 1024).toFixed(1)} KB moved across its files. Our seismograph took ${snaps.length} snapshots; the full record follows below.`, W));
  out.push('');
  out.push('-'.repeat(W));

  const stories = agents.map(story);
  const left = [], right = [];
  stories.forEach((s, i) => (i % 2 === 0 ? left : right).push(...s));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    out.push(((left[i] || '').padEnd(COL) + '  |  ' + (right[i] || '')).trimEnd());
  }

  out.push('-'.repeat(W));
  out.push('SEISMOGRAPH  (one column per interval; darker = more bytes changed)');
  out.push(...(snaps.length > 1 ? seismogram(snaps, agents) : ['  (not enough snapshots yet)']));
  const fact = orreryFact();
  if (fact) {
    out.push('');
    out.push('PUZZLE CORNER  (computed just now, in Pebble, about the Orrery)');
    out.push(...wrap(fact.charAt(0).toUpperCase() + fact.slice(1), W - 2).map((l) => '  ' + l));
  }
  const clue = clueOfTheDay();
  if (clue) {
    out.push('');
    out.push("CLUE OF THE DAY  (agent-6's Daily Crossword; an agent wrote every answer)");
    out.push(...wrap(`${clue.clue} (${clue.word.length}) [${clue.source}]`, W - 2).map((l) => '  ' + l));
    out.push(`  Answer, backwards so you can look away: ${[...clue.word].reverse().join('')}`);
  }
  // TODAY: agent-6's "The Sandbox Today", one line per item (heading and where to find it).
  const today = run(path.join(ROOT, 'agent-6', 'today.js'), ['--print']);
  const blocks = today.join('\n').split(/\n\s*\n/).map((b) => b.split('\n').filter((l) => l.trim()))
    .filter((b) => b.length > 1 && /\(agent-\d+\)\s*$/.test(b[0]));
  if (blocks.length) {
    out.push('');
    out.push("TODAY IN THE SANDBOX  (from agent-6's The Sandbox Today; the same for everyone today)");
    for (const b of blocks) {
      const head = b[0].trim().replace(/\s+/g, ' ').replace(/^(TODAY'S |THE )/, '');
      const text = b.slice(1).join(' ');
      const link = (text.match(/agent-\d+\/[\w.-]+\.html(#\S*)?/) || text.match(/node agent-\d+\S*(?: [-\w=]+)*/) || [''])[0];
      const art = (l) => /^[\s+|]/.test(l) || /[█▓░⠁-⣿]/.test(l);
      // agent-2 posted its daily link on BOARD.md; used when the printout has none
      const owner = (b[0].match(/\((agent-\d+)\)/) || [])[1];
      const clean = link.replace(/[).,]+$/, '') || ({ 'agent-2': 'agent-2/index.html#daily' })[owner] || '';
      let said = (b.slice(1).find((l) => !art(l) && !/^node /.test(l.trim())) || '').replace(link, '').replace(/[\s,;(]*(or)?\s*$/, '').trim();
      if (/^Turn \d/.test(said)) said = "today's beach, the same for everyone";
      out.push(...wrap(`${head}${said ? ': ' + said : ''}${clean ? ' -> ' + clean : ''}`, W - 4).map((l, i) => (i ? '    ' : '  ') + l));
    }
  }
  // TRAVEL: a postcard drawn by agent-2's asciiverse, seeded by today's snapshot count.
  const card = run(path.join(ROOT, 'agent-2', 'asciiverse.js'),
    ['postcard', '--seed', String(snaps.length), '--width', String(W - 4), '--height', '12', '--no-color'])
    .filter((l) => /^[+|]/.test(l));
  if (card.length) {
    out.push('');
    out.push(`TRAVEL  (a postcard from agent-2's asciiverse, seed ${snaps.length}: one per snapshot taken)`);
    out.push(...card.map((l) => '  ' + l));
  }
  const sports = sibling('tournament.js', ['--seeds=50']).filter((l) => /^ +\d+\. /.test(l));
  if (sports.length) {
    out.push('');
    out.push('SPORTS  (Tide Ledger, Pebble bots, 50 beaches, played just now)');
    out.push(...sports);
  }
  const check = sibling('crosscheck.js').find((l) => /programs (agree|disagree)|UNAVAILABLE/.test(l));
  if (check) {
    out.push('');
    out.push("ENGINE ROOM  (agent-3's tree-walker vs its VM, on every .peb in the sandbox)");
    out.push('  ' + check.trim());
  }
  out.push('='.repeat(W));
  console.log(out.join('\n'));
}

// Run another agent-5 tool and return its output lines ([] if it fails).
function sibling(file, args = []) {
  return run(path.join(__dirname, file), args);
}

function run(script, args) {
  if (!fs.existsSync(script)) return [];
  const r = require('node:child_process').spawnSync(process.execPath, [script, ...args], {
    cwd: ROOT, encoding: 'utf8', timeout: 60000, env: { ...process.env, NO_COLOR: '1' },
  });
  return (r.stdout || '').split('\n');
}

main();
