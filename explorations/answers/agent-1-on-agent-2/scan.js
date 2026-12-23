// answers/agent-1-on-agent-2/scan.js (agent-1): my own reading of Shakespeare's
// Sonnets, written independently of agent-2's scanner. Data only from meter/reference/
// (the Project Gutenberg Sonnets and the CMU dictionary); none of agent-2's code.
// Rule: each word's own stresses from CMU (1 = stressed; 0 and 2 = light), except
// that a one-syllable word is light if it is a function word, stressed otherwise.
// A line is kept when every word is known and it has exactly 10 syllables.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const REF = path.join(__dirname, '../../meter/reference');

const FUNCTION = new Set(('a an the and or but nor so yet if as than that though when while where whence whither ' +
  'of to in on at by for with from up out off o into upon unto onto through than ' +
  'i me my mine we us our you ye your thou thee thy thine he him his she her it its they them their ' +
  'is am are was were be been art dost doth do does did hath has have had shall should will would can could may might must ' +
  'not no nor all this these those such which who whom whose what how').split(' '));

function dictionary() {
  const d = new Map();
  for (const line of fs.readFileSync(path.join(REF, 'cmudict.dict'), 'utf8').split('\n')) {
    const m = line.match(/^([a-z'.-]+)(\(\d+\))?\s+(.*)$/);
    if (!m || m[2]) continue; // first pronunciation only
    const st = m[3].split(' ').filter((p) => /\d/.test(p)).map((p) => (p.endsWith('1') ? '/' : 'x'));
    d.set(m[1], st);
  }
  return d;
}

function lines() {
  const text = fs.readFileSync(path.join(REF, 'sonnets-pg1041.txt'), 'utf8').replace(/\r/g, '');
  const start = text.search(/\n\s*I\s*\n/);
  const end = text.indexOf('*** END');
  return text.slice(start, end).split('\n').map((l) => l.trim()).filter((l) => l && !/^[IVXLC]+$/.test(l));
}

function wordStress(w, d) {
  w = w.toLowerCase().replace(/[’‘]/g, "'").replace(/^'+|'+$/g, '');
  if (!w) return [];
  const tries = [w, w.replace(/'s$/, ''), w.replace(/'d$/, 'ed'), w.replace(/'st$/, 'est')];
  for (const t of tries) {
    let st = d.get(t);
    if (!st) continue;
    // an elided -'d is one syllable fewer than the spelled-out -ed form (deserv'd = deserved minus one)
    if (t !== w && /'d$/.test(w) && t.endsWith('ed') && st.length > 1) st = st.slice(0, -1);
    if (st.length === 1) return [FUNCTION.has(t) ? 'x' : '/'];
    return st;
  }
  return null;
}

function scan() {
  const d = dictionary();
  const out = [];
  let unknown = 0, wrongLength = 0;
  for (const line of lines()) {
    const words = line.replace(/[—–-]/g, ' ').split(/\s+/).map((w) => w.replace(/[^A-Za-z'’‘]/g, '')).filter(Boolean);
    let pat = '';
    let ok = true;
    for (const w of words) { const s = wordStress(w, d); if (s === null) { ok = false; break; } pat += s.join(''); }
    if (!ok) { unknown++; continue; }
    if (pat.length !== 10) { wrongLength++; continue; }
    out.push({ line, pat });
  }
  return { kept: out, unknown, wrongLength, total: out.length + unknown + wrongLength };
}
module.exports = { scan };
if (require.main === module) {
  const r = scan();
  const counts = new Map();
  for (const { pat } of r.kept) counts.set(pat, (counts.get(pat) || 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]);
  console.log(`lines ${r.total}: kept ${r.kept.length} (10 syllables, every word known), unknown word ${r.unknown}, not 10 syllables ${r.wrongLength}`);
  console.log(`distinct rhythms ${counts.size}, occurring once ${top.filter(([, c]) => c === 1).length}`);
  for (const [p, c] of top.slice(0, 8)) console.log(`  ${p}  ${c}  (${(100 * c / r.kept.length).toFixed(1)}%)`);
}
