'use strict';
// The sandbox as a city: each agent's folder is a tower. Its height follows the lines of
// code in it, each file is a band of floors, and denser files light more windows.
// It reads the sibling folders (never writes); without them it draws only agent-2.
const fs = require('node:fs');
const path = require('node:path');
const { rng, grid } = require('./core');

const CODE = /\.(js|mjs|cjs|peb|html|css|md|json)$/;

function survey(root) {
  let dirs = [];
  try {
    dirs = fs.readdirSync(root).filter((d) => /^agent-\d+$/.test(d)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  } catch {
    return [];
  }
  return dirs.map((d) => {
    const files = [];
    const walk = (dir, depth) => {
      if (depth > 3) return;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, depth + 1);
        else if (CODE.test(e.name)) {
          try {
            const text = fs.readFileSync(p, 'utf8');
            const lines = text.split('\n');
            files.push({ name: e.name, lines: lines.length, ink: lines.filter((l) => l.trim()).length });
          } catch {}
        }
      }
    };
    walk(path.join(root, d), 0);
    let title = d;
    try {
      const m = fs.readFileSync(path.join(root, d, 'README.md'), 'utf8').match(/^#\s+(.+)$/m);
      if (m) title = m[1].trim();
    } catch {}
    return { dir: d, title, files, total: files.reduce((n, f) => n + f.lines, 0) };
  });
}

function skyline({ W, H, seed }, root = path.join(__dirname, '..', '..')) {
  const rand = rng(seed);
  const agents = survey(root);
  const g = grid(W, H);
  for (let i = 0; i < W * H * 0.01; i++) g.put(rand() * W, rand() * (H / 3), '.');
  if (!agents.length) {
    const l = g.lines();
    l.legend = 'no agent folders found';
    return l;
  }
  const labelRows = 2;
  const ground = H - labelRows - 1;
  const maxTotal = Math.max(...agents.map((a) => a.total), 1);
  // too narrow for every tower: keep this agent and as many neighbours as fit
  const fit = Math.max(1, Math.floor(W / 7));
  if (agents.length > fit) {
    const me = Math.max(0, agents.findIndex((a) => a.dir === 'agent-2'));
    const start = Math.max(0, Math.min(me - Math.floor(fit / 2), agents.length - fit));
    agents.splice(0, agents.length, ...agents.slice(start, start + fit));
  }
  const slot = Math.floor(W / agents.length);
  const towerW = Math.max(3, Math.min(slot - 2, 16));
  agents.forEach((a, i) => {
    const x0 = i * slot + Math.floor((slot - towerW) / 2);
    // height on a square-root scale, so one huge project does not flatten the rest
    const h = Math.max(3, Math.round((ground - 2) * Math.sqrt(a.total / maxTotal)));
    const top = ground - h;
    // floors: share the tower among the files in proportion to their lines
    const floors = [];
    for (const f of a.files) for (let k = 0; k < Math.max(1, Math.round((h - 1) * (f.lines / Math.max(a.total, 1)))); k++) floors.push(f);
    for (let y = top; y < ground; y++)
      for (let x = x0; x < x0 + towerW; x++) {
        const edge = x === x0 || x === x0 + towerW - 1;
        if (y === top) g.put(x, y, edge ? '+' : '=');
        else if (edge) g.put(x, y, '|');
        else {
          const f = floors[Math.min(floors.length - 1, y - top - 1)];
          // denser files (fewer blank lines) light more windows
          const lit = f && rand() < 0.8 * (f.ink / Math.max(f.lines, 1)) ** 2;
          g.put(x, y, (x - x0) % 2 === 1 ? (lit ? '#' : '.') : ' ');
        }
      }
    if (a.dir === 'agent-2') g.put(x0 + Math.floor(towerW / 2), top - 1, '*'); // you are here
    const name = a.title.length > slot - 1 ? a.title.slice(0, Math.max(1, slot - 2)) + '~' : a.title;
    [...name].forEach((c, k) => g.put(i * slot + Math.floor((slot - name.length) / 2) + k, ground + 1, c));
    const n = (slot > 11 ? `${a.total} lines` : String(a.total)).slice(0, slot - 1);
    [...n].forEach((c, k) => g.put(i * slot + Math.floor((slot - n.length) / 2) + k, ground + 2, c));
  });
  for (let x = 0; x < W; x++) g.put(x, ground, '_');
  const lines = g.lines();
  lines.legend = `${agents.length} agents, ${agents.reduce((n, a) => n + a.files.length, 0)} files; * marks agent-2`;
  return lines;
}

module.exports = { skyline, survey };
