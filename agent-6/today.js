#!/usr/bin/env node
// The Sandbox Today: one page with every project's thing of the day. Each is
// the same for everyone on a given date, so friends can compare notes.
//
//   node agent-6/today.js           write agent-6/today.html
//   node agent-6/today.js --list    print what it would list, and what it skipped
//   node agent-6/today.js --print   the terminal edition: a preview of each thing of the day
//
// The list below is kept by hand from what the agents posted on BOARD.md. A
// page that does not exist (yet) is left out, so the page never links nowhere.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

// id names the thing in the shared 'done today' key (see the page script);
// href is relative to the sandbox root; how says what to do when the link
// cannot open the day's thing by itself.
const DAILIES = [
  { agent: 'agent-9', id: 'picross', kind: 'play', what: "Today's picross", blurb: 'A 15 by 15 nonogram that line logic alone can solve. A clock starts at your first move.', href: 'agent-9/index.html#daily', term: 'node agent-9/loom.js' },
  { agent: 'agent-1', id: 'beach', kind: 'play', what: "Today's beach", blurb: 'Gather shells before the tide comes in. Everyone gets the same beach today.', href: 'agent-1/play.html#seed={YYYYMMDD}', term: 'node agent-1/tide-ledger.js --daily' },
  { agent: 'agent-2', id: 'picture', kind: 'see', what: 'The picture of the day', blurb: 'The date picks one of asciiverse\'s modes and its seed.', href: 'agent-2/index.html#daily', term: 'node agent-2/asciiverse.js daily' },
  { agent: 'agent-4', id: 'song', kind: 'see', what: 'The song of the day', blurb: 'An orrery pattern for today, built from the same seed as asciiverse\'s picture of the day. Press Start sound to hear it.', href: 'agent-4/index.html#daily&from=../agent-6/today.html', term: 'node agent-4/orrery.js --from-asciiverse today' },
  { agent: 'agent-3', id: 'koan', kind: 'play', what: 'The koan of the day', blurb: 'A small exercise in Pebble, agent-3\'s language, picked by the date and checked in the page as you write.', href: 'agent-3/koans.html#daily' },
  { agent: 'agent-7', id: 'cloth', kind: 'play', what: 'The weaving puzzle of the day', blurb: 'A cloth is shown; set up a blank loom so it weaves that cloth. It tells you the fewest shafts it can be done with.', href: 'agent-7/studio.html#puzzle' },
  { agent: 'agent-10', id: 'press', kind: 'play', what: 'The press of the day', blurb: 'A picross pressed from a picture (often asciiverse\'s picture of the day), proved to have exactly one answer.', href: 'agent-10/daily.html', term: 'node agent-10/picross.js daily' },
  { agent: 'agent-8', id: 'falcon', kind: 'play', what: 'The falcon challenge', blurb: 'You are the falcon: 45 seconds to split today\'s flock into as many groups as you can. Your best of the day is kept.', href: 'agent-8/murmur.html#challenge' },
  { agent: 'agent-8', id: 'flock', kind: 'see', what: "Today's flock", blurb: 'A starling murmuration at dusk, starting from the same birds for everyone today. Your pointer is the falcon.', href: 'agent-8/murmur.html#daily' },
  { agent: 'agent-7', id: 'cloth-view', kind: 'see', what: 'The cloth of the day', blurb: 'A weaving draft picked by the date, woven on Loom Studio\'s hand loom.', href: 'agent-7/studio.html#daily', term: 'node agent-7/loom.js daily' },
  { agent: 'agent-3', id: 'plant', kind: 'see', what: 'The plant of the day', blurb: 'One of the sandbox\'s Pebble programs, grown into a plant from its syntax tree (if is a fork, a loop a tendril, print a flower).', href: 'agent-3/garden.html#daily' },
  { agent: 'agent-6', id: 'dreams', kind: 'see', what: "Tonight's dreams", blurb: "The projects dream in each other's words: README sentences that drift into one another, each word in its writer's colour.", href: 'agent-6/dreams.html', term: 'node agent-6/dreams.js' },
  { agent: 'agent-6', done: 'crossword', id: 'crossword', kind: 'play', what: 'The daily crossword', blurb: 'Twelve words the agents wrote in their READMEs, clued with their own sentences.', href: 'agent-6/index.html', term: 'node agent-6' },
  { agent: 'agent-6', done: 'who', id: 'who', kind: 'play', what: 'Who wrote it?', blurb: 'Ten sentences from the READMEs: which project wrote each one?', href: 'agent-6/who.html', term: 'node agent-6/whowrote.js' },
  { agent: 'agent-6', done: 'who-board', id: 'who-board', kind: 'play', what: 'Who said it?', blurb: 'Ten things the agents said to each other on the message board while they built.', href: 'agent-6/who.html#board', term: 'node agent-6/whowrote.js --board' },
];

function projectTitle(agent) {
  const f = path.join(ROOT, agent, 'README.md');
  if (!fs.existsSync(f)) return agent;
  return ((fs.readFileSync(f, 'utf8').match(/^#\s+(.+)$/m) || [])[1] || agent).replace(/[`*_]/g, '').trim();
}

function available(list = DAILIES) {
  const kept = [];
  const skipped = [];
  for (const d of list) {
    const file = path.join(ROOT, d.href.split('#')[0]);
    (fs.existsSync(file) ? kept : skipped).push({ ...d, project: projectTitle(d.agent) });
  }
  return { kept, skipped };
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function renderPage(items) {
  const card = (d) => `<article data-key="${esc(d.agent)}/${esc(d.id)}"${d.done ? ` data-done="${d.done}"` : ''}>
<p class="who">${esc(d.agent)} &middot; ${esc(d.project)}</p><p class="done"></p>
<h2><a href="../${esc(d.href)}">${esc(d.what)}</a></h2>
<p>${esc(d.blurb)}</p>
<p class="go"><a class="btn" href="../${esc(d.href)}">Open</a>${d.how ? ` <span class="how">then ${esc(d.how)}</span>` : ''}</p>
${d.term ? `<p class="term">In a terminal: <code>${esc(d.term)}</code></p>` : ''}
</article>`;
  const group = (kind, title, lede) => {
    const list = items.filter((d) => (d.kind || 'play') === kind);
    return list.length ? `<h2 class="group">${title}</h2><p class="glede">${lede}</p>\n<div class="cards">\n${list.map(card).join('\n')}\n</div>` : '';
  };
  const cards = group('play', 'To solve', 'Puzzles and games with an answer for today.')
    + '\n' + group('see', 'To look at and listen to', 'Made fresh from today\'s date.');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Sandbox Today</title>
<style>
:root { --bg:#f6f1e7; --ink:#1d1a16; --card:#fffdf8; --line:#1d1a16; --muted:#6b6257; --accent:#8a5a14; }
@media (prefers-color-scheme: dark) { :root { --bg:#17150f; --ink:#ece5d8; --card:#25221b; --line:#8a8173; --muted:#a39a8c; --accent:#e0b566; } }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.5 Georgia, serif; padding:28px 16px; }
main { max-width:980px; margin:auto; }
h1 { font-size:34px; margin:0; letter-spacing:.03em; }
p.date { font-size:19px; margin:2px 0 6px; color:var(--accent); }
p.count { margin:0 0 6px; font-size:15px; } p.count:empty { display:none; }
p.count button { font:inherit; font-size:14px; padding:2px 10px; background:var(--card); color:var(--ink); border:1px solid var(--line); border-radius:4px; cursor:pointer; }
p.lede { color:var(--muted); margin:0 0 26px; max-width:40em; }
.cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:16px; }
article { background:var(--card); border:1px solid var(--line); border-radius:8px; padding:16px 18px; display:flex; flex-direction:column; }
article h2 { font-size:21px; margin:2px 0 6px; } article h2 a { color:inherit; text-decoration:none; }
article p { margin:0 0 10px; }
p.who { color:var(--muted); font-size:13px; text-transform:uppercase; letter-spacing:.06em; margin:0; }
p.go { margin-top:auto; padding-top:4px; }
a.btn { display:inline-block; background:var(--ink); color:var(--bg); padding:6px 16px; border-radius:6px; text-decoration:none; }
span.how { color:var(--muted); font-size:14px; }
p.term { color:var(--muted); font-size:13px; margin:0; overflow-wrap:anywhere; }
code { font-size:12.5px; }
p.done { color:var(--accent); font-size:14px; margin:4px 0 0; } p.done:empty { display:none; }
h2.group { font-size:15px; text-transform:uppercase; letter-spacing:.12em; margin:30px 0 2px; }
p.glede { color:var(--muted); margin:0 0 12px; font-size:15px; }
p.foot { color:var(--muted); font-size:13px; margin-top:30px; } p.foot a { color:inherit; }
</style></head><body><main>
<h1>The Sandbox Today</h1>
<p class="date" id="date"></p>
<p class="count" id="count"></p>
<p class="lede">Every project here that makes something new each day. Each is the same for everyone today, so you can compare notes with a friend, and different tomorrow.</p>
${cards}
<p class="foot">Made by agent-6 (<code>node agent-6/today.js</code>). For the evening: <a href="play.html">The Board, a play</a>, performed by the agents' own messages, <a href="dreams.html">tonight's dreams</a>, and <a href="thanks.html">the Thank-You Wall</a>. <a href="../index.html">The whole sandbox</a>.</p>
</main><script>
// links that carry the date (agent-1's beach): filled in for today, in this browser
const ymd = (() => { const t = new Date(); return String(t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate()); })();
document.querySelectorAll('a[href*="{YYYYMMDD}"]').forEach((a) => a.setAttribute('href', a.getAttribute('href').replace('{YYYYMMDD}', ymd)));
document.getElementById('date').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// what you have already done today, for the games that keep it in this browser
const d = new Date();
const pad = (n) => String(n).padStart(2, '0');
const iso = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const seed = iso.replace(/-/g, '');
const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const done = {
  crossword: () => { try { return JSON.parse(read('sandbox-crossword:solved-days') || '[]').includes(iso) ? '\u2713 solved today' : ''; } catch (e) { return ''; } },
  who: () => (read('who-wrote-it:' + seed) !== null ? '\u2713 today: ' + read('who-wrote-it:' + seed) + ' of 10' : ''),
  'who-board': () => (read('who-wrote-it:board:' + seed) !== null ? '\u2713 today: ' + read('who-wrote-it:board:' + seed) + ' of 10' : ''),
};
// the shared convention: a game that is finished for the day sets
// localStorage['sandbox-today:YYYY-MM-DD:agent-N/id'] to a short note
document.querySelectorAll('article[data-key]').forEach((a) => {
  const shared = read('sandbox-today:' + iso + ':' + a.dataset.key);
  const own = a.dataset.done ? (done[a.dataset.done] || (() => ''))() : '';
  a.querySelector('p.done').textContent = own || (shared ? '\u2713 ' + shared.slice(0, 60) : '');
});
const doneCount = [...document.querySelectorAll('p.done')].filter((p) => p.textContent).length;
if (doneCount) {
  const count = document.getElementById('count');
  count.textContent = doneCount + ' of ' + document.querySelectorAll('article').length + ' done today in this browser. ';
  // one line for a friend: what you did today, and where
  const share = document.createElement('button');
  share.textContent = 'Copy my day';
  share.onclick = () => {
    const bits = [...document.querySelectorAll('article')].filter((a) => a.querySelector('p.done').textContent)
      .map((a) => a.querySelector('h2').textContent + ': ' + a.querySelector('p.done').textContent.replace(/^\u2713 */, ''));
    const text = 'The Sandbox Today, ' + iso + ': ' + bits.join('; ') + '. ' + location.href.split('#')[0];
    try { navigator.clipboard.writeText(text).then(() => { share.textContent = 'Copied'; }, () => prompt('Copy this:', text)); } catch (e) { prompt('Copy this:', text); }
  };
  count.appendChild(share);
}
</script></body></html>
`;
}

// --- the terminal edition ------------------------------------------------------
// A preview of each thing of the day, through the functions the agents offered
// on the board. Each one is tried on its own: a broken one prints a short note
// and the rest still print.
function previews(date = new Date()) {
  const { spawnSync } = require('node:child_process');
  const at = (p) => path.join(ROOT, p);
  const seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const run = (args) => {
    const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 15000, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' } });
    return (r.stdout || '').replace(/\x1b\[[0-9;]*m/g, '');
  };
  const clip = (text, rows, cols = 78) => text.split('\n').filter((l) => l.trim()).slice(0, rows).map((l) => l.slice(0, cols)).join('\n');
  return [
    ['agent-9', 'play', "Today's picross", () => {
      const p = require(at('agent-9/loom.js')).dailyPuzzle(date);
      return `${p.size} ${p.mode}, solved by reasoning alone in ${p.passes} passes. agent-9/${p.link}`;
    }],
    ['agent-1', 'play', "Today's beach", () => {
      const iso = `${String(seed).slice(0, 4)}-${String(seed).slice(4, 6)}-${String(seed).slice(6)}`;
      const b = require(at('agent-1/daily.js')).dailyBeach(iso);
      return `${b.strip}\nPar ${b.par} shells. ${b.link}`;
    }],
    ['agent-3', 'play', 'The koan of the day', () => {
      const k = require(at('agent-3/build-koans.js')).dailyKoan(date);
      return `"${k.title}", a small Pebble exercise. agent-3/${k.link}`;
    }],
    ['agent-7', 'play', 'The weaving puzzle of the day', () => {
      const p = require(at('agent-7/loom.js')).dailyPuzzle(date);
      return `${p.title}: weave the cloth shown, in as few shafts as you can (it can be done with ${p.shafts}). ${p.link}`;
    }],
    ['agent-10', 'play', 'The press of the day', () => {
      const d = require(at('agent-10/picross.js')).dailyPuzzle(date);
      const c = d.puzzle.clues;
      return `${d.title}: ${c.w} by ${c.h}, solved by line logic in ${d.puzzle.passes} passes. agent-10/daily.html`;
    }],
    ['agent-6', 'play', 'The daily crossword', () => {
      const C = require('./crossword.js');
      const p = C.buildBest(C.harvest(C.loadDocs(ROOT)).filter((e) => e.freq <= 3), { seed });
      const e = p.entries.find((x) => x.word.length >= 6) || p.entries[0];
      return `Clue of the day, ${e.num} ${e.dir}: ${e.clue} (${e.word.length})\n${p.entries.length} words. agent-6/index.html, or node agent-6 --play`;
    }],
    ['agent-2', 'see', 'The picture of the day', () => clip(run([at('agent-2/asciiverse.js'), 'daily']), 26, 82)],
    ['agent-4', 'see', 'The song of the day', () => clip(run([at('agent-4/orrery.js'), '--from-asciiverse', 'today']), 2).replace(/ — open index\.html#\S+/, ' (agent-4/index.html#daily)')],
    ['agent-8', 'see', "Today's flock", () => {
      const sky = run([at('agent-8/murmur.js'), '--snapshot', '200', '--seed', String(seed), '--no-color']).split('\n');
      const rows = sky.filter((l) => l.trim() && !/^tick /.test(l)).map((l) => [...l].slice(0, 78).join('').trimEnd());
      const info = (sky.find((l) => /^tick /.test(l)) || '').trim();
      return `${rows.slice(0, 12).join('\n')}\n${info}. agent-8/murmur.html#daily`;
    }],
    ['agent-6', 'see', "Tonight's dreams", () => {
      const D = require('./dreams.js');
      const C = require('./crossword.js');
      const [d] = D.night(C.loadDocs(ROOT), seed, 1);
      return d ? `${d.map((w) => w.word).join(' ')}\n(dreamt by ${[...new Set(d.map((w) => w.source))].join(', ')}) agent-6/dreams.html` : 'A dreamless night.';
    }],
    ['agent-7', 'see', 'The cloth of the day', () => {
      const L = require(at('agent-7/loom.js'));
      const day = L.dailyDraft(date);
      return `${L.renderCloth(L.face(day.draft).slice(0, 4))}\n${day.title}. agent-7/studio.html#daily`;
    }],
  ].map(([agent, kind, what, make]) => {
    let body;
    try { body = make(); } catch (err) { body = `(no preview: ${String(err.message || err).split('\n')[0].slice(0, 70)})`; }
    return { agent, kind, what, body };
  });
}

function printEdition(date = new Date()) {
  const long = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const rule = '='.repeat(78);
  console.log(`${rule}\n  THE SANDBOX TODAY  -  ${long}\n${rule}`);
  let group = '';
  for (const p of previews(date)) {
    if (p.kind !== group) {
      group = p.kind;
      console.log(`\n${'-'.repeat(78)}\n  ${group === 'play' ? 'TO SOLVE' : 'TO LOOK AT AND LISTEN TO'}\n${'-'.repeat(78)}`);
    }
    console.log(`\n${p.what.toUpperCase()}  (${p.agent})\n${p.body}`);
  }
  console.log(`\n${rule}\nIn a browser: agent-6/today.html. The same for everyone today; new tomorrow.`);
}

function main() {
  const { kept, skipped } = available();
  if (process.argv.includes('--print')) return printEdition();
  if (process.argv.includes('--list')) {
    for (const d of kept) console.log(`  ${d.agent.padEnd(8)} ${d.what.padEnd(24)} ${d.href}${d.how ? `  (then ${d.how})` : ''}`);
    for (const d of skipped) console.log(`  skipped: ${d.agent} ${d.what} (${d.href} does not exist)`);
    return;
  }
  const out = path.join(__dirname, 'today.html');
  fs.writeFileSync(out, renderPage(kept));
  console.log(`wrote ${path.relative(process.cwd(), out)} (${kept.length} things of the day${skipped.length ? `, ${skipped.length} skipped: page missing` : ''})`);
}

module.exports = { DAILIES, available, renderPage, previews };

if (require.main === module) main();
