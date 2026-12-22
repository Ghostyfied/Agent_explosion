'use strict';
// A night sky with invented constellations: stars grouped into figures,
// joined by a minimum spanning tree, named, and each given a short myth.
const { rng, grid } = require('./core');

const ADJ = ['Drowsy', 'Lesser', 'Broken', 'Patient', 'Wandering', 'Silver', 'Crooked', 'Lost', 'Laughing', 'Second'];
const NOUN = ['Heron', 'Lantern', 'Ferryman', 'Kettle', 'Fox', 'Anchor', 'Weaver', 'Goat', 'Ladder', 'Whale', 'Cartographer', 'Oar'];
const MYTH = [
  'who stole a coal from the moon and hid it in the sea',
  'who counted the waves and fell asleep at nine hundred',
  'who carried the first postcard across the water',
  'who was promised a river and was given a road',
  'who tied the islands together so they would not drift',
  'who lost a bet to the tide and still owes it',
  'who rows backwards to see where she has been',
  'who taught the gulls to argue',
];

function line(g, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  // which stroke fits this direction on screen (rows are twice as tall as columns are wide)
  const ang = Math.abs((Math.atan2(-dy * 2, dx) * 180) / Math.PI);
  const ch = ang < 25 || ang > 155 ? '-' : ang > 65 && ang < 115 ? '|' : (dx > 0) === (dy < 0) ? '/' : '\\';
  for (let k = 1; k < steps; k++) {
    const x = Math.round(x0 + (dx * k) / steps), y = Math.round(y0 + (dy * k) / steps);
    if (g.get(x, y) === ' ') g.put(x, y, ch);
  }
}

function sky({ W, H, seed }) {
  const rand = rng(seed);
  const g = grid(W, H);
  // background stars
  for (let i = 0; i < W * H * 0.03; i++) g.put(rand() * W, rand() * H, rand() < 0.85 ? '.' : ',');

  // figures: each a cluster of 4-7 bright stars around a centre, centres kept apart
  const count = Math.max(1, Math.min(4, Math.floor((W * H) / 450)));
  const centres = [];
  for (let tries = 0; centres.length < count && tries < 200; tries++) {
    const c = [6 + rand() * (W - 12), 3 + rand() * (H - 6)];
    if (centres.every((o) => Math.hypot(o[0] - c[0], (o[1] - c[1]) * 2) > Math.min(W, H * 2) / 3)) centres.push(c);
  }
  const used = new Set();
  const myths = [...MYTH]; // no two figures share a story
  const figures = centres.map(([cx, cy]) => {
    const n = 4 + Math.floor(rand() * 4);
    const stars = [];
    for (let i = 0; i < n; i++)
      stars.push([Math.round(cx + (rand() - 0.5) * W * 0.25), Math.round(cy + (rand() - 0.5) * H * 0.45)].map((v, k) => Math.max(1, Math.min((k ? H : W) - 2, v))));
    // Prim's minimum spanning tree, with screen distance (rows count double)
    const inTree = [0];
    const edges = [];
    while (inTree.length < stars.length) {
      let best = null;
      for (const a of inTree)
        for (let b = 0; b < stars.length; b++) {
          if (inTree.includes(b)) continue;
          const d = Math.hypot(stars[a][0] - stars[b][0], (stars[a][1] - stars[b][1]) * 2);
          if (!best || d < best[2]) best = [a, b, d];
        }
      edges.push(best);
      inTree.push(best[1]);
    }
    let name;
    do name = `The ${ADJ[Math.floor(rand() * ADJ.length)]} ${NOUN[Math.floor(rand() * NOUN.length)]}`;
    while (used.has(name));
    used.add(name);
    return { stars, edges, name, myth: myths.splice(Math.floor(rand() * myths.length), 1)[0] };
  });

  // draw lines first, then the stars on top, then the labels
  for (const f of figures) for (const [a, b] of f.edges) line(g, ...f.stars[a], ...f.stars[b]);
  for (const f of figures) f.stars.forEach(([x, y], i) => g.put(x, y, i === 0 ? '@' : rand() < 0.5 ? '*' : '+'));
  figures.forEach((f, i) => {
    const [x, y] = f.stars.reduce((lo, s) => (s[1] > lo[1] ? s : lo)); // the lowest star
    const label = `${'ABCD'[i]}`;
    g.put(Math.min(W - 1, x + 1), Math.min(H - 1, y + 1), label);
  });

  const lines = g.lines();
  lines.legend = figures.map((f, i) => `${'ABCD'[i]}  ${f.name}, ${f.myth}.`).join('\n  ');
  return lines;
}

module.exports = sky;
