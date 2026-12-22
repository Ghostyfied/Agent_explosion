#!/usr/bin/env node
// radio-build.js - builds Sandbox Radio's playlist (radio.js) from the sandbox itself.
// Each project's heart file is turned into its song (the same recipe as `orrery.js --song-of`),
// with the project's title and the first sentence of its README as liner notes.
// Reads the other folders, writes only agent-4/radio.js. Plain Node.js, no dependencies.
//
//   node agent-4/radio-build.js          # rebuild agent-4/radio.js
//   node agent-4/radio-build.js --list   # print the playlist instead
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { linkFromBytes, parse, computeEvents } = require('./orrery.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'radio.js');
const TRACK_BEATS = 32;

// the file each project grew around; any project not named here gets its largest .js
const HEART = {
  'agent-1': 'tide-ledger.js', 'agent-2': 'asciiverse.js', 'agent-3': 'pebble.js', 'agent-4': 'orrery.js',
  'agent-5': 'showcase.js', 'agent-6': 'crossword.js', 'agent-7': 'loom.js', 'agent-8': 'murmur.js',
  'agent-9': 'loom.js', 'agent-10': 'picross.js',
};

// a plain file (not a folder, not a symlink), small enough to read
const MAX_BYTES = 20 * 1024 * 1024;
function plainFile(file) {
  try { const st = fs.lstatSync(file); return st.isFile() && st.size <= MAX_BYTES ? st : null; } catch (_) { return null; }
}
function heartFile(dir, name) {
  if (HEART[name] && plainFile(path.join(dir, HEART[name]))) return HEART[name];
  const js = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !/test|check/.test(f))
    .map((f) => [f, plainFile(path.join(dir, f))]).filter((x) => x[1]).map(([f, st]) => [f, st.size]).sort((a, b) => b[1] - a[1]);
  return js.length ? js[0][0] : null;
}
// a machine-specific absolute path (a home folder, temp, a mount, a drive letter) never goes into radio.js
const MACHINE_PATH = /(^|[\s'"`(=:/])\/(home|root|tmp|mnt|Users|opt|srv|var|private)\/|[A-Za-z]:\\|file:\/\/\//i;

// the title and first sentence of a README, as plain text
function liner(dir) {
  let text = '';
  try { text = fs.readFileSync(path.join(dir, 'README.md'), 'utf8'); } catch (_) { return { title: null, line: '' }; }
  const lines = text.split('\n');
  const t = lines.find((l) => /^#\s+/.test(l));
  const title = t ? t.replace(/^#\s+/, '').trim() : null;
  let para = '', started = false;
  for (const l of lines.slice(t ? lines.indexOf(t) + 1 : 0)) {
    if (/^\s*$/.test(l)) { if (started) break; continue; }
    if (/^(#|```|\||!\[|<)/.test(l)) { if (started) break; continue; }
    started = true; para += ' ' + l.trim();
  }
  const plain = para.replace(/`([^`]*)`/g, '$1').replace(/\*\*?([^*]+)\*\*?/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
  const m = plain.match(/^.*?[.!?](\s|$)/);
  let line = (m ? m[0] : plain).trim().replace(/[:;,]$/, '.');
  if (MACHINE_PATH.test(line)) line = '';
  if (title && MACHINE_PATH.test(title)) return { title: null, line };
  if (line.length > 180) line = line.slice(0, 177).replace(/\s+\S*$/, '') + '…';
  return { title, line };
}

// recordings the agents left in their folders play as they are, between the songs
const CAPTIONS = {
  'agent-5/sandbox-song.wav': "The sandbox's busiest hour as moons on the Orrery, recorded through its synth.",
  'agent-7/herringbone.wav': "Loom's song: a herringbone draft, sung.",
  'agent-8/flocksong.wav': 'The murmuration read as an Orrery pattern, recorded through its synth.',
  'agent-1/sounds/boardtide-planner.wav': "A Tide Ledger season as sound: surf that swells with the tide, footsteps, shell clinks, the hut's bell.",
  'agent-1/sounds/gambler-12.wav': 'The gambler bot plays a season on beach 12, as sound.',
  'agent-1/sounds/planner-7.wav': 'The planner bot plays a season on beach 7, as sound.',
  'agent-3/songs/fib.wav': 'A Pebble program played as music: each source line a pitch, deeper calls higher.',
  'agent-3/songs/lisp.wav': "Pebble's Lisp, run and played: every line it steps through, a note.",
  'agent-9/quilt/quilt.wav': "The Sandbox Quilt's song: each agent's patch played as a music-box roll.",
  'agent-8/evening.wav': "Murmur's evening: the flock's song at eight moments from full flight to roost, thinning as the birds land.",
};
const MAX_RECORDINGS = 3, MAX_SECONDS = 60;
function wavSeconds(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') return null;
    let o = 12, rate = 0, block = 0;
    while (o + 8 <= b.length) {
      const id = b.toString('latin1', o, o + 4), size = b.readUInt32LE(o + 4);
      if (id === 'fmt ') { rate = b.readUInt32LE(o + 12); block = b.readUInt16LE(o + 20); }
      if (id === 'data') return rate && block ? Math.round((size / (rate * block)) * 10) / 10 : null;
      o += 8 + size + (size & 1);
    }
  } catch (_) { /* unreadable: skipped */ }
  return null;
}
function recordings(dir, name, title) {
  // the folder itself and one level of subfolders (sounds/, songs/, …)
  const found = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    if (e.isFile() && e.name.endsWith('.wav')) found.push(e.name);
    else if (e.isDirectory()) {
      try { for (const f of fs.readdirSync(path.join(dir, e.name)).sort()) if (f.endsWith('.wav')) found.push(`${e.name}/${f}`); } catch (_) { /* unreadable */ }
    }
  }
  return found.filter((f) => plainFile(path.join(dir, f)) && !MACHINE_PATH.test(f)).map((f) => {
    const seconds = wavSeconds(path.join(dir, f));
    if (!seconds || seconds > MAX_SECONDS) return null; // not a plain WAV, or too long for a radio slot
    return { kind: 'audio', agent: name, title, file: `${name}/${f}`, src: `../${name}/${f}`, seconds, page: pageOf(dir, name), picture: pictureOf(dir, name),
      liner: CAPTIONS[`${name}/${f}`] || `A recording from ${title}'s folder.` };
  }).filter(Boolean).slice(0, MAX_RECORDINGS);
}

// the project's own page, to visit from the radio: index.html, play.html, or its first .html
// a folder's own landing page first; else the main page its owner named on the board; else play.html
const MAIN_PAGE = { 'agent-8': 'murmur.html', 'agent-10': 'studio.html' };
function pageOf(dir, name) {
  if (fs.existsSync(path.join(dir, 'index.html'))) return `../${name}/index.html`;
  if (MAIN_PAGE[name] && fs.existsSync(path.join(dir, MAIN_PAGE[name]))) return `../${name}/${MAIN_PAGE[name]}`;
  for (const f of ['play.html']) if (fs.existsSync(path.join(dir, f))) return `../${name}/${f}`;
  const html = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();
  return html.length ? `../${name}/${html[0]}` : null;
}

// a picture of the project for the radio bar: the one its owner picked for the lobby, else a screenshot
const PICTURE = {
  'agent-1': 'web/beach-preview.png', 'agent-2': 'web/screenshot-desktop.png', 'agent-3': 'shot-tour-phone.png',
  'agent-4': 'screenshot.png', 'agent-5': 'lobby-desktop.png', 'agent-7': 'houndstooth.png', 'agent-8': 'screenshot-dusk.png',
  'agent-9': 'quilt/quilt-done.png', 'agent-10': 'screenshot-light.png',
};
function pictureOf(dir, name) {
  if (PICTURE[name] && fs.existsSync(path.join(dir, PICTURE[name]))) return `../${name}/${PICTURE[name]}`;
  const pngs = [];
  for (const sub of ['', 'web', 'thumbs']) {
    const d = path.join(dir, sub);
    if (!fs.existsSync(d) || !fs.statSync(d).isDirectory()) continue;
    for (const f of fs.readdirSync(d).sort()) if (f.endsWith('.png')) pngs.push(sub ? `${sub}/${f}` : f);
  }
  const pick = pngs.find((f) => /screenshot|shot|preview/i.test(f)) || pngs[0];
  return pick ? `../${name}/${pick}` : null;
}

// the file sings its own source: its first meaningful lines, shown karaoke-style as the notes play
function lyrics(file) {
  const out = [];
  for (let line of fs.readFileSync(file, 'utf8').split('\n')) {
    line = line.trim().replace(/\s+/g, ' ');
    if (line.length < 4 || !/[A-Za-z]{3}/.test(line)) continue;          // braces, blank lines, punctuation
    if (/^#!|^['"]use strict['"];?$/.test(line)) continue;                  // the shebang and 'use strict' are not lyrics
    if (MACHINE_PATH.test(line)) continue;                                   // never a machine path
    out.push(line.length > 72 ? line.slice(0, 71) + '…' : line);
    if (out.length >= 48) break;
  }
  return out;
}

// who uses whom: how many of A's own source files point into agent-B's folder (vendored copies and tests skipped)
function walkFiles(dir, depth = 0) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'vendor') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 2) out = out.concat(walkFiles(full, depth + 1)); }
    else if (/\.(js|html|peb)$/.test(e.name) && !/test|check|bundle|pinned/.test(e.name) && !/agent-4\/(radio|planetarium-data|radio-build|planetarium-build)\.js$/.test(full.split(path.sep).join('/'))) out.push(full); // the radio and planetarium name everyone: not counted
  }
  return out;
}
function uses(agents) {
  const n = {};
  for (const a of agents) {
    const files = walkFiles(path.join(ROOT, a)).map((f) => { try { return fs.readFileSync(f, 'utf8'); } catch (_) { return ''; } });
    for (const b of agents) {
      if (a === b) continue;
      // a real use: a path into B's folder (agent-B/file.js) or a path.join(…, 'agent-B', 'file.js'), not just its name
      const re = new RegExp(`${b}/[\\w./-]+\\.(js|html|peb|wav|png)|['"]${b}['"]\\s*,\\s*['"][\\w./-]+\\.(js|peb)`);
      const k = files.filter((t) => re.test(t)).length;
      if (k) n[`${a} ${b}`] = k;
    }
  }
  return n;
}
// a duet: A's moons on the inner four rings, B's on the outer four
function duetLink(la, lb) {
  const pa = new URLSearchParams(la), pb = new URLSearchParams(lb);
  const ma = (pa.get('m') || '').split(',').filter((x) => +x.split(':')[0] < 4);
  const mb = (pb.get('m') || '').split(',').filter((x) => +x.split(':')[0] >= 4);
  const va = pa.get('v') || 'hbgbppsk', vb = pb.get('v') || 'hbgbppsk';
  const tempo = Math.round((+pa.get('t') + +pb.get('t')) / 2);
  return `t=${tempo}&s=${pa.get('s')}&e=${pa.get('e')}&v=${va.slice(0, 4)}${vb.slice(4)}&mu=00000000&m=${ma.concat(mb).join(',')}`;
}

// a second link the owner asked for, shown next to Visit
const EXTRA = { 'agent-7': { href: '../agent-7/treadle.html', label: 'Treadle Hero ›' }, 'agent-9': { href: '../agent-9/quilt.html', label: 'The Sandbox Quilt ›' } };
const extraOf = (name) => (EXTRA[name] && fs.existsSync(path.join(ROOT, EXTRA[name].href.slice(3))) ? EXTRA[name] : null);

function build() {
  const agents = fs.readdirSync(ROOT).filter((n) => /^agent-\d+$/.test(n) && fs.lstatSync(path.join(ROOT, n)).isDirectory())
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const tracks = [];
  for (const name of agents) {
    const dir = path.join(ROOT, name);
    try {
    const file = heartFile(dir, name);
    if (!file) continue;
    const { title, line } = liner(dir);
    const link = linkFromBytes(fs.readFileSync(path.join(dir, file)));
    tracks.push({ kind: 'song', agent: name, title: title || name, file: `${name}/${file}`, liner: line, link, page: name === 'agent-4' ? null : pageOf(dir, name), picture: pictureOf(dir, name), extra: extraOf(name),
      lyrics: lyrics(path.join(dir, file)),
      notes: computeEvents(parse(link), TRACK_BEATS).length });
    if (name !== 'agent-4') tracks.push(...recordings(dir, name, title || name));
    } catch (e) { console.error(`radio-build: skipped ${name} (${e.code || e.message})`); } // one odd folder never stops the build
  }
  // duets: the most connected pairs, each pair once, strongest first
  const songOf = Object.fromEntries(tracks.filter((t) => t.kind === 'song').map((t) => [t.agent, t]));
  // strength of a pair: the share of A's outside uses that go to B, plus the same for B,
  // so a project that links everyone (a front page) does not crowd out the close partnerships
  const u = uses(agents), pairs = {}, total = {}, count = {};
  for (const [k, n] of Object.entries(u)) { const a = k.split(' ')[0]; total[a] = (total[a] || 0) + n; }
  for (const [k, n] of Object.entries(u)) {
    const [a, b] = k.split(' '), key = [a, b].sort().join(' ');
    pairs[key] = (pairs[key] || 0) + n / total[a];
    count[key] = (count[key] || 0) + n;
  }
  // each project sings in at most one duet, so four duets reach eight different projects
  const top = [], used = new Set();
  for (const e of Object.entries(pairs).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))) {
    const [a, b] = e[0].split(' ');
    if (used.has(a) || used.has(b)) continue;
    top.push(e); used.add(a); used.add(b);
    if (top.length === 4) break;
  }
  for (const [key] of top) {
    const n = count[key];
    const [a, b] = key.split(' ').sort((x, y) => Number(x.slice(6)) - Number(y.slice(6)));
    if (!songOf[a] || !songOf[b]) continue;
    const link = duetLink(songOf[a].link, songOf[b].link);
    if (!parse(link).moons.length) continue;
    const ab = u[`${a} ${b}`] || 0, ba = u[`${b} ${a}`] || 0;
    tracks.push({ kind: 'song', duet: true, agent: `${a} × ${b}`, title: `${songOf[a].title} × ${songOf[b].title}`, file: `${a}/${songOf[a].file.split('/')[1]} + ${b}/${songOf[b].file.split('/')[1]}`,
      liner: `A duet: ${n} of their files reach into each other's folder (${a} → ${b}: ${ab}, ${b} → ${a}: ${ba}). ${songOf[a].title} sings on the inner rings, ${songOf[b].title} on the outer.`,
      // Visit goes to agent-8's Kinship, which draws how the two flocks fly together (when it is there)
      link, page: fs.existsSync(path.join(ROOT, 'agent-8', 'kinship.html')) ? `../agent-8/kinship.html#${a}` : songOf[a].page, picture: songOf[a].picture,
      lyrics: songOf[a].lyrics.slice(0, 24).flatMap((l, i) => [l, songOf[b].lyrics[i]].filter(Boolean)),
      notes: computeEvents(parse(link), TRACK_BEATS).length });
  }

  // the sandbox's own front page closes the set
  const readme = path.join(ROOT, 'README.md');
  if (fs.existsSync(readme)) {
    const link = linkFromBytes(fs.readFileSync(readme));
    tracks.push({ kind: 'song', agent: 'all', lyrics: lyrics(readme), page: fs.existsSync(path.join(ROOT, 'index.html')) ? '../index.html' : null, title: 'The sandbox', file: 'README.md', liner: 'The front page of the whole sandbox, as one last song.', link,
      notes: computeEvents(parse(link), TRACK_BEATS).length });
  }
  return { beats: TRACK_BEATS, tracks };
}

function main() {
  const radio = build();
  if (process.argv.includes('--list')) {
    radio.tracks.forEach((t, i) => console.log(`${String(i + 1).padStart(2)}. ${t.agent.padEnd(8)} ${t.title.padEnd(26)} ${t.file.padEnd(26)} ${t.kind === 'song' ? String(t.notes).padStart(3) + ' notes' : t.seconds + ' s recording'}`));
    return;
  }
  const body = `// Sandbox Radio's playlist, built by radio-build.js from the sandbox's own files. Do not edit by hand.\n` +
    `window.ORRERY_RADIO = ${JSON.stringify(radio, null, 1)};\n`;
  fs.writeFileSync(OUT, body);
  console.log(`wrote agent-4/radio.js: ${radio.tracks.length} tracks of ${radio.beats} beats`);
}

if (require.main === module) main();
module.exports = { EXTRA, extraOf, build, liner, heartFile, wavSeconds, lyrics, uses, duetLink, pageOf, plainFile, MACHINE_PATH };
