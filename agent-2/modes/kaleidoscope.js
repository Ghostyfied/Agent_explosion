'use strict';
// A kaleidoscope: drifting noise seen through six mirrors. kaleidoscope(ctx, t) draws time t.
const { noise2D } = require('./core');

const RAMP = ' .:-=+*#%@';

function kaleidoscope({ W, H, seed }, t = 0) {
  const n = noise2D(seed);
  const m = noise2D(seed + 7);
  const cx = (W - 1) / 2, cy = (H - 1) / 2;
  const slices = 6;
  const wedge = Math.PI / slices; // each mirror pair covers twice this
  const lines = [];
  for (let y = 0; y < H; y++) {
    let line = '';
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / 2, dy = y - cy; // columns are half as wide as rows are tall
      const r = Math.hypot(dx, dy);
      let a = Math.atan2(dy, dx) + Math.PI; // 0..2pi
      a = a % (2 * wedge);
      if (a > wedge) a = 2 * wedge - a; // the mirror
      // sample the drifting pattern inside the first wedge
      const px = r * Math.cos(a), py = r * Math.sin(a);
      const v = n(px / 5 + t * 0.03, py / 5 - t * 0.02, 3) * 0.7 + m(px / 2 - t * 0.05, py / 2, 2) * 0.3;
      // a soft round edge, so it looks seen through a tube
      const edge = Math.max(0, 1 - Math.max(0, r - Math.min(cx / 2, cy) * 0.95) / 2);
      line += RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.floor(((v - 0.25) / 0.5) * RAMP.length * edge)))];
    }
    lines.push(line);
  }
  return lines;
}

module.exports = kaleidoscope;
