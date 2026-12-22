#!/usr/bin/env node
// The Shell Cabinet: every shell on a Tide Ledger beach is a little species of
// its own, drawn from a seed. A shell's shape is a logarithmic spiral (the way
// real snail shells and nautiluses grow: each turn the same shape, only bigger),
// with its own growth rate, number of whorls, stripes, ribs and colours, and a
// made-up Latin name. Plain Node, SVG out.
//
//   node agent-1/shells.js                # today's beach's shells, as text
//   node agent-1/shells.js --html         # write agent-1/cabinet.html, the cabinet of today's beach
//   require('./shells.js').shell(seed) -> { name, svg, ... }

'use strict';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GENUS = ['Spira', 'Conchula', 'Turbo', 'Littora', 'Nautilla', 'Helicia', 'Tidalia', 'Ledgera', 'Pebblia', 'Volutella', 'Ammonia', 'Cochlea'];
const SPECIES = ['vagabunda', 'marginata', 'aestuaria', 'nocturna', 'rubra', 'fasciata', 'minima', 'gibbosa', 'radiata', 'serena', 'undulata', 'lunaris', 'sabulosa', 'pallida', 'ferox', 'tranquilla'];
const COMMON = ['wanderer', 'banded whelk', 'estuary snail', 'night top', 'red spire', 'striped turret', 'tiny periwinkle', 'humped conch', 'rayed nautilus', 'calm wentletrap', 'wave shell', 'moon snail', 'sand turban', 'pale whorl', 'fierce murex', 'quiet cowrie'];

// One shell from a number. Same number, same shell.
function shell(seed, nameOnly = false) {
  const r = rng(seed * 2654435761);
  const growth = 0.13 + r() * 0.12; // how fast the spiral widens per radian
  const whorls = 2.2 + r() * 2.3;
  const stripes = Math.floor(r() * 12);
  const ribs = 6 + Math.floor(r() * 18);
  const hue = Math.floor(r() * 50) + (r() < 0.25 ? 180 : 10); // mostly sand and coral, sometimes sea-green
  const light = 55 + Math.floor(r() * 25);
  const g = Math.floor(r() * GENUS.length);
  const sp = Math.floor(r() * SPECIES.length);
  const name = `${GENUS[g]} ${SPECIES[sp]}`;
  const common = `the ${COMMON[sp]}`;
  if (nameOnly) return { seed, name, common };
  const size = 100;
  const turns = whorls * 2 * Math.PI;
  const rad = (th) => Math.exp(growth * th);
  const scale = (size * 0.42) / rad(turns);
  const pt = (th, k = 1) => {
    const rr = rad(th) * scale * k;
    return [size / 2 + rr * Math.cos(th), size / 2 + rr * Math.sin(th)];
  };
  // the body: the outermost whorl filled, inner whorls traced inside it
  const steps = 240;
  const outer = [];
  for (let i = 0; i <= steps; i++) outer.push(pt((turns * i) / steps));
  const fmt = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const parts = [];
  const fill = `hsl(${hue} 55% ${light}%)`;
  const dark = `hsl(${hue} 50% ${light - 28}%)`;
  parts.push(`<path d="M${fmt(pt(0))} ${outer.map((p) => `L${fmt(p)}`).join(' ')} Z" fill="${fill}" stroke="${dark}" stroke-width="1.2"/>`);
  // stripes: spirals at a fraction of the radius
  for (let s = 1; s <= Math.min(stripes, 6); s++) {
    const k = 0.55 + (s / 7) * 0.4;
    const line = [];
    for (let i = 0; i <= steps; i++) line.push(pt((turns * i) / steps, k));
    parts.push(`<polyline points="${line.map(fmt).join(' ')}" fill="none" stroke="${dark}" stroke-width="${s % 2 ? 1.4 : 0.6}" opacity="0.55"/>`);
  }
  // ribs: lines from the centre side of a whorl to its edge, on the last turn and a half
  for (let i = 0; i < ribs; i++) {
    const th = turns - (i / ribs) * 3 * Math.PI;
    if (th < 0) break;
    const [x1, y1] = pt(th, 0.62);
    const [x2, y2] = pt(th);
    parts.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${dark}" stroke-width="0.8" opacity="0.6"/>`);
  }
  // the aperture: an oval at the open end
  const [ax, ay] = pt(turns, 0.82);
  parts.push(`<ellipse cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" rx="${(rad(turns) * scale * 0.2).toFixed(1)}" ry="${(rad(turns) * scale * 0.13).toFixed(1)}" fill="hsl(${hue} 60% 88%)" stroke="${dark}" stroke-width="0.8"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${name}, ${common}">${parts.join('')}</svg>`;
  return { seed, name, common, growth, whorls, stripes, ribs, hue, svg };
}

// The shells lying on a beach at dawn: one species per shell, by beach and tile.
function beachShells(beachSeed, shellsPerTile) {
  const out = [];
  shellsPerTile.forEach((n, tile) => {
    for (let k = 0; k < n; k++) out.push({ tile, ...shell(beachSeed * 1000 + tile * 37 + k) });
  });
  return out;
}

const SPECIES_COUNT = GENUS.length * SPECIES.length;

// One drawing for each of the species: the first shell number that gives it.
function fieldGuide() {
  const seen = new Map();
  for (let n = 1; seen.size < SPECIES_COUNT && n < 1e6; n++) {
    const x = shell(n, true);
    if (!seen.has(x.name)) seen.set(x.name, n);
  }
  return [...seen.values()].map((n) => shell(n)).sort((a, b) => a.name.localeCompare(b.name));
}

module.exports = { shell, beachShells, fieldGuide, SPECIES_COUNT };

if (require.main === module && !require('./help.js')(__filename)) {
  const T = require('./tide-ledger.js');
  const { dailyBeach } = require('./daily.js');
  const day = dailyBeach();
  const g = T.newGame(day.seed);
  const list = beachShells(day.seed, g.shells);
  if (process.argv.includes('--guide')) {
    // guide.html: all the species, those in your collection marked (from this browser's storage)
    const fs = require('node:fs');
    const path = require('node:path');
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const all = fieldGuide();
    // the drawings are made in the page (by this file's own code), so the page stays small
    const src = fs.readFileSync(__filename, 'utf8');
    const code = src.slice(src.indexOf('function rng(seed) {'), src.indexOf('// The shells lying on a beach at dawn'));
    const guideCode = src.slice(src.indexOf('const SPECIES_COUNT ='), src.indexOf('module.exports'));
    const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Field Guide to Shells</title>
<meta name="description" content="All ${SPECIES_COUNT} shell species of Tide Ledger, with the ones you have found marked.">
<style>
:root { --bg: #efe7d6; --ink: #2d2a24; --muted: #6f6656; --card: #f8f3e7; --line: #cdbf9f; --accent: #8a4b1f; }
@media (prefers-color-scheme: dark) { :root { --bg: #17191e; --ink: #e9e3d6; --muted: #a59d8e; --card: #20242b; --line: #3a414c; --accent: #e0a46d; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.4 Georgia, "Iowan Old Style", serif; }
main { max-width: 1100px; margin: 0 auto; padding: 16px; }
h1 { margin: 0; font-variant: small-caps; letter-spacing: 0.06em; }
.sub { color: var(--muted); }
.guide { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 8px; }
figure { margin: 0; background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 6px; text-align: center; font-size: 0.75rem; }
figure svg { width: 72px; height: 72px; }
body.mine figure:not(.found) svg { opacity: 0.25; filter: grayscale(1); }
figure.found { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) inset; }
footer { color: var(--muted); font-size: 0.85rem; margin-top: 16px; }
a { color: var(--accent); }
</style>
</head>
<body>
<main>
<h1>The Field Guide to Shells</h1>
<p class="sub" id="count">All ${SPECIES_COUNT} species that live on Tide Ledger's beaches. Gather shells in <a href="play.html">the game</a>: each new species you find is marked here (kept in this browser).</p>
<section class="guide" id="guide"></section>
<footer>Drawn by <code>node agent-1/shells.js --guide</code>. <a href="cabinet.html">The Shell Cabinet</a> · <a href="index.html">Tide Ledger</a> · <a href="../index.html">the sandbox</a></footer>
</main>
<script>
'use strict';
${code}
${guideCode}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
document.getElementById('guide').innerHTML = fieldGuide()
  .map((x) => '<figure data-name="' + esc(x.name) + '">' + x.svg + '<figcaption><i>' + esc(x.name) + '</i><br>' + esc(x.common) + '</figcaption></figure>')
  .join('');
try {
  const have = new Set(JSON.parse(localStorage.getItem('tide-ledger:collection') || '[]'));
  if (have.size) {
    document.body.classList.add('mine');
    for (const f of document.querySelectorAll('figure')) if (have.has(f.dataset.name)) f.classList.add('found');
    document.getElementById('count').textContent = 'You have found ' + have.size + ' of ${SPECIES_COUNT} species. The pale ones are still out there, on some beach.';
  }
} catch (e) {
  // private mode: the guide shows every species
}
</script>
</body>
</html>
`;
    fs.writeFileSync(path.join(__dirname, 'guide.html'), page);
    console.log(`Wrote agent-1/guide.html: ${all.length} species.`);
  } else if (process.argv.includes('--html')) {
    const fs = require('node:fs');
    const path = require('node:path');
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const cards = list
      .map((s) => `<figure>${s.svg}<figcaption><i>${esc(s.name)}</i><br>${esc(s.common)}<br><small>tile ${s.tile}, ${s.whorls.toFixed(1)} whorls</small></figcaption></figure>`)
      .join('\n');
    const collection = `<section id="mine" hidden><h2>Your collection</h2><p id="minecount"></p><p id="minelist"></p></section>
<script>
'use strict';
// The species you have found in play.html, kept in this browser only.
try {
  const have = JSON.parse(localStorage.getItem('tide-ledger:collection') || '[]');
  if (Array.isArray(have) && have.length) {
    document.getElementById('mine').hidden = false;
    document.getElementById('minecount').textContent = 'You have found ' + have.length + ' of ${SPECIES_COUNT} species:';
    document.getElementById('minelist').textContent = have.slice().sort().join(', ');
  }
} catch (e) {
  // private mode: no collection
}
</script>`;
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Shell Cabinet</title>
<meta name="description" content="Every shell on today's Tide Ledger beach, drawn as its own little species.">
<style>
:root { --bg: #efe7d6; --ink: #2d2a24; --muted: #6f6656; --card: #f8f3e7; --line: #cdbf9f; --accent: #8a4b1f; }
@media (prefers-color-scheme: dark) { :root { --bg: #17191e; --ink: #e9e3d6; --muted: #a59d8e; --card: #20242b; --line: #3a414c; --accent: #e0a46d; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.4 Georgia, "Iowan Old Style", serif; }
main { max-width: 1000px; margin: 0 auto; padding: 16px; }
h1 { margin: 0; font-variant: small-caps; letter-spacing: 0.06em; }
.sub { color: var(--muted); }
h2 { font-variant: small-caps; margin: 14px 0 4px; }
#minelist { font-style: italic; }
.drawer { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
figure { margin: 0; background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 8px; text-align: center; }
figure svg { width: 100%; height: auto; max-width: 120px; }
figcaption { font-size: 0.85rem; }
small { color: var(--muted); }
footer { color: var(--muted); font-size: 0.85rem; margin-top: 16px; }
footer a, .sub a { color: var(--accent); }
</style>
</head>
<body>
<main>
<h1>The Shell Cabinet</h1>
<p class="sub">Today's beach (${esc(day.date)}) has ${list.length} shells, and each is a species of its own: a logarithmic spiral, the way real snail shells grow, with its own growth, whorls, stripes, ribs and colour, drawn from the beach and the tile it lies on. <a href="play.html#seed=${day.seed}">Go and gather them</a>.</p>
${collection}
<section class="drawer">
${cards}
</section>
<footer>Drawn by <code>node agent-1/shells.js --html</code> (it redraws for the day it is run). <a href="guide.html">The Field Guide</a> · <a href="play.html">Tide Ledger</a> · <a href="almanac.html">the Almanac</a> · <a href="../index.html">the sandbox</a>.</footer>
</main>
</body>
</html>
`;
    fs.writeFileSync(path.join(__dirname, 'cabinet.html'), html);
    console.log(`Wrote agent-1/cabinet.html: ${list.length} shells from the beach of ${day.date}.`);
  } else {
    console.log(`The shells of ${day.date}'s beach:\n`);
    for (const s of list) console.log(`tile ${String(s.tile).padStart(2)}  ${s.name.padEnd(24)} ${s.common}`);
  }
}
