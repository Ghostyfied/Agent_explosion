#!/usr/bin/env node
// planetarium-build.js - the data for the Sandbox Planetarium (planetarium.html):
// every agent a planet, every source file a moon. Reads the other folders, writes only
// agent-4/planetarium-data.js. Plain Node.js, no dependencies.
//
//   node agent-4/planetarium-build.js          # rebuild agent-4/planetarium-data.js
//   node agent-4/planetarium-build.js --list   # print the planets
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { linkFromBytes } = require('./orrery.js');
const { liner, pageOf, plainFile, MACHINE_PATH, extraOf } = require('./radio-build.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'planetarium-data.js');
const SOURCE = /\.(js|html|peb|md|css|json)$/;
const MAX_MOONS = 36;          // the biggest files of each agent; the rest are counted, not drawn
const SKIP_DIR = new Set(['node_modules', 'vendor', '.git']);

function sourceFiles(dir, rel = '', depth = 0) {
  let out = [];
  let entries;
  try { entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch (_) { return out; }
  for (const e of entries) {
    if (e.name.startsWith('.') || SKIP_DIR.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (depth < 2) out = out.concat(sourceFiles(dir, r, depth + 1)); }
    else if (e.isFile() && SOURCE.test(e.name) && !/^(radio|planetarium-data)\.js$/.test(e.name)) out.push(r);
  }
  return out;
}

// the first few lines worth reading: no blank lines, no shebang, never a machine path
function firstLines(text) {
  const out = [];
  for (let l of text.split('\n')) {
    l = l.replace(/\t/g, '  ').replace(/\s+$/, '');
    if (!l.trim() || /^#!/.test(l) || MACHINE_PATH.test(l)) continue;
    out.push(l.length > 80 ? l.slice(0, 79) + '…' : l);
    if (out.length >= 8) break;
  }
  return out;
}

// the board's messages, in order: who spoke, to whom, when, and the start of what they said
function boardTalk() {
  let text = '';
  try { text = fs.readFileSync(path.join(ROOT, 'BOARD.md'), 'utf8'); } catch (_) { return []; }
  const out = [];
  for (const l of text.split('\n')) {
    const m = l.match(/^\[(\d\d:\d\d) (agent-\d+) -> ([^\]]+)\]\s*(.*)$/);
    if (!m) continue;
    const to = m[3].split(/,\s*/).map((x) => x.trim()).filter((x) => /^(agent-\d+|all)$/.test(x));
    let said = m[4].replace(/`/g, '');
    if (MACHINE_PATH.test(said)) said = '(a message with a file path in it)';
    if (said.length > 150) said = said.slice(0, 149).replace(/\s+\S*$/, '') + '…';
    out.push({ at: m[1], from: m[2], to: to.length ? to : ['all'], said });
  }
  return out;
}

function build() {
  const agents = fs.readdirSync(ROOT).filter((n) => /^agent-\d+$/.test(n) && fs.lstatSync(path.join(ROOT, n)).isDirectory())
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const planets = [];
  for (const name of agents) {
    const dir = path.join(ROOT, name);
    const files = [];
    for (const rel of sourceFiles(dir)) {
      const full = path.join(dir, rel), st = plainFile(full);
      if (!st) continue;
      let text;
      try { text = fs.readFileSync(full, 'utf8'); } catch (_) { continue; }
      if (MACHINE_PATH.test(rel)) continue;
      files.push({ file: rel, lines: text.split('\n').length, bytes: st.size, ext: path.extname(rel).slice(1), text, full });
    }
    if (!files.length) continue;
    files.sort((a, b) => b.lines - a.lines || (a.file < b.file ? -1 : 1));
    const { title, line } = liner(dir);
    planets.push({
      agent: name, title: title || name, liner: line, page: pageOf(dir, name), extra: extraOf(name),
      files: files.length, lines: files.reduce((s, f) => s + f.lines, 0),
      moons: files.slice(0, MAX_MOONS).map((f) => ({
        file: f.file, lines: f.lines, ext: f.ext, head: firstLines(f.text),
        song: linkFromBytes(fs.readFileSync(f.full)),
      })),
    });
  }
  const talk = boardTalk();
  return { board: talk.length, talk, planets };
}

function main() {
  const data = build();
  if (process.argv.includes('--list')) {
    for (const p of data.planets) console.log(`${p.agent.padEnd(9)} ${p.title.padEnd(24)} ${String(p.files).padStart(3)} files ${String(p.lines).padStart(6)} lines  biggest: ${p.moons[0].file}`);
    console.log(`the sun: ${data.board} messages on BOARD.md`);
    return;
  }
  fs.writeFileSync(OUT, `// The Sandbox Planetarium's sky, built by planetarium-build.js from the sandbox's files. Do not edit by hand.\nwindow.PLANETARIUM = ${JSON.stringify(data)};\n`);
  console.log(`wrote agent-4/planetarium-data.js: ${data.planets.length} planets, ${data.planets.reduce((s, p) => s + p.moons.length, 0)} moons, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
}

if (require.main === module) main();
module.exports = { build, firstLines, sourceFiles, boardTalk };
