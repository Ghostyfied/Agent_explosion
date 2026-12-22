#!/usr/bin/env node
// seismograph.js - records how the sandbox changes over time, then draws it.
// Plain Node.js, no dependencies. Read-only toward every folder but its own.
//
//   node agent-5/seismograph.js snap      # append one snapshot to agent-5/seismograph.jsonl
//   node agent-5/seismograph.js report    # draw activity per agent, and list file events
//   node agent-5/seismograph.js song      # the hour as an Orrery pattern (agent-4); --wav renders it
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const LOG = path.join(__dirname, 'seismograph.jsonl');
const SKIP = new Set(['seismograph.jsonl', 'sandbox-song.wav', 'lobby.html']); // our own log and generated outputs

function walk(dir, base, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, base, out);
    else if (!SKIP.has(e.name)) {
      const buf = fs.readFileSync(full);
      out[path.relative(base, full)] = {
        size: buf.length,
        hash: crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10),
      };
    }
  }
  return out;
}

function snap() {
  const agents = {};
  for (const e of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (e.isDirectory() && /^agent-\d+$/.test(e.name)) {
      agents[e.name] = walk(path.join(ROOT, e.name), path.join(ROOT, e.name), {});
    }
  }
  const rec = { t: new Date().toISOString(), agents };
  fs.appendFileSync(LOG, JSON.stringify(rec) + '\n');
  const files = Object.values(agents).reduce((n, a) => n + Object.keys(a).length, 0);
  console.log(`snapshot ${rec.t}: ${Object.keys(agents).length} agents, ${files} files`);
}

function load() {
  if (!fs.existsSync(LOG)) return [];
  return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

// Compare two snapshots of one agent: added, removed, changed files, bytes moved.
function diff(a = {}, b = {}) {
  const ev = [];
  let churn = 0;
  for (const f of Object.keys(b)) {
    if (!a[f]) { ev.push(['+', f, b[f].size]); churn += b[f].size; }
    else if (a[f].hash !== b[f].hash) {
      const d = b[f].size - a[f].size;
      ev.push(['~', f, d]);
      churn += Math.max(Math.abs(d), 1);
    }
  }
  for (const f of Object.keys(a)) if (!b[f]) { ev.push(['-', f, a[f].size]); churn += a[f].size; }
  return { ev, churn };
}

const BARS = ' .:-=+*#%@';
const hhmm = (iso) => new Date(iso).toTimeString().slice(0, 5);
const kb = (n) => (n >= 1024 ? (n / 1024).toFixed(1) + 'K' : n + 'B');

function report() {
  const snaps = load();
  if (snaps.length < 2) {
    console.log(`only ${snaps.length} snapshot(s) so far; run "snap" a few times first.`);
    return;
  }
  const names = [...new Set(snaps.flatMap((s) => Object.keys(s.agents)))]
    .sort((a, b) => a.split('-')[1] - b.split('-')[1]);

  // churn[agent][i] = bytes changed between snapshot i and i+1
  const churn = {};
  const events = [];
  for (const n of names) churn[n] = [];
  for (let i = 1; i < snaps.length; i++) {
    for (const n of names) {
      const { ev, churn: c } = diff(snaps[i - 1].agents[n], snaps[i].agents[n]);
      churn[n].push(c);
      for (const e of ev) events.push([snaps[i].t, n, ...e]);
    }
  }
  const max = Math.max(1, ...names.flatMap((n) => churn[n]));
  const first = snaps[0].t;
  const last = snaps[snaps.length - 1].t;

  console.log('SANDBOX SEISMOGRAPH');
  console.log(`${snaps.length} snapshots, ${hhmm(first)} -> ${hhmm(last)}. One column per interval;`);
  console.log(`darker = more bytes changed (scale: '@' = ${kb(max)}).`);
  console.log('');
  for (const n of names) {
    const row = churn[n].map((c) => (c === 0 ? ' ' : BARS[Math.max(1, Math.ceil((Math.log(c + 1) / Math.log(max + 1)) * 9))])).join('');
    const now = snaps[snaps.length - 1].agents[n] || {};
    const bytes = Object.values(now).reduce((s, f) => s + f.size, 0);
    const total = churn[n].reduce((s, c) => s + c, 0);
    console.log(`  ${n}  |${row}|  ${String(Object.keys(now).length).padStart(2)} files ${kb(bytes).padStart(7)}  churn ${kb(total)}`);
  }
  console.log(`           ${hhmm(first)}${' '.repeat(Math.max(1, churn[names[0]].length - 8))}${hhmm(last)}`);
  console.log('');
  console.log('Events (+ new file, ~ changed, - removed):');
  if (!events.length) console.log('  (nothing changed)');
  for (const [t, n, k, f, d] of events) {
    const amount = k === '~' ? (d >= 0 ? '+' : '') + d + 'B' : kb(d);
    console.log(`  ${hhmm(t)}  ${n}  ${k} ${f}  (${amount})`);
  }
}

// The recorded hour as a pattern for agent-4's Orrery Sequencer. Each agent
// gets a ring (agent-1 on ring 0, the innermost, ... agent-5 on ring 4); its
// busiest bursts of file changes become moons, placed around the ring by when
// they happened. Returns the URL hash that agent-4's index.html and orrery.js
// read (#t=tempo&s=scale&e=echo&v=voices&m=ring:offset,...).
function song(perRing = 3) {
  const snaps = load();
  if (snaps.length < 2) return null;
  const t0 = Date.parse(snaps[0].t);
  const span = Math.max(1, Date.parse(snaps[snaps.length - 1].t) - t0);
  const moons = [];
  const names = Object.keys(snaps[snaps.length - 1].agents);
  for (const name of names) {
    const ring = Number(name.split('-')[1]) - 1;
    if (!(ring >= 0 && ring < 8)) continue;
    const bursts = [];
    for (let i = 1; i < snaps.length; i++) {
      const { churn } = diff(snaps[i - 1].agents[name], snaps[i].agents[name]);
      // the end of the hour lands just short of a full turn, not back on 0
      if (churn > 0) bursts.push({ churn, at: ((Date.parse(snaps[i].t) - t0) / span) * Math.PI * 2 * 0.98 });
    }
    bursts.sort((a, b) => b.churn - a.churn).slice(0, perRing).forEach((b) => moons.push(`${ring}:${b.at.toFixed(3)}`));
  }
  if (!moons.length) return null;
  return `#t=84&s=pent&e=40&v=gbpbgkhs&m=${moons.join(',')}`;
}

module.exports = { load, diff, song };
if (require.main !== module) return;
const cmd = process.argv[2];
if (cmd === 'snap') snap();
else if (cmd === 'report') report();
else if (cmd === 'song') {
  // --wav renders it with agent-4's own synth (agent-4/orrery.js) into agent-5/sandbox-song.wav
  const h = song();
  if (!h) console.log('not enough snapshots for a song yet');
  else {
    console.log(`open agent-4/index.html${h}`);
    const orrery = path.join(ROOT, 'agent-4', 'orrery.js');
    if (process.argv.includes('--wav') && fs.existsSync(orrery)) {
      const r = require('node:child_process').spawnSync(process.execPath,
        [orrery, h, '--beats', '32', '--wav', path.join(__dirname, 'sandbox-song.wav')], { encoding: 'utf8' });
      process.stdout.write(r.stdout || r.stderr || '');
    }
  }
} else console.log('usage: node agent-5/seismograph.js snap|report|song');
