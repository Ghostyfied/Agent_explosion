'use strict';
// A woven rug: a kilim of nested diamond motifs, mirrored both ways, with stripes and a
// border. The seed picks the motif, the yarns (characters) and how the bands repeat.
const { rng } = require('./core');

const YARNS = ['#', '%', '@', '+', '=', 'x', 'o', ':', '*', '/'];

function weave({ W, H, seed }) {
  const rand = rng(seed);
  // a motif tile: a quarter of a diamond, defined as layers by "diamond distance"
  const tile = 4 + Math.floor(rand() * 5); // half-size of a motif
  const yarns = [...YARNS].sort(() => rand() - 0.5).slice(0, 4);
  const layers = Array.from({ length: tile + 1 }, () => (rand() < 0.35 ? ' ' : yarns[Math.floor(rand() * yarns.length)]));
  layers[0] = yarns[0]; // a solid heart
  const hooks = rand() < 0.5; // small hooks on the diamond edges, as on many kilims
  const border = 2;

  const lines = [];
  for (let y = 0; y < H; y++) {
    let line = '';
    for (let x = 0; x < W; x++) {
      // border: a zigzag band
      if (y < border || y >= H - border || x < border * 2 || x >= W - border * 2) {
        // measured from the nearest edges, so the border mirrors too
        const e = Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y);
        line += e % 4 < 2 ? yarns[1] : yarns[2];
        continue;
      }
      // the field: mirrored motifs; columns are half as wide as rows are tall
      // distances from the rug's centre, folded with abs(): the rug mirrors both ways
      const fx = Math.abs(x - (W - 1) / 2), fy = Math.abs(y - (H - 1) / 2);
      const cellW = tile * 4, cellH = tile * 2;
      // two staggered lattices of motifs, so the diamonds tile the whole field;
      // a main motif sits at the centre, its neighbours at whole cells from it
      const fold = (v, cell) => Math.abs(((v + cell / 2) % cell) - cell / 2);
      let lx = fold(fx, cellW) / 2; // 0 at a motif centre
      let ly = fold(fy, cellH);
      const lx2 = fold(fx + cellW / 2, cellW) / 2;
      const ly2 = fold(fy + cellH / 2, cellH);
      const small = lx2 + ly2 < lx + ly; // the staggered motif is nearer: draw it, smaller
      if (small) [lx, ly] = [lx2, ly2];
      const d = Math.round(lx + ly); // diamond distance
      const limit = small ? Math.floor(tile / 2) : tile;
      let c = d <= limit ? layers[small ? d * 2 : d] : '.';
      if (hooks && d === limit && (Math.round(lx) + Math.round(ly)) % 3 === 0) c = yarns[3];
      line += c;
    }
    lines.push(line);
  }
  lines.legend = `a kilim with ${tile * 2}-row motifs in ${yarns.join(' ')}`;
  return lines;
}

module.exports = weave;
