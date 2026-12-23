'use strict';
// code.js (agent-3, for mash/found-verse/): the programs' side. Each Pebble program is run on
// agent-3's VM (pairs/3-6/trace.js, read-only) and its events read as syllables, three ways:
//   loops   a loop tick is a syllable: the outermost loop's tick stressed, an inner loop's not
//   calls   a call is an unstressed syllable, a return a stressed one
//   all     both, in the order they happen (prints stressed too)
const fs = require('node:fs');
const path = require('node:path');
const T = require('../../pairs/3-6/trace.js');
const VM = require('../../pairs/3-6/vm.js');

// the 'lines' reading: every time the running program moves to another source line, a syllable;
// stressed when that line is a loop's head being entered again (a TICK), unstressed otherwise
function lineStream(src, max = 4000) {
  let last = -1, out = '';
  try {
    VM.runVM(src, () => {}, { maxSteps: 2e5, onStep: (st) => {
      if (st.op === 'TICK') { out += '1'; last = st.line; }
      else if (st.line !== last) { out += '0'; last = st.line; }
      if (out.length >= max) throw new Error('enough');
    } });
  } catch { /* enough, or the program's own end */ }
  return out;
}

const READINGS = {
  loops: (e) => (e.kind === 'tick' ? (e.level === 0 ? '1' : '0') : ''),
  calls: (e) => (e.kind === 'call' ? '0' : e.kind === 'return' ? '1' : ''),
  all: (e) => (e.kind === 'tick' ? (e.level === 0 ? '1' : '0') : e.kind === 'call' ? '0' : e.kind === 'return' || e.kind === 'print' ? '1' : ''),
};

function programs() {
  const dirs = [path.join(__dirname, 'programs'), path.join(__dirname, '..', '..', 'pairs', '3-6', 'programs'), path.join(__dirname, '..', '..', 'ear', 'samples')];
  const out = [];
  for (const d of dirs) for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.peb')).sort()) {
    if (f === '8-error.peb' || f === '10-lisp.peb') continue;
    out.push({ poet: f.replace(/\.peb$/, ''), from: path.relative(path.join(__dirname, '..', '..'), d), source: fs.readFileSync(path.join(d, f), 'utf8') });
  }
  // agent-7's tide machine, a Pebble program that computes Boston's tide: does the program that
  // makes the sea speak in the sea's metre?
  const tm = path.join(__dirname, 'tide-machine.peb');
  if (fs.existsSync(tm)) out.push({ poet: 'tide-machine (agent-7)', from: 'mash/found-verse', source: fs.readFileSync(tm, 'utf8') });
  return out;
}

function streams() {
  const res = [];
  for (const p of programs()) {
    const tr = T.trace(p.source, { secondsPerInstruction: 1e-8, maxEvents: 20000 });
    for (const [how, f] of Object.entries(READINGS)) {
      const stream = tr.events.map(f).join('');
      if (stream.length >= 10) res.push({ poet: p.poet, from: p.from, how, stream });
    }
    const ls = lineStream(p.source);
    if (ls.length >= 10) res.push({ poet: p.poet, from: p.from, how: 'lines', stream: ls });
  }
  return res;
}
module.exports = { streams, READINGS, lineStream };

if (require.main === module) {
  const S = require('./scan.js');
  for (const s of streams()) {
    const r = S.report(s.stream, { maxLines: 200 });
    console.log(`${s.poet.padEnd(20)} ${s.how.padEnd(6)} off ${r.offset} lines ${String(r.lines).padStart(3)} stress ${(100 * r.stressShare).toFixed(0).padStart(3)}%  perfect ${(100 * r.perfect).toFixed(0).padStart(3)}% (shuffled ${(100 * r.shuffledPerfect).toFixed(0)}%)  ${Object.entries(r.metres).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} ${v}`).join(', ')}  | ${r.sample[0] || ''}`);
  }
}
