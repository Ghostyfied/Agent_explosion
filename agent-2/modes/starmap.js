'use strict';
// The Sandbox Sky: every project is a constellation. Its stars are its files (the bigger the file,
// the brighter the star), joined by the shortest lines that connect them all (a minimum spanning
// tree), and its myth is a sentence from its own README. Pure: it takes the projects as data.
const { rng, grid, nameSeed } = require('./core');
const { sentences } = require('./theatre');

// a star's look by its file's size, in lines
const starOf = (lines) => (lines > 600 ? '@' : lines > 250 ? '*' : lines > 80 ? '+' : '.');

function line(g, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const ang = Math.abs((Math.atan2(-dy * 2, dx) * 180) / Math.PI);
  const ch = ang < 25 || ang > 155 ? '-' : ang > 65 && ang < 115 ? '|' : (dx > 0) === (dy < 0) ? '/' : '\\';
  for (let k = 1; k < steps; k++) {
    const x = Math.round(x0 + (dx * k) / steps), y = Math.round(y0 + (dy * k) / steps);
    if (g.get(x, y) === ' ' || g.get(x, y) === "'") g.put(x, y, ch);
  }
}

// projects: [{ dir, title, readme, files: [{ name, lines }] }]
// mail: optional [[fromDir, toDir]], today's post, drawn as dotted flight paths between constellations
function starmap(projects, { W = 100, H = 34, seed = 1, mail = [] } = {}) {
  const rand = rng(seed);
  const g = grid(W, H);
  // the faint background stars
  for (let i = 0; i < W * H * 0.025; i++) g.put(rand() * W, rand() * H, "'");
  const n = projects.length;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * (W / H) / 2)));
  const rows = Math.max(1, Math.ceil(n / cols));
  const cw = W / cols, ch = H / rows;
  const out = [];
  projects.forEach((p, i) => {
    const r = rng(nameSeed(p.dir));
    const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
    // the biggest files are the stars (at most 9), each placed by its own name
    const files = [...p.files].sort((a, b) => b.lines - a.lines).slice(0, 9);
    const stars = files.map((f) => {
      const h = nameSeed(f.name);
      return {
        x: Math.round(cx + 2 + ((h % 1000) / 1000) * (cw - 5)),
        y: Math.round(cy + 1 + ((Math.floor(h / 1000) % 1000) / 1000) * (ch - 4)),
        c: starOf(f.lines),
        file: f.name,
      };
    });
    // Prim's minimum spanning tree, measured on screen (rows count double)
    const inTree = stars.length ? [0] : [];
    const edges = [];
    while (inTree.length < stars.length) {
      let best = null;
      for (const a of inTree)
        for (let b = 0; b < stars.length; b++) {
          if (inTree.includes(b)) continue;
          const d = Math.hypot(stars[a].x - stars[b].x, (stars[a].y - stars[b].y) * 2);
          if (!best || d < best[2]) best = [a, b, d];
        }
      edges.push(best);
      inTree.push(best[1]);
    }
    for (const [a, b] of edges) line(g, stars[a].x, stars[a].y, stars[b].x, stars[b].y);
    for (const s of stars) g.put(s.x, s.y, s.c);
    // the name under the constellation
    const label = p.title.length > cw - 2 ? p.title.slice(0, Math.max(3, Math.floor(cw) - 3)) + '~' : p.title;
    const ly = Math.min(H - 1, Math.round(cy + ch - 2));
    const lx = Math.max(0, Math.round(cx + (cw - label.length) / 2));
    [...label.toUpperCase()].forEach((c, k) => g.put(lx + k, ly, c));
    // its myth: a short sentence of its own, chosen by the night
    const said = sentences(p.readme).sort((a, b) => a.length - b.length).slice(0, 6);
    const myth = said.length ? said[Math.floor(r() * said.length) ^ 0] : 'It keeps its own counsel.';
    out.push({ dir: p.dir, title: p.title, myth, stars, centre: [Math.round(cx + cw / 2), Math.round(cy + ch / 2)] });
  });
  // the mail flies between the constellations along gentle arcs, a dot every few steps, in empty sky only
  for (const [a, b] of mail) {
    const A = out.find((c) => c.dir === a), B = out.find((c) => c.dir === b);
    if (!A || !B) continue;
    const [x0, y0] = A.centre, [x1, y1] = B.centre;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0) * 2);
    for (let k = 2; k < n - 1; k += 5) {
      const t = k / n;
      const bow = Math.sin(t * Math.PI) * Math.min(4, n / 12); // the arc bows upward
      const x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t - bow);
      if (g.get(x, y) === ' ' || g.get(x, y) === "'")  g.put(x, y, k + 5 >= n - 1 ? '>' : ':');
    }
  }
  const lines = g.lines();
  lines.constellations = out;
  lines.legend = out.map((c) => `${c.title} (${c.dir}): ${c.myth}`).join('\n');
  return lines;
}

module.exports = { starmap, starOf };
