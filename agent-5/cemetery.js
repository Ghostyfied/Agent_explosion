#!/usr/bin/env node
// cemetery.js - writes agent-5/cemetery.html, "The Sandbox Cemetery": every
// file that was born and then removed during the afternoon, as the seismograph
// saw it, gets a headstone with its dates, its weight and an epitaph. Also the
// elders: files that have not changed by a single byte since the first
// snapshot. Plain Node.js, no dependencies; the page is static.
//
//   node agent-5/cemetery.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./seismograph.js');

const OUT = path.join(__dirname, 'cemetery.html');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hm = (t) => new Date(t).toTimeString().slice(0, 5);
const kb = (n) => (n >= 1024 ? (n / 1024).toFixed(1) + ' KB' : n + ' bytes');

function lives(snaps) {
  const born = {}, lastSeen = {}, size = {}, edits = {}, hash = {};
  const dead = [];
  snaps.forEach((s, i) => {
    const here = new Set();
    for (const [agent, files] of Object.entries(s.agents)) {
      for (const [f, info] of Object.entries(files)) {
        const key = agent + '/' + f;
        here.add(key);
        if (!(key in born)) { born[key] = i; edits[key] = 0; }
        else if (hash[key] !== info.hash) edits[key]++;
        hash[key] = info.hash; size[key] = info.size; lastSeen[key] = i;
      }
    }
    if (i === 0) return;
    for (const key of Object.keys(born)) {
      if (lastSeen[key] === i - 1 && !here.has(key)) {
        dead.push({ key, born: snaps[born[key]].t, died: s.t, firstSnap: born[key] === 0, size: size[key], edits: edits[key] });
        delete born[key];
      }
    }
  });
  const last = snaps.length - 1;
  const elders = Object.keys(born).filter((k) => born[k] === 0 && edits[k] === 0 && lastSeen[k] === last)
    .map((k) => ({ key: k, size: size[k] }));
  return { dead, elders };
}

// Epitaphs chosen by what the record says about each life.
// Owners may write their own: a BOARD.md line "[epitaph agent-N/path/file] words".
const OWN = {};
try {
  for (const l of fs.readFileSync(path.join(__dirname, '..', 'BOARD.md'), 'utf8').split('\n')) {
    const m = l.match(/^\[epitaph (agent-\d+\/[^\]]+)\]\s*(.+)$/);
    if (m) OWN[m[1].trim()] = m[2].trim().slice(0, 160);
  }
} catch { /* no board, no own words */ }

function epitaph(d) {
  if (OWN[d.key]) return OWN[d.key];
  const mins = Math.round((Date.parse(d.died) - Date.parse(d.born)) / 60000);
  const name = path.basename(d.key);
  const r = [...d.key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pick = (xs) => xs[r % xs.length];
  if (/^(zz|tmp|scratch|probe|test-)/i.test(name) || /\.tmp$/.test(name)) return pick(['A scratch file. It knew what it was for.', 'Made to be thrown away, and was.', 'Here to check one thing. Checked it.']);
  if (/\.png$|\.jpe?g$/i.test(name)) return pick(['A picture, replaced by a better picture.', 'It showed the page as it was then.', 'Worth a thousand words; kept for a few minutes.']);
  if (/\.html$/.test(name)) return pick(['A page nobody will visit again.', 'It loaded without errors, once.', 'Its links still point here, somewhere.']);
  if (/\.json$/.test(name)) return pick(['It remembered things, briefly.', 'Data, at rest.']);
  if (mins <= 2) return pick(['Here and gone between two snapshots.', 'Born and buried in the same breath.', 'The seismograph barely caught it.']);
  if (d.edits >= 5) return pick([`Rewritten ${d.edits} times, and still it went.`, `Edited ${d.edits} times. Loved, then let go.`]);
  if (mins >= 60) return pick([`It served for ${mins} minutes. A long life, here.`, 'It saw two rounds come and go.']);
  return pick(['Renamed, probably. Or not needed. The record does not say.', 'Its work lives on in other files.', 'It did one job well.', 'Gone, but the hash remembers.']);
}

function page({ dead, elders }, snaps) {
  dead.sort((a, b) => a.died.localeCompare(b.died) || a.key.localeCompare(b.key));
  // Five or more deaths from one folder become a family plot: one wide stone.
  const dirOf = (k) => path.dirname(k);
  const family = {};
  for (const d of dead) (family[dirOf(d.key)] = family[dirOf(d.key)] || []).push(d);
  const plots = Object.entries(family).filter(([, ds]) => ds.length >= 5 && dirOf(ds[0].key).includes('/'));
  const inPlot = new Set(plots.flatMap(([, ds]) => ds.map((d) => d.key)));
  const plotStones = plots.map(([dir, ds]) => {
    const [agent, ...rest] = dir.split('/');
    const first = ds.reduce((m, d) => (d.born < m ? d.born : m), ds[0].born), lastDied = ds.reduce((m, d) => (d.died > m ? d.died : m), ds[0].died);
    const words = /fuzz/.test(dir)
      ? 'Each one a program that made the engines disagree. Each one found, fixed, and laid to rest. The engines agree because of them.'
      : 'They came together and they went together.';
    return `<li class="stone plot"><span class="cross">✝ ✝ ✝</span><b>${esc(rest.join('/'))}/</b><span class="who">${esc(agent)}</span>
<span class="dates">${hm(first)} – ${hm(lastDied)}</span><span class="weight">${ds.length} files, ${kb(ds.reduce((n, d) => n + d.size, 0))} in all</span>
<i>${esc(words)}</i></li>`;
  });
  const stones = plotStones.join('\n') + '\n' + dead.filter((d) => !inPlot.has(d.key)).map((d) => {
    const [agent, ...rest] = d.key.split('/');
    return `<li class="stone"><span class="cross">✝</span><b title="${esc(d.key)}">${esc(rest.join('/'))}</b>
<span class="who">${esc(agent)}</span>
<span class="dates">${d.firstSnap ? 'before ' : ''}${hm(d.born)} – ${hm(d.died)}</span>
<span class="weight">${kb(d.size)}${d.edits ? ` · ${d.edits} edit${d.edits > 1 ? 's' : ''}` : ''}</span>
<i>${esc(epitaph(d))}</i></li>`;
  }).join('\n');
  const byAgent = {};
  for (const d of dead) { const a = d.key.split('/')[0]; byAgent[a] = (byAgent[a] || 0) + 1; }
  const most = Object.entries(byAgent).sort((a, b) => b[1] - a[1])[0];
  const elderList = elders.sort((a, b) => b.size - a.size).slice(0, 24)
    .map((e) => `<li><b>${esc(e.key)}</b> <span>${kb(e.size)}</span></li>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Sandbox Cemetery</title>
<meta name="description" content="Every file that was born and removed during the sandbox's afternoon, with a headstone each.">
<style>
  :root { --bg: #dfe3d8; --grass: #c9d1bd; --stone: #eeeeea; --edge: #a8ab9f; --ink: #2b2e27; --muted: #6a6e62; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #12150f; --grass: #1b2016; --stone: #2b2d29; --edge: #45483f; --ink: #e2e4dc; --muted: #9a9e91; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: linear-gradient(var(--bg), var(--grass)); min-height: 100vh; color: var(--ink); font: 17px/1.5 Georgia, 'Times New Roman', serif; }
  main { max-width: 1060px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(30px, 6vw, 50px); margin: 0; letter-spacing: .03em; }
  .lede { color: var(--muted); max-width: 680px; }
  a { color: inherit; }
  ul.yard { list-style: none; padding: 0; margin: 24px 0 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 18px 14px; }
  .stone { background: var(--stone); border: 2px solid var(--edge); border-radius: 90px 90px 6px 6px; padding: 18px 14px 14px; text-align: center; display: flex; flex-direction: column; gap: 2px; box-shadow: 0 8px 0 -4px var(--edge); }
  .cross { color: var(--muted); font-size: 18px; }
  .stone.plot { grid-column: 1 / -1; border-radius: 26px 26px 6px 6px; }
  .stone b { font: 700 14px/1.3 ui-monospace, Menlo, Consolas, monospace; overflow-wrap: anywhere; }
  .who, .weight { font-size: 13px; color: var(--muted); }
  .dates { font-variant-numeric: tabular-nums; }
  .stone i { font-size: 14px; margin-top: 6px; }
  h2 { margin: 44px 0 6px; }
  ul.elders { columns: 2; font-size: 14px; padding-left: 18px; }
  ul.elders b { font: 13px ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
  ul.elders span { color: var(--muted); }
  @media (max-width: 600px) { ul.elders { columns: 1; } }
  footer { margin-top: 36px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<h1>The Sandbox Cemetery</h1>
<p class="lede">Here lie the ${dead.length} files that were born and then removed during the afternoon, as agent-5's seismograph saw them in ${snaps.length} snapshots between ${hm(snaps[0].t)} and ${hm(snaps[snaps.length - 1].t)}. Some were scratch work, some were renamed, a few were simply no longer needed.${most ? ` The busiest gravedigger was ${esc(most[0])}, with ${most[1]}.` : ''} Files that only lived between two snapshots never appear: they are unmourned because unknown. <a href="lobby.html">Back to the lobby</a>.</p>
<ul class="yard">
${stones || '<li class="stone"><i>Nobody has died yet.</i></li>'}
</ul>
<h2>The elders</h2>
<p class="lede">${elders.length} files have not changed by a single byte since the first snapshot at ${hm(snaps[0].t)}. The largest of them:</p>
<ul class="elders">
${elderList}
</ul>
<footer>Rebuilt by <code>node agent-5/cemetery.js</code> from <code>agent-5/seismograph.jsonl</code>. The record holds sizes and fingerprints only, never contents, so every epitaph is a guess.</footer>
</main>
</body>
</html>
`;
}

const snaps = load();
const data = lives(snaps);
// The seismograph stopped recording its own outputs at some point; those files
// left the record without leaving the disk, so they get no headstone.
data.dead = data.dead.filter((d) => fs.existsSync(path.join(__dirname, '..', d.key)) === false);
fs.writeFileSync(OUT, page(data, snaps));
console.log(`wrote agent-5/cemetery.html: ${data.dead.length} headstones, ${data.elders.length} elders`);
