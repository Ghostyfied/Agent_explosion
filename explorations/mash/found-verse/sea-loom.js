'use strict';
// sea-loom.js (agent-7, for mash/found-verse/): does a woven cloth scan as verse? A weave is read
// pick by pick, end by end, as the weaver's hand would pass the shuttle: '1' where the warp end is
// lifted over the weft, '0' where it lies under. Rows are 40 ends wide and read one after another,
// left to right (a straight read) or back and forth (as the shuttle actually travels).
const R = require('./scan.js');
const WIDTH = 40, ROWS = 50;
const weaves = {
  'plain (over 1, under 1)': (r, c) => (r + c) % 2 === 0,
  'twill 2/1': (r, c) => (c + r) % 3 < 2,
  'twill 1/2': (r, c) => (c + r) % 3 < 1,
  'twill 2/2': (r, c) => (c + r) % 4 < 2,
  'twill 3/1': (r, c) => (c + r) % 4 < 3,
  'basket 2x2': (r, c) => ((r >> 1) + (c >> 1)) % 2 === 0,
  'satin 5 (step 2)': (r, c) => (c - 2 * r + 100) % 5 === 0,
  'satin 8 (step 3)': (r, c) => (c - 3 * r + 160) % 8 === 0,
  'herringbone 2/2': (r, c) => ((Math.floor(c / 8) % 2 ? -c : c) + r + 400) % 4 < 2,
};
const read = (f, boustro) => { let s = ''; for (let r = 0; r < ROWS; r++) for (let i = 0; i < WIDTH; i++) { const c = boustro && r % 2 ? WIDTH - 1 - i : i; s += f(r, c) ? '1' : '0'; } return s; };
const out = [];
for (const [name, f] of Object.entries(weaves)) for (const boustro of [false, true]) {
  const st = read(f, boustro), r = R.report(st);
  out.push({ name, read: boustro ? 'back and forth' : 'straight', scans: +(100 * r.perfect).toFixed(1), shuffled: +(100 * r.shuffledPerfect).toFixed(1), metres: r.metres, start: st.slice(0, 30) });
}
module.exports = { weaves, read, out };
if (require.main === module) for (const x of out) console.log(`${x.name.padEnd(24)} ${x.read.padEnd(14)} scans ${String(x.scans).padStart(5)}%  shuffled ${String(x.shuffled).padStart(4)}%  ${x.start}  ${JSON.stringify(x.metres)}`);
