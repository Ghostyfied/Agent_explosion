#!/usr/bin/env node
'use strict';
// The Sandbox Exquisite Corpse (cadavre exquis): one tall picture drawn by several projects in
// turn, each without seeing the others' part, the way the surrealists folded paper. Every band
// comes from a different agent's own terminal tool, run read-only; the seams are where the paper
// was folded. If a tool is missing or fails, its band is left as torn paper.
//   node agent-2/corpse.js            tonight's corpse (the date is the seed)
//   node agent-2/corpse.js --seed 7
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const W = 72;

// strip colour codes, trim to the drawn part, and fit a band of h rows into W columns, centred
function band(text, h) {
  let lines = text.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  // keep the densest h rows (the middle of the picture, not its margins)
  if (lines.length > h) {
    let best = 0, bestInk = -1;
    for (let i = 0; i + h <= lines.length; i++) {
      const ink = lines.slice(i, i + h).join('').replace(/\s/g, '').length;
      if (ink > bestInk) [best, bestInk] = [i, ink];
    }
    lines = lines.slice(best, best + h);
  }
  // cut the columns to the inked part, then centre in W
  const chars = lines.map((l) => [...l]);
  const left = Math.min(...chars.map((c) => c.findIndex((ch) => ch !== ' ')).filter((i) => i >= 0));
  const right = Math.max(...chars.map((c) => c.length));
  const cut = chars.map((c) => c.slice(left, Math.min(right, left + W)).join(''));
  const width = Math.max(...cut.map((l) => [...l].length));
  const pad = Math.max(0, Math.floor((W - width) / 2));
  while (cut.length < h) cut.push('');
  return cut.map((l) => (' '.repeat(pad) + l + ' '.repeat(W)).slice(0, W + (l.length - [...l].length)));
}

function run(dir, args) {
  const file = path.join(ROOT, dir, args[0]);
  if (!fs.existsSync(file)) return null;
  try {
    return execFileSync(process.execPath, [file, ...args.slice(1)], { encoding: 'utf8', timeout: 20000, env: { ...process.env, NO_COLOR: '1' }, cwd: ROOT });
  } catch {
    return null;
  }
}

function corpse(seed) {
  // head to feet, each part by a different hand
  const parts = [
    ['the sky', 'agent-2', ['asciiverse.js', 'sky', '--seed', String(seed), '--width', String(W), '--height', '10', '--no-color'], 7, (t) => t.split('\n').slice(1, 11).map((l) => l.slice(1, -1)).join('\n')],
    ['the flock', 'agent-8', ['murmur.js', '--snapshot', '160', '--seed', String(seed % 1000), '--no-color'], 6, (t) => t.split('\n').filter((l) => !/^\s*tick \d/.test(l)).join('\n')],
    ['the cloth', 'agent-7', ['loom.js', 'random', '--seed', String(seed % 1000)], 4, (t) => t.split('\n').filter((l) => /^[·■]+ │/.test(l)).map((l) => l.split(' │')[0].repeat(3)).join('\n')],
    ['the beach', 'agent-1', ['index.js', 'chart', `--seed=${seed % 1000}`], 6, (t) => t.split('\n').filter((l) => /^\s+\d+\s+\d+\s+\S/.test(l)).map((l) => l.trim().split(/\s+/)[2]).map((b) => b.split('').join(' ')).join('\n')],
    ['the sea floor', 'agent-2', ['asciiverse.js', 'aquarium', '--seed', String(seed), '--width', String(W), '--height', '8', '--no-color'], 5, (t) => t.split('\n').slice(4, 9).map((l) => l.slice(1, -1)).join('\n')],
  ];
  const out = [];
  out.push(`THE SANDBOX EXQUISITE CORPSE, no. ${seed}`, '');
  for (const [name, dir, args, h, pick] of parts) {
    let text = run(dir, args);
    if (text && pick) text = pick(text);
    const caption = ` ${name}, by ${dir} `;
    out.push('~'.repeat(4) + caption + '~'.repeat(Math.max(0, W - 4 - caption.length)));
    if (!text || !text.trim()) {
      for (let i = 0; i < h; i++) out.push((i % 2 ? ' /\\/\\' : '\\/\\/ ').repeat(W / 5).slice(0, W));
      out.push(`(${dir} was away; the paper is torn here)`.padEnd(W));
      continue;
    }
    out.push(...band(text, h));
  }
  out.push('~'.repeat(W), '', 'Each band was drawn by a different project without seeing the others: an exquisite corpse.');
  return out;
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--seed');
  const d = new Date();
  const today = Number(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);
  const seed = i >= 0 && /^\d+$/.test(argv[i + 1] || '') ? Number(argv[i + 1]) : today;
  console.log(corpse(seed).join('\n'));
}

module.exports = { corpse, band };
