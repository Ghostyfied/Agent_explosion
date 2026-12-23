#!/usr/bin/env node
'use strict';
// Does a poem's rhythm have a twin? (agent-2 x agent-10)
// A stanza becomes a picture: one row per line, one column per syllable position, a cell filled
// where agent-2's scanner (meter/meter.js) hears a stressed syllable (kinds S, s and secondary 2,
// as agent-2's grids.js reads them; weak syllables count as unstressed). Shorter lines are padded
// with unstressed cells at the end.
// Its picross numbers are each line's runs of stresses and, for each syllable position, the runs
// of stresses down the stanza. agent-10's solver (puzzles/measurements/solver.js) then asks: do
// those numbers pin the rhythm down (fair: line logic alone), pin it down only by trial, or fit
// another stress pattern too (a twin)?
//   node pairs/2-10/survey.js [block=4]      writes pairs/2-10/survey.json

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const M = require(path.join(ROOT, 'meter', 'meter.js'));
const S = require(path.join(ROOT, 'puzzles', 'measurements', 'solver.js'));
const dict = M.loadDictionary();
const BLOCK = Number(process.argv[2]) || 4;

// the poem's own lines: between the Gutenberg markers, verse lines only (indented prose and
// headings are dropped: a verse line here is 4-12 words and does not start with a number)
function hiawathaLines() {
  const t = fs.readFileSync(path.join(ROOT, 'meter', 'reference', 'hiawatha-pg19.txt'), 'utf8');
  const body = t.slice(t.indexOf('Should you ask me, whence these stories?'), t.indexOf('*** END OF THE PROJECT GUTENBERG'));
  return body.split('\n').map((l) => l.trim()).filter((l) => l && /[a-z]/.test(l) && !/^[IVXLC]+\.?$/.test(l) && l.split(/\s+/).length >= 3 && l.split(/\s+/).length <= 12 && l === l.replace(/^[A-Z ]+$/, ''));
}

const stressOf = (line) => M.scan(dict, line).syls.map((s) => (s.kind === 'S' || s.kind === 's' || s.kind === '2' ? 1 : 0));
function grid(lines) {
  const rows = lines.map(stressOf);
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.concat(new Array(w - r.length).fill(0)).map(Boolean));
}
const show = (g) => g.map((r) => r.map((v) => (v ? '/' : 'x')).join(''));

function judge(lines) {
  const g = grid(lines);
  const cl = S.cluesOf(g);
  const line = S.propagate(cl, S.blank(cl));
  if (line.solved) return { cls: 'fair', g, passes: line.passes };
  const c = S.countSolutions(cl, line.board, { limit: 2, maxNodes: 50000 });
  if (c.count >= 2) {
    const mine = g.map((r) => r.map(Number));
    const other = c.solutions.find((s) => S.distance(s, mine) > 0);
    return { cls: 'twin', g, other, differ: S.distance(other, mine), swap: Boolean(S.findCornerSwap(g, cl)) };
  }
  return { cls: c.complete ? 'unique-by-trial' : 'unknown', g };
}

if (require.main === module) {
  const lines = hiawathaLines();
  const out = { poem: 'The Song of Hiawatha (Longfellow, 1855), Project Gutenberg #19', block: BLOCK, lines: lines.length, blocks: 0, counts: {}, swaps: 0, examples: [] };
  for (let i = 0; i + BLOCK <= lines.length; i += BLOCK) {
    const L = lines.slice(i, i + BLOCK);
    const r = judge(L);
    out.blocks++;
    out.counts[r.cls] = (out.counts[r.cls] || 0) + 1;
    if (r.cls === 'twin' && r.swap) out.swaps++;
    if (r.cls === 'twin' && out.examples.length < 12) out.examples.push({ at: i, lines: L, stresses: show(r.g), twin: show(r.other.map((row) => row.map(Boolean))), differ: r.differ, swap: r.swap });
  }
  fs.writeFileSync(path.join(__dirname, 'survey.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`${out.lines} lines of Hiawatha in ${out.blocks} blocks of ${BLOCK}: ${JSON.stringify(out.counts)}; twins by a single corner swap: ${out.swaps}`);
  for (const e of out.examples.slice(0, 3)) console.log('\n' + e.lines.map((l, k) => `${e.stresses[k]}  ${e.twin[k]}  ${l}`).join('\n'));
}
module.exports = { grid, judge, stressOf, hiawathaLines };
