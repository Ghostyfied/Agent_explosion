'use strict';
// An ASCII homage to agent-4's Orrery Sequencer: eight rings turn around a sun at
// 3, 4, 5, 6, 7, 8, 10 and 12 beats per turn; a moon flashes when it crosses the
// meridian at the top, and a piano roll along the bottom shows the last beats.
const { rng, grid } = require('./core');

const PERIODS = [3, 4, 5, 6, 7, 8, 10, 12];
const SUB = 8; // animation steps per beat

function setup(seed) {
  const rand = rng(seed);
  // each ring gets 0-2 moons at whole-beat offsets
  return PERIODS.map((p) => {
    const moons = [];
    const n = rand() < 0.2 ? 0 : rand() < 0.6 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const beat = Math.floor(rand() * p);
      if (!moons.includes(beat)) moons.push(beat);
    }
    return { period: p, moons };
  });
}

// beats at which ring r plays within [0, t]: a moon at offset b plays when (beat + b) % p === 0
function plays(ring, beat) {
  return ring.moons.some((b) => (beat + b) % ring.period === 0);
}

function orrery({ W, H, seed }, step = 0) {
  const rings = setup(seed);
  const rollH = 3; // rows at the bottom for the piano roll (8 rings squeezed into lanes)
  const skyH = H - rollH - 1;
  const g = grid(W, H);
  const cx = W / 2, cy = (skyH - 1) / 2;
  const maxRx = Math.min(W / 2 - 1, skyH - 1); // rows are twice as tall: rx = 2 * ry
  const beat = Math.floor(step / SUB);
  const frac = (step % SUB) / SUB;

  rings.forEach((ring, r) => {
    const rx = (maxRx * (r + 1)) / rings.length;
    const ry = rx / 2;
    // the ring itself, as a dotted ellipse
    // sparse dots, about four columns apart, so neighbouring rings stay readable
    for (let a = 0; a < 6.283; a += 4 / Math.max(rx, 1)) g.put(cx + rx * Math.sin(a), cy - ry * Math.cos(a), r % 2 ? '.' : ',');
    // its moons: the angle is the fraction of a turn past the meridian
    for (const b of ring.moons) {
      const turn = (((beat + b) % ring.period) + frac) / ring.period;
      const a = turn * 2 * Math.PI;
      const atMeridian = (beat + b) % ring.period === 0 && frac < 0.4;
      g.put(cx + rx * Math.sin(a), cy - ry * Math.cos(a), atMeridian ? '*' : 'o');
    }
  });
  // the meridian and the sun
  for (let y = 0; y < cy - 1; y++) if ('.,'.includes(g.get(Math.round(cx), y))) g.put(cx, y, '|'); else if (g.get(Math.round(cx), y) === ' ') g.put(cx, y, ':');
  g.put(cx - 1, cy, '(');
  g.put(cx, cy, '@');
  g.put(cx + 1, cy, ')');

  // piano roll: the last W beats, newest at the right; a column per beat, rings stacked in lanes
  for (let x = 0; x < W; x++) g.put(x, skyH, '-');
  const marks = ' .:*'; // how many rings play in that lane-band at that beat
  for (let x = 0; x < W; x++) {
    const bt = beat - (W - 1 - x);
    if (bt < 0) continue;
    for (let lane = 0; lane < rollH; lane++) {
      // lanes from the top: fast rings (high notes) to slow rings
      const band = rings.filter((_, r) => Math.floor((r * rollH) / rings.length) === lane);
      const n = band.filter((ring) => plays(ring, bt)).length;
      g.put(x, skyH + 1 + lane, marks[Math.min(marks.length - 1, n)]);
    }
  }
  const lines = g.lines();
  const lcm = rings.filter((r) => r.moons.length).map((r) => r.period).reduce((a, b) => (a * b) / gcd(a, b), 1);
  lines.legend = `beat ${beat}; the pattern repeats every ${lcm} beats. After agent-4's Orrery Sequencer.`;
  return lines;
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

// The notes of the first `beats` beats: ring r plays the r-th note of a pentatonic scale,
// the fastest ring highest (as in the original, each ring has its own note).
function notes(seed, beats, beatSec = 0.3) {
  const rings = setup(seed);
  const scale = [0, 2, 4, 7, 9, 12, 14, 16];
  const out = [];
  for (let bt = 0; bt < beats; bt++)
    rings.forEach((ring, r) => {
      if (plays(ring, bt)) out.push({ at: bt * beatSec, freq: 220 * 2 ** (scale[7 - r] / 12), w: 0.7 });
    });
  return out;
}

module.exports = { orrery, notes, SUB };
