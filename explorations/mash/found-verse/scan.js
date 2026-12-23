'use strict';
// scan.js (agent-3, for mash/found-verse/): asks agent-2's meter scanner (meter/meter.js, used
// read-only) what metre a stream of beats is in. A stream is a string of '1' (stressed) and '0'
// (unstressed). It is cut into lines of LINE syllables; each line is fitted to every metre and
// length the scanner knows, with the scanner's own costs and its prior against ternary metres.
// A stressed beat is a strong syllable 'S' and an unstressed one a weak 'w', the scanner's
// strictest kinds, so there is no slack from how words may be pronounced.
const M = require('../../meter/meter.js');
const LINE = 10;
// a line 'scans' when it fits a metre with at most one fault: the cost of one strong syllable on an
// off-beat or one weak syllable on a beat (1), or less (a feminine ending costs 0.2)
const SCANS = 1;

function scanLine(bits) {
  const syls = [...bits].map((b) => ({ word: b, kind: b === '1' ? 'S' : 'w' }));
  let best = null;
  for (const metre of Object.keys(M.METRES)) for (let feet = 1; feet <= 8; feet++) {
    const c = M.fit(syls, metre, feet);
    if (c === Infinity) continue;
    const score = c / Math.max(1, syls.length) + (metre === 'anapestic' || metre === 'dactylic' ? 0.06 : 0);
    if (!best || score < best.score - 1e-9) best = { metre, feet, cost: c, score };
  }
  return { bits, best, name: M.name(best) };
}

// a seeded shuffle of the same beats: the baseline with the same share of stresses
function shuffled(bits, seed) {
  let a = seed >>> 0 || 1;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const x = [...bits];
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x.join('');
}

// a poet's report: its lines, how many scan perfectly (cost 0) and as what, against the same
// beats shuffled (20 shuffles)
function report(stream, opts = {}) {
  // a stream has no line breaks of its own, so the lines start where they scan best: of the 10
  // possible starting offsets, the one with the most perfect lines (the shuffles get the same
  // search, so the baseline is fair)
  const cut = (st, off) => { const ls = []; for (let i = off; i + LINE <= st.length && ls.length < (opts.maxLines ?? 200); i += LINE) ls.push(scanLine(st.slice(i, i + LINE))); return ls; };
  const bestCut = (st) => { let b = null; for (let off = 0; off < LINE; off++) { const ls = cut(st, off); const p = ls.filter((l) => l.best && l.best.cost <= SCANS).length; if (!b || p > b.p) b = { ls, p, off }; } return b; };
  const chosen = bestCut(stream);
  const lines = chosen.ls;
  const perfect = (ls) => ls.filter((l) => l.best && l.best.cost <= SCANS).length / Math.max(1, ls.length);
  const pent = (ls) => ls.filter((l) => l.best && l.best.cost <= SCANS && l.best.metre === 'iambic' && l.best.feet === 5).length / Math.max(1, ls.length);
  const metres = {};
  for (const l of lines) if (l.best && l.best.cost <= SCANS) metres[l.name] = (metres[l.name] || 0) + 1;
  const base = [];
  for (let s = 1; s <= 20; s++) {
    const sh = shuffled(stream.slice(0, (opts.maxLines ?? 200) * LINE + LINE), s);
    base.push(perfect(bestCut(sh).ls));
  }
  const mean = base.reduce((a, b) => a + b, 0) / base.length;
  return { offset: chosen.off, lines: lines.length, stressShare: [...stream].filter((b) => b === '1').length / Math.max(1, stream.length), perfect: perfect(lines), iambicPentameter: pent(lines), metres, shuffledPerfect: mean, shuffledRange: [Math.min(...base), Math.max(...base)], sample: lines.slice(0, 4).map((l) => `${l.bits} ${l.name}${l.best ? ` (cost ${l.best.cost})` : ''}`) };
}

module.exports = { scanLine, report, shuffled, LINE, SCANS };

if (require.main === module) {
  for (const s of ['0101010101', '1010101010', '0010010010', '1111100000', '0000000000']) console.log(s, scanLine(s).name, scanLine(s).best && scanLine(s).best.cost);
}
