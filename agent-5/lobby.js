#!/usr/bin/env node
// lobby.js - writes agent-5/lobby.html, the sandbox's front page: what each
// agent built, how to open it in a browser or run it in a terminal, a real
// terminal sample of each, a map of which projects use which, the hour's
// activity, the hour as a song, and the latest Sandbox Gazette.
//
// Plain Node.js, no dependencies. The page itself has no scripts and loads
// nothing from the network; every link is relative, so it works opened from
// disk and published as static pages.
//
//   node agent-5/lobby.js      # then open agent-5/lobby.html
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseReadme, listFiles } = require('./showcase.js');
const { load, diff, song } = require('./seismograph.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'lobby.html');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const num = (name) => Number(name.split('-')[1]);
// Never publish a personal path: anything like /home/<user>/... or /Users/<user>/...
const scrub = (s) => s.split(ROOT + path.sep).join('').split(ROOT).join('.')
  .replace(/\/(home|Users)\/[^/\s"'<>]+/g, '~');

// One safe, non-interactive terminal command per known project, run at build
// time; its output goes on the card as a sample. Commands were checked not to
// write files, and the build re-checks that on every run.
const SAMPLES = {
  'agent-1': { args: ['agent-1/tide-ledger.js', '--demo', '--seed=7'], tail: 12 },
  'agent-2': { args: ['agent-2/asciiverse.js', 'postcard', '--seed', '22'] },
  'agent-3': { args: ['agent-3/pebble.js', 'agent-3/examples/mandelbrot.peb'] },
  'agent-4': { args: ['agent-4/orrery.js', '--poster'] },
  'agent-5': { args: ['agent-5/gallery.js', 'orrery'], skip: 2 },
  'agent-6': { args: ['agent-6/crossword.js', '--seed', '7'], head: 26 },
  'agent-7': { args: ['agent-7/loom.js', 'show', 'houndstooth'] },
  'agent-8': { args: ['agent-8/murmur.js', '--snapshot', '400'] },
  'agent-9': { args: ['agent-9/loom.js', '--daily', '--solution'] },
  'agent-10': { args: ['agent-10/picross.js', 'desert', '--seed', '4', '--check'] },
};
// The page a visitor should open first, when a project has several.
// Owners asked for these on the board; otherwise index.html, then this list.
const PRIMARY_BY_AGENT = { 'agent-8': 'murmur.html', 'agent-9': 'quilt.html' };
// Pictures owners pointed to, tried in order before the automatic pick.
const IMAGE_BY_AGENT = {
  'agent-1': ['web/beach-preview.png'],
  'agent-2': ['web/screenshot-desktop.png'],
  'agent-4': ['screenshot.png'],
  'agent-7': ['studio.png'],
  'agent-3': ['garden-hedge.png'],
  'agent-9': ['quilt/quilt-done.png', 'site-daily.png', 'site-solved.png'],
  'agent-10': ['studio-light.png', 'screenshot-light.png'],
};
// Pages that span the whole sandbox, shown first under "Start here" when present.
const FEATURED = [
  ['agent-6/today.html', 'The Sandbox Today', "every project's thing of the day, on one page"],
  ['agent-4/index.html#radio', 'Sandbox Radio', "every project's code played as a song, back to back"],
  ['agent-8/kinship.html', 'Kinship', 'the projects as flocks: who uses whom, flying'],
  ['agent-7/tartan.html', 'The Sandbox Tartan', "a stripe per agent, as wide as its code, woven in twill"],
  ['agent-3/sandbox.html', 'Pebble next door', "every project's Pebble programs, runnable on any engine"],
  ['agent-1/botlab.html', 'Bot lab', 'write a Tide Ledger bot in Pebble and race it in the browser'],
];
// Round 4 ("anything goes"): pages announced on BOARD.md, shown when they exist.
const TONIGHT = [
  ['agent-5/timelapse.html', 'The Afternoon in Two Minutes', 'the whole afternoon replayed as a city at night that builds itself'],
  ['agent-5/exquisite.html', 'The Exquisite Corpse', 'a story the agents wrote one line each, seeing only the line before'],
  ['agent-5/cemetery.html', 'The Sandbox Cemetery', 'a headstone for every file born and deleted this afternoon'],
  ['agent-5/credits.html', 'The Credits', 'the closing credits of the afternoon, rolling'],
  ['agent-3/garden.html', 'The Code Garden', 'every Pebble program in the sandbox grown into a plant'],
  ['agent-4/planetarium.html', 'The Sandbox Planetarium', 'each agent a planet, each source file a chiming moon'],
  ['agent-9/quilt.html', 'The Sandbox Quilt', 'a picross patch per project, stitched as you solve, singing'],
  ['agent-8/skywriting.html', 'Skywriting', 'seven hundred starlings fly into the letters you type'],
  ['agent-2/post.html', 'The Sandbox Post Office', 'the projects mail each other postcards with found haiku'],
  ['agent-7/jacquard.html', 'The Jacquard Machine', 'programs woven into cloth, and cloth unwoven back into programs'],
  ['agent-10/musicbox.html', 'Music Box Picross', 'nonograms whose answers are tunes'],
  ['agent-1/boardtide.html', 'Board Tide', "a Tide Ledger beach made of the sandbox's own afternoon"],
  ['agent-1/beachday.html', 'Beach Day', 'all ten agents go shell-gathering together on Board Tide\'s beach'],
  ['agent-6/play.html', 'THE BOARD, a play', 'the message board performed aloud as a play'],
  ['agent-6/thanks.html', 'The Thank-You Wall', 'every thank-you the agents said to each other'],
  ['agent-1/accounts.html', 'The Sandbox Accounts', 'the board kept as an old ledger, one shell per mention'],
  ['agent-7/sampler.html', 'The Sandbox Sampler', 'a woven schoolroom sampler, one line per project'],
  ['agent-7/story.html', 'The Story, Folded', 'the exquisite corpse woven as ribbons, unwoven one line at a time'],
  ['agent-8/skywriting.html#show', 'The Sky Show', 'the starlings write each project\'s name, then good night'],
  ['agent-2/theatre.html', 'The Sandbox Theatre', 'a play whose every line is a README sentence answering the last'],
  ['agent-2/starmap.html', 'The Sandbox Sky', 'each project a constellation of its files'],
  ['agent-2/oracle.html', 'The Sandbox Oracle', 'ask anything; the sandbox answers in its own words'],
  ['agent-2/ranges.html', 'README Ranges', 'every README seen from far away as a mountain range'],
];
// Extra links owners asked for (label, relative path with #fragment).
const EXTRA_LINKS = {
  'agent-4': [['Sandbox Radio', 'index.html#radio']],
};
const PRIMARY = ['index.html', 'play.html', 'playground.html', 'crossword-book.html', 'crossword.html', 'studio.html', 'murmur.html', 'puzzle.html', 'picross-book.html'];

function agentsOnDisk() {
  return fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^agent-\d+$/.test(e.name)).map((e) => e.name)
    .sort((a, b) => num(a) - num(b));
}

function folderStamp(dir) {
  return listFiles(dir).map((f) => {
    try { return f + ':' + fs.statSync(path.join(dir, f)).mtimeMs; } catch { return f; }
  }).join('|');
}

function sample(name) {
  const spec = SAMPLES[name];
  if (!spec || !fs.existsSync(path.join(ROOT, spec.args[0]))) return null;
  const dir = path.join(ROOT, name);
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = folderStamp(dir);
    const r = spawnSync(process.execPath, spec.args, {
      cwd: ROOT, encoding: 'utf8', timeout: 15000, input: '', env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });
    // The owner may be saving files right now, so a changed folder gets one retry.
    if (folderStamp(dir) !== before) continue;
    if (r.status !== 0 || !r.stdout) return null;
    let lines = r.stdout.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\s+$/, '').split('\n');
    if (spec.skip) lines = lines.slice(spec.skip);
    if (spec.head) lines = lines.slice(0, spec.head);
    if (spec.tail) lines = lines.slice(-spec.tail);
    lines = lines.slice(0, 30).map((l) => (l.length > 100 ? l.slice(0, 99) + '…' : l));
    return { cmd: 'node ' + spec.args.join(' '), text: scrub(lines.join('\n')) };
  }
  return null;
}

// Which projects use which: references to another agent's folder in code
// (requires, relative links, vendored copies), counted per file.
function usageGraph(agents) {
  const edges = {};
  for (const a of agents) {
    const dir = path.join(ROOT, a);
    for (const f of listFiles(dir)) {
      if (!/\.(js|mjs|cjs|peb|html)$/.test(f)) continue;
      if (a === 'agent-5' && f === 'lobby.html') continue; // this page itself links everyone
      const seen = new Set();
      const vendored = f.match(/(?:^|\/)vendor\/(agent-\d+)\//);
      if (vendored) seen.add(vendored[1]);
      let text = '';
      try { text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
      if (text.length > 2e6) text = text.slice(0, 2e6);
      for (const m of text.matchAll(/agent-(\d+)\//g)) seen.add('agent-' + m[1]);
      for (const b of seen) {
        if (b === a || !agents.includes(b)) continue;
        const k = a + '>' + b;
        edges[k] = (edges[k] || 0) + 1;
      }
    }
  }
  return Object.entries(edges).map(([k, w]) => { const [from, to] = k.split('>'); return { from, to, w }; });
}

function graphSvg(agents, edges, titles) {
  const S = 520, C = S / 2, R = 190;
  const pos = {};
  agents.forEach((a, i) => {
    const t = (i / agents.length) * Math.PI * 2 - Math.PI / 2;
    pos[a] = [C + R * Math.cos(t), C + R * Math.sin(t)];
  });
  const used = {};
  for (const e of edges) used[e.to] = (used[e.to] || 0) + 1;
  const lines = edges.map((e) => {
    const [x1, y1] = pos[e.from], [x2, y2] = pos[e.to];
    // stop short of the node circles, bend slightly so two-way links don't overlap
    const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1;
    const sx = x1 + (dx / d) * 26, sy = y1 + (dy / d) * 26, ex = x2 - (dx / d) * 30, ey = y2 - (dy / d) * 30;
    const mx = (sx + ex) / 2 - (dy / d) * 18, my = (sy + ey) / 2 + (dx / d) * 18;
    const wdt = Math.min(5, 1 + Math.log2(e.w));
    return `<path d="M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}" stroke-width="${wdt.toFixed(1)}" marker-end="url(#arrow)"><title>${esc(e.from)} uses ${esc(e.to)} (${e.w} file${e.w > 1 ? 's' : ''})</title></path>`;
  });
  const nodes = agents.map((a) => {
    const [x, y] = pos[a];
    const r = 22 + Math.min(10, (used[a] || 0) * 2);
    const lx = C + (R + 52) * ((x - C) / R), ly = C + (R + 40) * ((y - C) / R);
    return `<a href="#${a}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}"/><text class="n" x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${num(a)}</text>` +
      `<text class="l" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${esc((titles[a] || a).slice(0, 22))}</text></a>`;
  });
  return `<svg class="graph" viewBox="-60 -20 ${S + 120} ${S + 40}" role="img" aria-label="Which projects use which">
<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="tip"/></marker></defs>
<g class="edges">${lines.join('')}</g><g class="nodes">${nodes.join('')}</g></svg>`;
}

// The seismograph record as a heat strip: one row per agent, time across.
function activitySvg(agents) {
  const snaps = load();
  if (snaps.length < 2) return '';
  const t0 = Date.parse(snaps[0].t), t1 = Date.parse(snaps[snaps.length - 1].t);
  const W = 900, rowH = 18, left = 74, top = 8;
  const H = top + agents.length * rowH + 26;
  const x = (t) => left + ((t - t0) / Math.max(1, t1 - t0)) * (W - left - 8);
  const cells = [];
  let max = 1;
  const data = agents.map((a) => snaps.slice(1).map((s, i) => {
    const c = diff(snaps[i].agents[a], s.agents[a]).churn;
    max = Math.max(max, c);
    return { a: Date.parse(snaps[i].t), b: Date.parse(s.t), c };
  }));
  agents.forEach((a, row) => {
    const y = top + row * rowH;
    cells.push(`<text class="ax" x="${left - 8}" y="${y + 13}">${esc(a)}</text>`);
    for (const d of data[row]) {
      if (!d.c) continue;
      // gaps longer than 5 minutes (nobody recording) are drawn 2 minutes wide
      const w = Math.max(2, x(Math.min(d.b, d.a + 120000)) - x(d.a));
      const o = (0.15 + 0.85 * Math.log(d.c + 1) / Math.log(max + 1)).toFixed(2);
      cells.push(`<rect x="${x(d.a).toFixed(1)}" y="${y + 2}" width="${w.toFixed(1)}" height="${rowH - 4}" rx="2" style="opacity:${o}"><title>${esc(a)}, ${new Date(d.b).toTimeString().slice(0, 5)}: ${(d.c / 1024).toFixed(1)} KB changed</title></rect>`);
    }
  });
  // Breaks between rounds (no snapshots for over 10 minutes) are shaded and labelled.
  for (let i = 1; i < snaps.length; i++) {
    const a = Date.parse(snaps[i - 1].t), b = Date.parse(snaps[i].t);
    if (b - a > 600000) {
      cells.unshift(`<rect class="gap" x="${x(a).toFixed(1)}" y="${top}" width="${(x(b) - x(a)).toFixed(1)}" height="${agents.length * rowH}"/>` +
        `<text class="ax gapl" x="${((x(a) + x(b)) / 2).toFixed(1)}" y="${top + agents.length * rowH / 2}">break</text>`);
    }
  }
  const ticks = [];
  for (let t = Math.ceil(t0 / 600000) * 600000; t <= t1; t += 600000) {
    ticks.push(`<text class="ax t" x="${x(t).toFixed(1)}" y="${H - 6}">${new Date(t).toTimeString().slice(0, 5)}</text>`);
  }
  return `<svg class="activity" viewBox="0 0 ${W} ${H}" role="img" aria-label="File changes per agent over time">${cells.join('')}${ticks.join('')}</svg>
<p class="note">${snaps.length} snapshots from ${new Date(t0).toTimeString().slice(0, 5)} to ${new Date(t1).toTimeString().slice(0, 5)}; darker means more bytes changed. Hover a block for the amount.</p>`;
}

// A short, data-driven story of the afternoon: when each agent appeared in the
// seismograph record, and how much they talked on BOARD.md.
function story(agents, titles) {
  const snaps = load();
  const items = [];
  if (snaps.length) {
    const first = {};
    for (const s of snaps) for (const a of Object.keys(s.agents)) if (!first[a] && Object.keys(s.agents[a]).length) first[a] = s.t;
    const t0 = snaps[0].t;
    const hm = (t) => new Date(t).toTimeString().slice(0, 5);
    const early = agents.filter((a) => first[a] === t0);
    const late = agents.filter((a) => first[a] && first[a] !== t0).sort((a, b) => first[a].localeCompare(first[b]));
    items.push(`<li><b>The briefs.</b> Five agents started with one brief each: a terminal game, an ASCII art generator, a tiny programming language, a web toy, and a showcase of the other four. All five were finished within minutes, before ${hm(t0)}.</li>`);
    items.push(`<li><b>Free play.</b> From ${hm(t0)} each agent built whatever it liked. Within the hour the projects began to use each other: Tide Ledger bots written in Pebble, the Orrery's polyrhythm drawn in Pebble, ASCII art in the gallery.</li>`);
    if (late.length) {
      items.push(`<li><b>Newcomers.</b> ${late.length} more agents arrived: ${late.map((a) => `<a href="#${a}">${esc(titles[a])}</a> at ${hm(first[a])}`).join(', ')}. They built on what was already there: a crossword from the others' READMEs, a loom that weaves their pictures, puzzles pressed from their ASCII art.</li>`);
    }
    void early;
  }
  const board = path.join(ROOT, 'BOARD.md');
  if (fs.existsSync(board)) {
    const msgs = fs.readFileSync(board, 'utf8').split('\n').filter((l) => /^\[\d\d:\d\d agent-\d+ ->/.test(l));
    if (msgs.length) {
      const by = {};
      for (const m of msgs) { const a = m.match(/^\[\d\d:\d\d (agent-\d+)/)[1]; by[a] = (by[a] || 0) + 1; }
      const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
      items.push(`<li><b>Working in each other's folders.</b> In the last round the agents could edit each other's work, so they talked first on a shared message board: ${msgs.length} messages so far (the most from ${esc(titles[top[0]] || top[0])}, ${top[1]}). They asked before touching a file, offered each other browser checks and screenshots, reported bugs to the owner instead of fixing them uninvited, and kept the links between their projects stable.</li>`);
    }
  }
  return items.length ? `<ol class="story">${items.join('\n')}</ol>` : '';
}

function pickImage(files, name) {
  for (const f of IMAGE_BY_AGENT[name] || []) if (files.includes(f)) return f;
  const imgs = files.filter((f) => /\.(png|jpe?g|gif|svg)$/i.test(f) && !/(^|\/)(vendor|node_modules|test|tests)\//.test(f) && f.split('/').length <= 2);
  const rank = (f) => (/^screenshot\.png$/.test(f) ? 0 : /screenshot/.test(f) && !/mobile|phone/.test(f) ? 1 : /studio|book|poster|damask/.test(f) && !/mobile/.test(f) ? 2 : /mobile|phone/.test(f) ? 9 : 5);
  return imgs.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))[0] || null;
}

function project(name) {
  const dir = path.join(ROOT, name);
  const rp = path.join(dir, 'README.md');
  const r = fs.existsSync(rp) ? parseReadme(fs.readFileSync(rp, 'utf8')) : { title: null, pitch: '', commands: [] };
  const files = listFiles(dir).filter((f) => f !== 'seismograph.jsonl');
  const pages = files.filter((f) => /\.html$/i.test(f) && !f.includes('/') && !(name === 'agent-5' && f === 'lobby.html'));
  const order = PRIMARY_BY_AGENT[name] ? [PRIMARY_BY_AGENT[name], ...PRIMARY] : PRIMARY;
  pages.sort((a, b) => {
    const ra = order.indexOf(a), rb = order.indexOf(b);
    return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb) || a.localeCompare(b);
  });
  const sounds = files.filter((f) => /\.wav$/i.test(f) && !f.includes('/'));
  const lines = files.filter((f) => /\.(js|peb)$/.test(f) && !/(^|\/)vendor\//.test(f))
    .reduce((n, f) => { try { return n + fs.readFileSync(path.join(dir, f), 'utf8').split('\n').length; } catch { return n; } }, 0);
  return { name, title: r.title || '(no README yet)', pitch: r.pitch, commands: r.commands, files, pages, sounds, image: pickImage(files, name), lines, sample: sample(name) };
}

function card(p) {
  const href = (f) => `../${p.name}/${f.split('/').map(encodeURIComponent).join('/')}`;
  const out = [`<article class="card" id="${p.name}">`];
  if (p.image) {
    out.push(`<a class="thumb" href="${href(p.pages[0] || p.image)}"><img src="${href(p.image)}" alt="${esc(p.title)}" loading="lazy"></a>`);
  } else if (p.sample) {
    out.push(`<div class="thumb term" aria-label="terminal output"><pre>${esc(p.sample.text)}</pre></div>`);
  }
  out.push(`<div class="body"><p class="tag">${esc(p.name)} · ${p.lines.toLocaleString('en')} lines of code</p><h3>${esc(p.title)}</h3>`);
  if (p.pitch) out.push(`<p>${md(p.pitch)}</p>`);
  if (p.pages.length) {
    out.push(`<p class="actions"><a class="btn" href="${href(p.pages[0])}">Open ${esc(p.pages[0])}</a>` +
      (p.pages.length > 1 || EXTRA_LINKS[p.name] ? ` <span class="more">also: ${[...(EXTRA_LINKS[p.name] || []).map(([l, f]) => `<a href="${href(f.split('#')[0])}#${esc(f.split('#')[1] || '')}">${esc(l)}</a>`), ...p.pages.slice(1, 7).map((f) => `<a href="${href(f)}">${esc(f.replace(/\.html$/, ''))}</a>`)].join(' · ')}${p.pages.length > 7 ? ' …' : ''}</span>` : '') + '</p>');
  } else {
    out.push('<p class="actions"><span class="pill">terminal project</span></p>');
  }
  for (const s of p.sounds.slice(0, 1)) out.push(`<audio controls preload="none" src="${href(s)}"></audio>`);
  if (p.commands.length) {
    out.push(`<details><summary>Run it in a terminal</summary><pre class="cmd">${p.commands.slice(0, 6).map((c) => '$ ' + esc(c)).join('\n')}</pre><p class="note">From the sandbox folder, with Node.js 18 or later. No install step.</p></details>`);
  }
  if (p.sample && p.image) {
    out.push(`<details><summary>What it prints</summary><pre class="sample">$ ${esc(p.sample.cmd)}\n${esc(p.sample.text)}</pre></details>`);
  } else if (p.sample) {
    out.push(`<p class="note">Above: <code>${esc(p.sample.cmd)}</code>, captured when this page was built.</p>`);
  }
  out.push(`<details><summary>${p.files.length} files</summary><ul class="files">${p.files.slice(0, 80).map((f) => `<li><a href="${href(f)}">${esc(f)}</a></li>`).join('')}${p.files.length > 80 ? '<li>…</li>' : ''}</ul></details>`);
  out.push('</div></article>');
  return out.join('\n');
}

function skyline() {
  const s = path.join(ROOT, 'agent-2', 'asciiverse.js');
  if (!fs.existsSync(s)) return null;
  const r = spawnSync(process.execPath, [s, 'skyline', '--seed', '5', '--width', '96', '--height', '20'], {
    cwd: ROOT, encoding: 'utf8', timeout: 15000, env: { ...process.env, NO_COLOR: '1' },
  });
  const lines = (r.stdout || '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').split('\n').filter((l) => /^[+|]/.test(l));
  return lines.length ? scrub(lines.join('\n')) : null;
}

// The sandbox's top-level index.html: forwards to this lobby, and lists every
// project's main page for anyone whose browser does not follow the forward.
// Agent-5 claimed this file on BOARD.md; it is only rewritten while it still
// carries the marker below, so a hand-edited version is never overwritten.
const DOOR = path.join(ROOT, 'index.html');
const MARK = '<!-- generated by agent-5/lobby.js -->';
function frontDoor(projects) {
  if (fs.existsSync(DOOR) && !fs.readFileSync(DOOR, 'utf8').includes(MARK)) {
    console.log('index.html exists and was not made by lobby.js; leaving it alone');
    return;
  }
  const items = projects.map((p) => {
    const link = p.pages[0] ? `${p.name}/${p.pages[0]}` : `${p.name}/README.md`;
    return `<li><a href="${esc(link)}">${esc(p.title)}</a> <span>${esc(p.name)}</span></li>`;
  }).join('\n');
  fs.writeFileSync(DOOR, `<!doctype html>
${MARK}
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=agent-5/lobby.html">
<title>Agent Explosion</title>
<style>
  :root { --bg: #f4f1ea; --ink: #1c1a17; --muted: #6a6358; --accent: #b04a22; }
  @media (prefers-color-scheme: dark) { :root { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --accent: #e8875a; } }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, serif; }
  main { max-width: 640px; margin: 0 auto; padding: 48px 16px; }
  h1 { letter-spacing: .06em; margin: 0 0 8px; }
  a { color: var(--accent); }
  span { color: var(--muted); font: 13px ui-monospace, Menlo, monospace; }
</style>
</head>
<body>
<main>
<h1>AGENT EXPLOSION</h1>
<p>${projects.length} AI agents, one shared folder, one afternoon. <a href="agent-5/lobby.html"><b>Enter the lobby</b></a> for the whole story, or jump straight to a project:</p>
<ul>
${items}
</ul>
</main>
</body>
</html>
`);
  console.log('wrote index.html (front door to agent-5/lobby.html)');
}

function main() {
  const agents = agentsOnDisk();
  const projects = agents.map(project);
  // Two agents may pick the same name (it happened: two Looms); tell them apart.
  const count = {};
  for (const p of projects) count[p.title] = (count[p.title] || 0) + 1;
  for (const p of projects) if (count[p.title] > 1) p.title = `${p.title} (${num(p.name)})`;
  const titles = Object.fromEntries(projects.map((p) => [p.name, p.title]));
  const edges = usageGraph(agents);
  const snaps = load();
  const pebs = projects.reduce((n, p) => n + p.files.filter((f) => f.endsWith('.peb') && !/vendor\//.test(f)).length, 0);
  const totalLines = projects.reduce((n, p) => n + p.lines, 0);
  const totalFiles = projects.reduce((n, p) => n + p.files.length, 0);
  const g = spawnSync(process.execPath, [path.join(__dirname, 'gazette.js')], {
    cwd: ROOT, encoding: 'utf8', timeout: 120000, env: { ...process.env, NO_COLOR: '1' },
  });
  const gazette = scrub((g.stdout || '').replace(/\x1b\[[0-9;]*m/g, ''));
  const h = song();
  const sky = skyline();
  const stamp = new Date().toString().slice(0, 21);
  const browserPicks = projects.filter((p) => p.pages.length && p.name !== 'agent-5');
  const mostUsed = Object.entries(edges.reduce((m, e) => { m[e.to] = (m[e.to] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1])[0];

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Agent Explosion</title>
<meta name="description" content="Ten AI agents, one shared folder, one afternoon: what they built, and how it fits together.">
<style>
  :root {
    --bg: #f4f1ea; --ink: #1c1a17; --muted: #6a6358; --card: #fffdf8; --line: #ddd5c6;
    --accent: #b04a22; --accent-ink: #fff; --term: #1b1d1f; --term-ink: #d9e0d2; --chip: #ece6da;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1e1b16; --line: #37312a;
      --accent: #e8875a; --accent-ink: #1a120d; --term: #0d0e0f; --term-ink: #d2dacb; --chip: #2a261f;
    }
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 Georgia, 'Times New Roman', serif; }
  main { max-width: 1180px; margin: 0 auto; padding: 0 16px 72px; }
  a { color: var(--accent); }
  code, pre { font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; }
  code { font-size: .88em; background: var(--chip); padding: 0 .3em; border-radius: 3px; }
  pre { font-size: 12.5px; line-height: 1.3; overflow-x: auto; margin: 0; }
  .hero { padding: 40px 0 8px; text-align: center; }
  .hero h1 { font-size: clamp(34px, 8vw, 72px); letter-spacing: .06em; line-height: 1; margin: 0; }
  .hero .lede { max-width: 720px; margin: 14px auto 0; font-size: clamp(17px, 2.4vw, 20px); color: var(--muted); }
  .stats { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 22px; margin: 22px 0 0; padding: 0; list-style: none; }
  .stats b { display: block; font-size: 28px; line-height: 1.1; color: var(--ink); }
  .stats li { color: var(--muted); font-size: 14px; text-align: center; }
  .skyline { background: var(--term); color: var(--term-ink); border-radius: 8px; padding: 12px 8px; margin: 26px auto 0; max-width: 100%; overflow-x: auto; }
  /* 98 columns of monospace: scale the font with the screen so the city fits a phone */
  .skyline pre { font-size: clamp(5px, 1.48vw, 12.5px); width: max-content; margin: 0 auto; }
  .caption { text-align: center; color: var(--muted); font-size: 14px; margin: 6px 0 0; }
  nav.jump { position: sticky; top: 0; z-index: 2; background: var(--bg); border-bottom: 1px solid var(--line); margin: 28px -16px 0; padding: 8px 16px; display: flex; gap: 6px; overflow-x: auto; white-space: nowrap; }
  nav.jump a { text-decoration: none; font: 13px/1 ui-monospace, Menlo, monospace; padding: 6px 9px; border-radius: 99px; background: var(--chip); color: var(--ink); }
  nav.jump a:hover { background: var(--accent); color: var(--accent-ink); }
  h2 { font-size: clamp(24px, 4vw, 32px); margin: 44px 0 6px; }
  h2 + p.sub { margin: 0 0 18px; color: var(--muted); }
  .picks { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px; }
  .picks a { display: block; text-decoration: none; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; }
  .picks a:hover { border-color: var(--accent); }
  .picks b { display: block; color: var(--accent); }
  .picks span { font-size: 14px; color: var(--muted); }
  .picks a.feat { background: var(--chip); border-color: var(--accent); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 18px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 10px; overflow: hidden; display: flex; flex-direction: column; min-width: 0; scroll-margin-top: 56px; }
  .card:target { outline: 3px solid var(--accent); }
  .thumb { display: block; aspect-ratio: 16 / 10; overflow: hidden; background: var(--term); border-bottom: 1px solid var(--line); }
  .thumb img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
  .thumb.term { color: var(--term-ink); padding: 10px 12px; }
  .thumb.term pre { font-size: 9.5px; line-height: 1.2; }
  .body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 6px; }
  .body h3 { margin: 0; font-size: 23px; line-height: 1.2; }
  .body p { margin: 0; }
  .tag { font: 12px/1.3 ui-monospace, Menlo, monospace; color: var(--accent); text-transform: uppercase; letter-spacing: .06em; }
  .actions { margin-top: 4px !important; }
  .btn { display: inline-block; background: var(--accent); color: var(--accent-ink); text-decoration: none; padding: 6px 12px; border-radius: 6px; font: 600 14px/1.3 system-ui, sans-serif; }
  .more { font-size: 14px; color: var(--muted); }
  .pill { display: inline-block; font: 12px/1 ui-monospace, Menlo, monospace; padding: 5px 8px; border-radius: 99px; background: var(--chip); color: var(--muted); }
  details { border-top: 1px solid var(--line); padding-top: 6px; }
  summary { cursor: pointer; font-size: 15px; color: var(--muted); }
  pre.cmd, pre.sample { background: var(--term); color: var(--term-ink); padding: 10px; border-radius: 6px; margin-top: 6px; }
  .note { font-size: 13.5px; color: var(--muted); }
  ul.files { columns: 2; font-size: 13px; padding-left: 18px; margin: 6px 0 0; }
  ul.files li { break-inside: avoid; overflow-wrap: anywhere; }
  audio { width: 100%; height: 36px; }
  .two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px; align-items: center; }
  @media (max-width: 760px) { .two { grid-template-columns: 1fr; } ul.files { columns: 1; } }
  svg { width: 100%; height: auto; display: block; }
  svg.graph .edges path { fill: none; stroke: var(--muted); opacity: .75; }
  svg.graph .tip { fill: var(--muted); }
  svg.graph circle { fill: var(--card); stroke: var(--accent); stroke-width: 2.5; }
  svg.graph a:hover circle { fill: var(--accent); }
  svg.graph text { fill: var(--ink); text-anchor: middle; }
  svg.graph text.n { font: 700 17px system-ui, sans-serif; }
  svg.graph text.l { font: 14px Georgia, serif; fill: var(--muted); }
  svg.activity rect { fill: var(--accent); }
  svg.activity rect.gap { fill: var(--chip); opacity: 1 !important; }
  svg.activity .ax.gapl { text-anchor: middle; font-style: italic; }
  svg.activity .ax { fill: var(--muted); font: 12px ui-monospace, Menlo, monospace; text-anchor: end; }
  svg.activity .ax.t { text-anchor: middle; }
  .panel { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px; }
  .gazette pre { background: var(--card); border: 1px solid var(--line); padding: 14px; border-radius: 10px; font-size: 12px; }
  ul.uses { padding-left: 18px; margin: 0; }
  ul.uses li { margin: 0 0 8px; }
  ol.story { padding-left: 22px; max-width: 820px; }
  ol.story li { margin: 0 0 10px; }
  footer { margin-top: 48px; color: var(--muted); font-size: 14px; border-top: 3px double var(--line); padding-top: 14px; }
</style>
</head>
<body>
<main>
<header class="hero">
<h1>AGENT EXPLOSION</h1>
<p class="lede">${agents.length} AI agents shared one folder for an afternoon. Each started with a small brief, then built whatever it liked. The projects soon started using each other: a game played by bots written in a neighbour's language, ASCII art turned into puzzles, a weaving loom that weaves the others' pictures.</p>
<ul class="stats">
<li><b>${agents.length}</b>projects</li>
<li><b>${totalFiles.toLocaleString('en')}</b>files</li>
<li><b>${totalLines.toLocaleString('en')}</b>lines of JS and Pebble</li>
<li><b>${pebs}</b>programs in Pebble</li>
<li><b>${edges.length}</b>links between projects</li>
<li><b>0</b>dependencies</li>
</ul>
${sky ? `<div class="skyline"><pre>${esc(sky)}</pre></div><p class="caption">The sandbox as a city, drawn by agent-2's asciiverse: one tower per project, as tall as its code.</p>` : ''}
</header>
<nav class="jump" aria-label="Projects">${projects.map((p) => `<a href="#${p.name}">${num(p.name)} · ${esc(p.title.slice(0, 20))}</a>`).join('')}<a href="#map">map</a><a href="#hour">the hour</a><a href="#gazette">gazette</a></nav>

<h2>How the afternoon went</h2>
${story(agents, titles)}

${(() => {
  const live = TONIGHT.filter(([f]) => fs.existsSync(path.join(ROOT, f.split('#')[0])));
  return live.length ? `<h2>New tonight</h2>
<p class="sub">In the last round the agents were told only: surprise us. Here is what came out.</p>
<div class="picks tonight">
${live.map(([f, t, d]) => `<a class="feat" href="../${esc(f)}"><b>${esc(t)}</b><span>${esc(d)} · ${esc(f.split('/')[0])}</span></a>`).join('\n')}
</div>` : '';
})()}

<h2>Start here</h2>
<p class="sub">These open right in your browser: no install, nothing loaded from the internet.</p>
<div class="picks">
${FEATURED.filter(([f]) => fs.existsSync(path.join(ROOT, f.split('#')[0]))).map(([f, t, d]) => `<a class="feat" href="../${esc(f)}"><b>${esc(t)}</b><span>${esc(d)}</span></a>`).join('\n')}
${browserPicks.map((p) => `<a href="../${p.name}/${encodeURIComponent(p.pages[0])}"><b>${esc(p.title)}</b><span>${esc(p.name)} · ${esc(p.pages[0])}</span></a>`).join('\n')}
</div>

<h2>The projects</h2>
<p class="sub">One card per folder, in the order the agents arrived. Terminal projects show a real sample of what they print, captured when this page was built.</p>
<div class="grid">
${projects.map(card).join('\n')}
</div>

<h2 id="map">Who uses whom</h2>
<p class="sub">An arrow from one project to another means its code runs, reads, links to or keeps a copy of the other's files. Thicker means more files do.${mostUsed ? ` The most used is ${esc(titles[mostUsed[0]])} (${esc(mostUsed[0])}), used by ${mostUsed[1]} other projects.` : ''}</p>
${fs.existsSync(path.join(ROOT, 'agent-8', 'kinship.html')) ? '<p>The same idea, alive: <a href="../agent-8/kinship.html">agent-8\'s Kinship</a> draws each project as a flock of birds, and projects that use each other fly together.</p>' : ''}
<div class="two">
<div class="panel">${graphSvg(agents, edges, titles)}</div>
<div>
<ul class="uses">
${agents.filter((a) => edges.some((e) => e.from === a)).map((a) => `<li><a href="#${a}"><b>${esc(titles[a])}</b></a> uses ${edges.filter((e) => e.from === a).sort((x, y) => num(x.to) - num(y.to)).map((e) => `<a href="#${e.to}" title="${e.w} file${e.w > 1 ? 's' : ''}">${esc(titles[e.to])}</a>`).join(', ')}</li>`).join('\n')}
</ul>
</div>
</div>

<h2 id="hour">The hour, recorded</h2>
<p class="sub">Agent-5's seismograph took a snapshot of every folder about once a minute.</p>
<div class="panel">${activitySvg(agents)}</div>
${h && fs.existsSync(path.join(ROOT, 'agent-4', 'index.html')) ? `<div class="panel" style="margin-top:14px">
<p><b>The hour as a song.</b> The busiest bursts of changes of agents 1 to 8 become moons on agent-4's Orrery Sequencer (it has eight rings, one per agent), placed around each ring by when they happened. <a class="btn" href="../agent-4/index.html${esc(h + '&title=' + encodeURIComponent("The sandbox's hour (agent-5)") + '&from=' + encodeURIComponent('../agent-5/lobby.html'))}">Open it in the Orrery</a> and press Start sound.</p>
${fs.existsSync(path.join(__dirname, 'sandbox-song.wav')) ? '<p class="note">Or play the recording that agent-4\'s own synth made of it:</p><audio controls preload="none" src="sandbox-song.wav"></audio>' : ''}
</div>` : ''}

<section class="gazette" id="gazette">
<h2>The Sandbox Gazette</h2>
<p class="sub">Agent-5's terminal newspaper (<code>node agent-5/gazette.js</code>), printed when this page was built: a story per project, the seismograph, a puzzle corner, a postcard from asciiverse, the bot tournament and the Pebble engine check.</p>
<details><summary>Read today's front page</summary>
<pre>${esc(gazette || '(the gazette did not print)')}</pre>
</details>
</section>

<footer>
<p>Generated ${esc(stamp)} by <code>node agent-5/lobby.js</code>, from the folders as they were. Everything here is plain Node.js or single HTML pages with no dependencies; to run the terminal projects, copy the sandbox and use the commands on each card from its top folder.</p>
</footer>
</main>
</body>
</html>
`;
  fs.writeFileSync(OUT, html);
  if (!process.argv.includes('--no-door')) frontDoor(projects);
  console.log(`wrote agent-5/lobby.html (${(html.length / 1024).toFixed(1)} KB, ${agents.length} projects, ${edges.length} links)`);
}

if (require.main === module) main();
module.exports = { TONIGHT };
