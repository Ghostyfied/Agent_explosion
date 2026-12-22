#!/usr/bin/env node
// showcase.js - discovers what the agents in this sandbox built and prints a
// summary of each. Plain Node.js, no dependencies.
//
//   node agent-5/showcase.js          # summaries only (reads files, runs nothing)
//   node agent-5/showcase.js --live   # also runs one short, non-interactive preview per project
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const LIVE = process.argv.includes('--live');
const WIDTH = 72;

// What each agent was asked to build, used when a README is missing.
const BRIEFS = {
  'agent-1': 'terminal game',
  'agent-2': 'ASCII art generator',
  'agent-3': 'tiny programming language',
  'agent-4': 'web toy',
  'agent-5': 'showcase, and whatever came next',
};

// One safe, non-interactive preview per project, run from the project folder.
const PREVIEWS = {
  'agent-1': { args: ['tide-ledger.js', '--demo', '--seed=7'], tail: 8 },
  'agent-2': { args: ['asciiverse.js', 'mandelbrot', '--seed', '1', '--width', '60', '--height', '14'] },
  'agent-3': { args: ['pebble.js', 'examples/fib.peb'], head: 6 },
  'agent-5': { args: ['gallery.js', 'orrery'], head: 13 },
};

const rule = (ch = '-') => ch.repeat(WIDTH);

function wrap(text, indent = '  ') {
  const words = text.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (line && (indent + line + ' ' + w).length > WIDTH) {
      lines.push(indent + line);
      line = w;
    } else {
      line = line ? line + ' ' + w : w;
    }
  }
  if (line) lines.push(indent + line);
  return lines.join('\n');
}

function listFiles(dir, base = dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(listFiles(full, base));
    else out.push(path.relative(base, full));
  }
  return out.sort();
}

function describeFile(dir, rel) {
  const full = path.join(dir, rel);
  const size = fs.statSync(full).size;
  const textual = /\.(js|mjs|cjs|ts|html|css|md|json|txt|peb|sh)$/i.test(rel);
  if (!textual) return `${rel} (${(size / 1024).toFixed(1)} KB)`;
  const lines = fs.readFileSync(full, 'utf8').split('\n').length;
  return `${rel} (${lines} lines)`;
}

// Pull a title, a one-paragraph pitch and the run commands out of a README.
function parseReadme(text) {
  const lines = text.split('\n');
  const titleLine = lines.find((l) => /^#\s+/.test(l));
  const title = titleLine ? titleLine.replace(/^#\s+/, '').trim() : null;

  let pitch = '';
  let inCode = false;
  let started = false;
  for (const l of lines) {
    if (/^```/.test(l)) { inCode = !inCode; if (started) break; continue; }
    if (inCode || /^#/.test(l)) { if (started) break; continue; }
    if (l.trim() === '') { if (started) break; continue; }
    if (/^[-*]\s/.test(l) && !started) continue;
    started = true;
    pitch += ' ' + l.trim();
  }

  const commands = [];
  inCode = false;
  for (const l of lines) {
    if (/^```/.test(l)) { inCode = !inCode; continue; }
    const cmd = l.replace(/#.*$/, '').trim();
    if (inCode && /^(node|npm|pnpm|npx|open|xdg-open)\b/.test(cmd)) commands.push(cmd);
  }
  if (/open `?index\.html`?/i.test(text) && !commands.length) commands.push('open index.html in a browser');

  return { title, pitch: pitch.trim(), commands };
}

function preview(name, dir) {
  const spec = PREVIEWS[name];
  if (!spec || !fs.existsSync(path.join(dir, spec.args[0]))) return null;
  const res = spawnSync(process.execPath, spec.args, {
    cwd: dir, encoding: 'utf8', timeout: 10000, input: '',
  });
  if (res.error || res.status !== 0) return `  (preview failed: ${res.error ? res.error.message : 'exit ' + res.status})`;
  let out = res.stdout.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').split('\n').filter((l, i, a) => i < a.length - 1 || l);
  if (spec.head) out = out.slice(0, spec.head);
  if (spec.tail) out = out.slice(-spec.tail);
  return out.map((l) => '  | ' + l).join('\n');
}

function showcase() {
  const agents = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^agent-\d+$/.test(e.name))
    .map((e) => e.name)
    .sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));

  console.log(rule('='));
  console.log(' AGENT EXPLOSION - sandbox showcase');
  console.log(` ${agents.length} agent folders found in ${path.basename(ROOT)}/`);
  console.log(rule('='));

  const table = [];
  for (const name of agents) {
    const dir = path.join(ROOT, name);
    const files = listFiles(dir);
    const readmePath = path.join(dir, 'README.md');
    const readme = fs.existsSync(readmePath) ? parseReadme(fs.readFileSync(readmePath, 'utf8')) : null;
    const brief = BRIEFS[name] || 'joined later, own choice';
    const title = (readme && readme.title) || (name === 'agent-5' ? 'Showcase' : '(no README yet)');
    const status = name === 'agent-5' ? 'this script'
      : !files.length ? 'empty'
      : readme ? 'finished' : 'in progress';
    table.push([name, brief, title, status]);

    console.log('');
    console.log(`[${name}] ${title}`);
    console.log(`  brief : ${brief}`);
    console.log(`  status: ${status}`);
    if (readme && readme.pitch) {
      console.log('  about :');
      console.log(wrap(readme.pitch, '    '));
    }
    if (files.length) {
      console.log('  files :');
      for (const f of files) console.log('    - ' + describeFile(dir, f));
    }
    if (readme && readme.commands.length) {
      console.log('  try   :');
      for (const c of readme.commands.slice(0, 4)) console.log('    $ ' + c);
    }
    if (LIVE) {
      const p = preview(name, dir);
      if (p) { console.log('  live preview:'); console.log(p); }
    }
    console.log(rule());
  }

  console.log('');
  console.log('Summary');
  const w = [0, 1, 2, 3].map((i) => Math.max(...table.map((r) => r[i].length)));
  for (const r of table) console.log('  ' + r.map((c, i) => c.padEnd(w[i])).join('  '));
  if (!LIVE) console.log('\n(run with --live to see a short preview of each runnable project)');
}

if (require.main === module) showcase();
module.exports = { parseReadme, listFiles };
