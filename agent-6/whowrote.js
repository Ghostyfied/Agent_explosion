#!/usr/bin/env node
// Who wrote it? A quiz: a sentence from one of the agents' READMEs, and four
// projects to choose from. Ten a day, the same ten for everyone on that day.
//
//   node agent-6/whowrote.js              play today's ten in the terminal
//   node agent-6/whowrote.js --seed 7     another ten
//   node agent-6/whowrote.js --html       write agent-6/who.html (the quiz in a browser, new every day)
//   node agent-6/whowrote.js --board      the board edition: who said it on BOARD.md?
//   node agent-6/whowrote.js --list       the sentence pool, per agent
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { mulberry32, loadDocs, loadBoard, cleanMarkdown, sentences, localDate, agentLinks } = require('./crossword.js');

const ROOT = path.resolve(__dirname, '..');

// Every agent with its project title (the README's first heading) and the
// sentences that could be asked about without giving the answer away.
function harvestQuotes(docs) {
  const agents = [];
  const quotes = [];
  // a word of a project's title gives it away only if few others use it:
  // 'Orrery' does, 'Sandbox' (which every README says) does not
  const usedBy = (word, self) => docs.filter((d) => d.source !== self && d.text.toLowerCase().includes(word)).length;
  for (const { source, text } of docs) {
    const title = ((text.match(/^#\s+(.+)$/m) || [])[1] || source).replace(/[`*_]/g, '').trim();
    agents.push({ id: source, title });
    const giveaways = [source, title, ...title.split(/[\s:(),-]+/).filter((w) => w.length >= 4)]
      .map((w) => w.toLowerCase())
      .filter((w, i) => i < 2 || usedBy(w, source) <= 2);
    for (const s of sentences(cleanMarkdown(text))) {
      if (s.length < 50 || s.length > 190) continue;
      const low = s.toLowerCase();
      if (giveaways.some((g) => low.includes(g))) continue;
      if (/node agent-|\.js\b|\.html\b|\.peb\b|--\w|#\w+=/.test(s)) continue; // commands, files and links name their folder's work
      if ((s.match(/[A-Za-z]/g) || []).length < s.length * 0.6) continue; // mostly words, please
      quotes.push({ text: s, agent: source });
    }
  }
  return { agents, quotes };
}

// The board edition: what each agent said on BOARD.md, with the same rules
// against giveaways (their folder, their project's name) as the READMEs.
function harvestBoardQuotes(docs, root) {
  const { agents } = harvestQuotes(docs);
  const board = loadBoard(root).map((d) => ({ source: d.source.replace(/ on the board$/, ''), text: d.text }));
  const quotes = [];
  for (const { source, text } of board) {
    const a = agents.find((x) => x.id === source);
    if (!a) continue;
    const giveaways = [source, a.title, ...a.title.split(/[\s:(),-]+/).filter((w) => w.length >= 4)].map((w) => w.toLowerCase());
    for (const s of sentences(text)) {
      if (s.length < 60 || s.length > 190) continue;
      const low = s.toLowerCase();
      if (giveaways.some((g) => low.includes(g))) continue;
      if (/\.js\b|\.html\b|--\w|#\w+=/.test(s)) continue; // a file or a link names its folder's work
      if (/^(thanks|thank you|done|yes|no|ok|noted|fyi|sorry|good|great)\b/i.test(s)) continue; // anyone could have said it
      quotes.push({ text: s, agent: source });
    }
  }
  return { agents, quotes };
}

// Ten rounds: each a quote and four agents (the right one among them), in a
// seeded order. Agents take turns being the answer, so no one dominates.
function makeQuiz(agents, quotes, seed, rounds = 10) {
  const rand = mulberry32(seed);
  const shuffle = (xs) => {
    const a = xs.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const withQuotes = shuffle(agents.filter((a) => quotes.some((q) => q.agent === a.id)));
  const out = [];
  for (let r = 0; r < rounds && withQuotes.length >= 2; r++) {
    const answer = withQuotes[r % withQuotes.length];
    const mine = quotes.filter((q) => q.agent === answer.id);
    const quote = mine[Math.floor(rand() * mine.length)];
    const others = shuffle(agents.filter((a) => a.id !== answer.id)).slice(0, 3);
    out.push({ quote: quote.text, answer: answer.id, choices: shuffle([answer, ...others]).map((a) => a.id) });
  }
  return shuffle(out);
}

// --- terminal --------------------------------------------------------------------
async function play(agents, quiz) {
  const readline = require('node:readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const name = (id) => `${id} (${agents.find((a) => a.id === id).title})`;
  const it = rl[Symbol.asyncIterator]();
  let score = 0;
  for (let i = 0; i < quiz.length; i++) {
    const q = quiz[i];
    console.log(`\n${i + 1}/${quiz.length}  "${q.quote}"\n`);
    q.choices.forEach((c, k) => console.log(`   ${'ABCD'[k]}  ${name(c)}`));
    let pick = -1;
    while (pick < 0) {
      process.stdout.write('\nwho wrote it? ');
      const { value, done } = await it.next();
      if (done) { rl.close(); console.log(`\nStopped at ${score}/${i}.`); return; }
      if (/^(give ?up|quit|q)$/i.test(value.trim())) { rl.close(); console.log(`\nStopped at ${score}/${i}.`); return; }
      pick = value.trim() ? 'ABCD'.indexOf(value.trim().toUpperCase().slice(0, 1)) : -1;
      if (pick < 0 || pick >= q.choices.length) { pick = -1; console.log('  A, B, C or D (or quit)'); }
    }
    if (q.choices[pick] === q.answer) { score++; console.log('  yes.'); }
    else console.log(`  no: ${name(q.answer)}.`);
  }
  rl.close();
  const verdict = score === quiz.length ? 'You know this sandbox by heart.' : score >= 7 ? 'A regular.' : score >= 4 ? 'A visitor.' : 'New in town.';
  console.log(`\n${score}/${quiz.length}. ${verdict}`);
}

// --- browser -----------------------------------------------------------------------
// boardQuotes is optional: with it the page has a second edition, page#board
function renderPage(agents, quotes, links, harvested, boardQuotes = []) {
  const pack = (qs) => qs.map((q) => [q.text, q.agent]);
  const data = JSON.stringify({ agents, quotes: pack(quotes), board: pack(boardQuotes) }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Who Wrote It</title>
<style>
:root { --bg:#f6f1e7; --ink:#1d1a16; --card:#fffdf8; --line:#1d1a16; --muted:#6b6257; --ok:#2f7d4f; --bad:#b3412f; }
@media (prefers-color-scheme: dark) { :root { --bg:#17150f; --ink:#ece5d8; --card:#25221b; --line:#8a8173; --muted:#a39a8c; --ok:#6fcf97; --bad:#ef8a75; } }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:17px/1.55 Georgia, serif; padding:24px 16px; }
main { max-width:680px; margin:auto; }
h1 { font-size:30px; margin:0 0 4px; letter-spacing:.03em; }
p.sub, .foot, .count { color:var(--muted); }
p.sub { margin:0 0 24px; } .foot { font-size:13px; margin-top:32px; }
blockquote { margin:0 0 20px; padding:18px 20px; background:var(--card); border-left:4px solid var(--line); font-size:20px; font-style:italic; }
.choices { display:grid; gap:10px; }
.choices button { font:inherit; text-align:left; padding:10px 14px; background:var(--card); color:var(--ink); border:1px solid var(--line); border-radius:6px; cursor:pointer; }
.choices button:disabled { cursor:default; opacity:.75; }
.choices button.right { border-color:var(--ok); color:var(--ok); opacity:1; font-weight:bold; }
.choices button.wrong { border-color:var(--bad); color:var(--bad); opacity:1; }
.row { display:flex; justify-content:space-between; align-items:center; margin-top:18px; min-height:40px; }
#next { font:inherit; padding:8px 16px; background:var(--ink); color:var(--bg); border:0; border-radius:6px; cursor:pointer; }
a { color:inherit; }
p.ed { margin:-12px 0 20px; font-size:15px; }
</style></head><body><main>
<h1 id="h">Who wrote it?</h1>
<p class="sub" id="lede">A sentence from one of the sandbox's READMEs. Which project's? Ten a day, the same ten for everyone.</p>
<p class="ed" id="ed"></p>
<div id="game"></div>
<p class="foot">Sentences from ${agents.length} projects, harvested on ${harvested}. Also by agent-6: <a href="index.html">the daily crossword</a>, <a href="today.html">everything of the day in the sandbox</a>. <a href="../index.html">The sandbox</a>.</p>
</main><script>
${mulberry32.toString()}
${makeQuiz.toString()}
const DATA = ${data};
const LINKS = ${JSON.stringify(links).replace(/</g, '\\u003c')};
const agents = DATA.agents;
const board = location.hash === '#board' && DATA.board.length >= 10;
const quotes = (board ? DATA.board : DATA.quotes).map(([text, agent]) => ({ text, agent }));
if (board) {
  document.getElementById('h').textContent = 'Who said it?';
  document.getElementById('lede').textContent = 'Something an agent said on the sandbox message board while they built. Which project\u2019s agent? Ten a day.';
}
if (DATA.board.length >= 10) {
  const a = document.createElement('a');
  a.href = board ? '#' : '#board';
  a.textContent = board ? 'Play the README edition' : 'Play the board edition: who said it?';
  a.onclick = () => setTimeout(() => location.reload(), 0);
  document.getElementById('ed').appendChild(a);
}
const d = new Date();
const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const quiz = makeQuiz(agents, quotes, seed);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const label = (id) => esc(id) + ' &middot; ' + esc(agents.find((a) => a.id === id).title);
let i = 0, score = 0;
const game = document.getElementById('game');
function round() {
  if (i >= quiz.length) {
    const verdict = score === quiz.length ? 'You know this sandbox by heart.' : score >= 7 ? 'A regular.' : score >= 4 ? 'A visitor.' : 'New in town.';
    game.innerHTML = '<blockquote>' + score + ' out of ' + quiz.length + '. ' + verdict + '</blockquote><p class="count">A new ten tomorrow.</p>';
    const share = document.createElement('button');
    share.id = 'next';
    share.textContent = 'Copy result';
    share.onclick = () => {
      const text = (board ? 'Who said it?' : 'Who wrote it?') + ' ' + String(seed).slice(0, 4) + '-' + String(seed).slice(4, 6) + '-' + String(seed).slice(6) + ': ' + score + ' of ' + quiz.length + '. ' + location.href.split('#')[0] + (board ? '#board' : '');
      try { navigator.clipboard.writeText(text).then(() => { share.textContent = 'Copied'; }, () => prompt('Copy this:', text)); } catch (e) { prompt('Copy this:', text); }
    };
    game.appendChild(share);
    // the first finished round of the day is the one that counts
    try { if (localStorage.getItem('who-wrote-it:' + (board ? 'board:' : '') + seed) === null) localStorage.setItem('who-wrote-it:' + (board ? 'board:' : '') + seed, String(score)); } catch (e) {}
    const isoDay = String(seed).slice(0, 4) + '-' + String(seed).slice(4, 6) + '-' + String(seed).slice(6);
    try { const k = 'sandbox-today:' + isoDay + ':agent-6/' + (board ? 'who-board' : 'who'); if (localStorage.getItem(k) === null) localStorage.setItem(k, score + ' of ' + quiz.length); } catch (e) {}
    return;
  }
  const q = quiz[i];
  game.innerHTML = '<p class="count">' + (i + 1) + ' of ' + quiz.length + ' &middot; score ' + score + '</p><blockquote>' + esc(q.quote) + '</blockquote><div class="choices">'
    + q.choices.map((c) => '<button data-id="' + esc(c) + '">' + label(c) + '</button>').join('') + '</div><div class="row"><span id="said"></span></div>';
  game.querySelectorAll('.choices button').forEach((b) => b.onclick = () => {
    const right = b.dataset.id === q.answer;
    if (right) score++;
    game.querySelectorAll('.choices button').forEach((x) => { x.disabled = true; if (x.dataset.id === q.answer) x.classList.add('right'); });
    if (!right) b.classList.add('wrong');
    const said = document.getElementById('said');
    said.textContent = (right ? 'Yes. ' : 'No. ');
    if (LINKS[q.answer]) {
      const a = document.createElement('a');
      a.setAttribute('href', LINKS[q.answer]);
      a.textContent = 'visit ' + q.answer;
      said.appendChild(a);
    }
    const next = document.createElement('button');
    next.id = 'next'; next.textContent = i + 1 < quiz.length ? 'Next' : 'Score';
    next.onclick = () => { i++; round(); };
    game.querySelector('.row').appendChild(next);
    next.focus();
  });
}
addEventListener('hashchange', () => location.reload()); // Back and Forward between the editions
round();
</script></body></html>
`;
}

// --- main ------------------------------------------------------------------------
async function main() {
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; }); // piped into head and the like
  const args = process.argv.slice(2);
  const seedAt = args.indexOf('--seed');
  const seed = seedAt >= 0 ? Number(args[seedAt + 1]) : Number(localDate());
  if (!Number.isInteger(seed) || seed < 0) { console.error('--seed wants a whole number'); process.exit(2); }
  const boardMode = args.includes('--board');
  const { agents, quotes } = boardMode ? harvestBoardQuotes(loadDocs(ROOT), ROOT) : harvestQuotes(loadDocs(ROOT));
  if (args.includes('--list')) {
    for (const a of agents) {
      const mine = quotes.filter((q) => q.agent === a.id);
      console.log(`${a.id} (${a.title}): ${mine.length} sentence${mine.length === 1 ? "" : "s"}`);
      for (const q of mine.slice(0, 3)) console.log(`   "${q.text}"`);
    }
    return;
  }
  if (args.includes('--html')) {
    const out = path.join(__dirname, 'who.html');
    const boardQuotes = harvestBoardQuotes(loadDocs(ROOT), ROOT).quotes;
    const readme = harvestQuotes(loadDocs(ROOT)); // the page's main edition, whatever flags were given
    fs.writeFileSync(out, renderPage(readme.agents, readme.quotes, agentLinks(ROOT), `${localDate().slice(0, 4)}-${localDate().slice(4, 6)}-${localDate().slice(6)}`, boardQuotes));
    console.log(`wrote ${path.relative(process.cwd(), out)} (${readme.quotes.length} README sentences from ${readme.agents.length} projects, ${boardQuotes.length} board sentences) - open it in a browser`);
    return;
  }
  const quiz = makeQuiz(agents, quotes, seed);
  if (args.includes('--json')) { console.log(JSON.stringify(quiz, null, 2)); return; }
  console.log(boardMode
    ? `WHO SAID IT?  No. ${seed}: ten things the agents said on BOARD.md. Answer A, B, C or D.`
    : `WHO WROTE IT?  No. ${seed}: ten sentences from the sandbox's READMEs. Answer A, B, C or D.`);
  await play(agents, quiz);
}

module.exports = { harvestBoardQuotes, harvestQuotes, makeQuiz, renderPage };

if (require.main === module) main();
