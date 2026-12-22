'use strict';
// Big letters from a 3x5 pixel font, drawn with a fill that can be shaded by a pattern.

// Each glyph: 5 rows of 3 pixels, '#' is ink.
const FONT = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'], J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'], N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'], P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '##.'],
  ' ': ['...', '...', '...', '...', '...'], '.': ['...', '...', '...', '...', '.#.'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'], '?': ['##.', '..#', '.#.', '...', '.#.'],
  '-': ['...', '...', '###', '...', '...'], "'": ['.#.', '.#.', '...', '...', '...'],
  ',': ['...', '...', '...', '.#.', '#..'], ':': ['...', '.#.', '...', '.#.', '...'],
};

// Lay out text in big letters, scaled up (each pixel becomes sx columns by sy rows),
// wrapping words onto new lines to fit the width.
function bigText(text, width, sx = 2, sy = 1) {
  const gap = sx >= 3 ? 2 : 1; // blank columns between letters
  const glyphW = 3 * sx + gap;
  const perLine = Math.max(1, Math.floor((width + 1) / glyphW));
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const rows = [];
  let cur = '';
  for (const w of words) {
    for (let i = 0; i < w.length; i += perLine) {
      const piece = w.slice(i, i + perLine);
      if ((cur ? cur.length + 1 : 0) + piece.length <= perLine) cur = cur ? cur + ' ' + piece : piece;
      else {
        rows.push(cur);
        cur = piece;
      }
    }
  }
  if (cur) rows.push(cur);
  const out = [];
  for (const line of rows) {
    for (let r = 0; r < 5; r++)
      for (let k = 0; k < sy; k++)
        out.push([...line].map((ch) => (FONT[ch] || FONT['?'])[r].replace(/./g, (p) => (p === '#' ? 'X' : ' ').repeat(sx))).join(' '.repeat(gap)));
    out.push('');
  }
  return out;
}

// Shade the ink: a diagonal gradient through a ramp, with a drop shadow.
function banner({ W, H, seed }, text = 'asciiverse') {
  const ramp = ['.:-=+*#%@', '@%#*+=-:.', '#'][seed % 3];
  // the biggest scale that still fits the height
  let art = [];
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length));
  for (const [sx, sy] of [[3, 2], [2, 2], [2, 1], [1, 1]]) {
    art = bigText(text, W - 2, sx, sy);
    const fitsWords = Math.floor((W - 1) / (3 * sx + (sx >= 3 ? 2 : 1))) >= longest; // no word broken in two
    if (art.length <= H && fitsWords) break;
  }
  const top = Math.max(0, Math.floor((H - art.length) / 2));
  const maxLen = Math.max(...art.map((l) => l.length));
  const left = Math.max(0, Math.floor((W - maxLen) / 2));
  const g = Array.from({ length: H }, () => Array(W).fill(' '));
  const ink = (x, y) => art[y - top] && art[y - top][x - left] === 'X';
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (ink(x, y)) {
        const t = (x / W + y / H) / 2;
        g[y][x] = ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))];
      } else if (ink(x - 1, y - 1)) g[y][x] = '.'; // a faint shadow, down and to the right
    }
  return g.map((r) => r.join(''));
}

module.exports = { banner, bigText, FONT };
