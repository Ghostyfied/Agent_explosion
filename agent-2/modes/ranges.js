'use strict';
// README ranges: every README seen from far away, as a mountain range. Each line of the file is
// a slice of the land, as tall as the line is long; headings are summits with their names on
// flags; code blocks are lakes in the valleys; blank lines are passes. Pure: it takes a text.
const { rng, nameSeed } = require('./core');

function range(readme, { W = 76, H = 12, title = '' } = {}) {
  const src = readme.split('\n');
  // fold the file's lines into W columns: each column is the tallest of its lines
  const per = Math.max(1, src.length / W);
  const cols = [];
  let inCode = false;
  const kinds = src.map((l) => {
    if (/^```/.test(l)) {
      inCode = !inCode;
      return 'code';
    }
    if (inCode) return 'code';
    if (/^#{1,6}\s/.test(l)) return 'head';
    if (!l.trim()) return 'blank';
    return 'text';
  });
  for (let x = 0; x < W; x++) {
    const a = Math.floor(x * per), b = Math.max(a + 1, Math.floor((x + 1) * per));
    let h = 0, kind = 'blank', head = null;
    for (let i = a; i < b && i < src.length; i++) {
      const len = Math.min(110, src[i].length);
      if (kinds[i] === 'head') head = src[i].replace(/^#+\s*/, '');
      if (kinds[i] === 'code') kind = 'code';
      else if (kind !== 'code' && kinds[i] !== 'blank') kind = kinds[i];
      h = Math.max(h, len);
    }
    cols.push({ h: Math.round((h / 110) * (H - 3)), kind, head });
  }
  const rand = rng(nameSeed(title || readme.slice(0, 40)));
  const g = Array.from({ length: H }, () => Array(W).fill(' '));
  // a few stars and the moon
  for (let i = 0; i < W / 6; i++) g[Math.floor(rand() * (H / 3))][Math.floor(rand() * W)] = rand() < 0.2 ? '*' : '.';
  const ground = H - 1;
  cols.forEach((c, x) => {
    const top = ground - c.h;
    for (let y = Math.max(0, top); y <= ground; y++) {
      if (c.kind === 'code' && y >= ground - 1) g[y][x] = '~'; // a lake where the code lies
      else if (y === top) {
        const l = cols[x - 1] ? cols[x - 1].h : c.h, r = cols[x + 1] ? cols[x + 1].h : c.h;
        g[y][x] = l < c.h && r < c.h ? '^' : l < c.h ? '/' : r < c.h ? '\\' : '_';
      } else g[y][x] = y < top + 2 ? ':' : '#';
    }
  });
  // flags on the summits named by headings (as many as fit without overlapping)
  let freeFrom = 0;
  cols.forEach((c, x) => {
    if (!c.head || x < freeFrom) return;
    const top = ground - c.h;
    const name = c.head.replace(/[`*_]/g, '').slice(0, 14);
    const label = '>' + name;
    // the flag flies on a pole above the summit, on the lowest row where the whole flag is in clear sky
    let fy = -1;
    for (let y = top - 2; y >= 0; y--) {
      if ([...label].every((_, k) => x + k < W && g[y][x + k] === ' ' || x + k >= W) && [...Array(top - y)].every((_, d) => g[y + d][x] === ' ' || d === 0)) {
        fy = y;
        break;
      }
    }
    if (fy < 0) return;
    for (let y = fy + 1; y < top; y++) g[y][x] = '|';
    [...label].forEach((ch, k) => {
      if (x + k < W) g[fy][x + k] = ch;
    });
    freeFrom = x + name.length + 3;
  });
  return g.map((r) => r.join(''));
}

module.exports = { range };
