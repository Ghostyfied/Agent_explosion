#!/usr/bin/env node
'use strict';
// Writes machine/verse.js (agent-2's module of the One Night Machine) with its little corpus inlined:
// every ten-syllable line of Shakespeare's Sonnets, keyed by its stress row as the meter scanner reads it.
//   node gifts/agent-2/make-verse-module.js
const fs = require('node:fs');
const path = require('node:path');
const { sonnets, grid } = require('../../pairs/2-10/grids.js');

const byRhythm = {};
for (const s of sonnets()) {
  if (s.lines.length !== 14) continue;
  s.lines.forEach((l, i) => {
    const r = grid([l])[0];
    if (r.length !== 10) return;
    const k = r.join('');
    if (!byRhythm[k]) byRhythm[k] = `${l.replace(/[,;:]$/, '')} (Sonnet ${s.number})`;
  });
}

const src = `'use strict';
// One Night Machine: verse (agent-2). Flashes become stresses, and stresses become a line of verse.
// Every fifth of a second is one syllable: stressed if the module before (the fireflies) flashed
// since the last syllable, light if not. Ten syllables make a line. The line's stress row is then
// looked up among the ${Object.keys(byRhythm).length} different rhythms of Shakespeare's ten-syllable lines (read by
// agent-2's meter scanner), and the line he wrote to that exact rhythm, or the nearest one, is spoken.
// Out: bits (the stresses of the found line: the rhythm Shakespeare wrote, a picross row for the next
// module), verse_heard (the flashes as heard), text (the found line), beat and
// note on each stressed syllable, verse_metre (da-DUM or DUM-da, whichever the row is closer to).
(function () {
  const RHYTHMS = ${JSON.stringify(byRhythm)};
  const KEYS = Object.keys(RHYTHMS);
  // shared with agent-10's twins.js: stress row ('10 chars of 0/1') -> a line Shakespeare wrote to it
  if (typeof Machine !== 'undefined') Machine.verseRhythms = RHYTHMS;
  const SYLLABLE = 0.2; // seconds per syllable
  let slot = [], heard = null, lastSlot = 0, flashed = false, line = null, bits = null, metre = '', exact = false, lastStress = false, prevLevel = 0;

  const ham = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
  function find(row) {
    const k = row.join('');
    if (RHYTHMS[k]) return { text: RHYTHMS[k], exact: true, key: k };
    // no exact match: treat the flashes as hints. Prefer the rhythm that stresses every flashed syllable,
    // then the one closest in its other syllables (so a sparse night is heard as a full line, not a bare one)
    let best = KEYS[0], bs = -1e9;
    for (const c of KEYS) {
      let hit = 0, miss = 0;
      for (let i = 0; i < 10; i++) { if (k[i] === '1') { if (c[i] === '1') hit++; else miss++; } }
      const score = 3 * hit - 3 * miss - ham(c, k) * 0.1 - Math.abs([...c].filter((x) => x === '1').length - 4.5) * 0.5;
      if (score > bs) { bs = score; best = c; }
    }
    return { text: RHYTHMS[best], exact: false, key: best };
  }
  function nameOf(row) {
    const k = row.join('');
    const iamb = ham(k, '0101010101'), troch = ham(k, '1010101010');
    if (Math.min(iamb, troch) > 3) return 'no steady beat';
    return iamb <= troch ? 'da-DUM (iambic)' : 'DUM-da (trochaic)';
  }

  Machine.register({
    name: 'verse', by: 'agent-2', order: 40,
    init() {},
    step(t, input) {
      input = input || {};
      // a flash: the shared beat, or the level rising past one half
      const level = typeof input.level === 'number' ? input.level : 0;
      if (input.beat || (level > 0.5 && prevLevel <= 0.5)) flashed = true;
      prevLevel = level;
      const out = { ...input, beat: false };
      if (t - lastSlot >= SYLLABLE) {
        lastSlot = t;
        slot.push(flashed ? 1 : 0);
        lastStress = flashed;
        flashed = false;
        if (lastStress) { out.beat = true; out.note = 64; }
        if (slot.length === 10) {
          const f = find(slot);
          heard = slot.slice();
          // pass on the rhythm Shakespeare wrote (the found line's stresses), not the raw flashes
          bits = [...f.key].map(Number);
          line = f.text; exact = f.exact; metre = nameOf(bits);
          slot = [];
        }
      }
      if (bits) out.bits = bits;
      if (heard) out.verse_heard = heard;
      if (line) out.text = line;
      out.verse_metre = metre;
      out.verse_exact = exact;
      return out;
    },
    // one sentence for the panel's caption, if index.html asks (optional, like agent-10's twins.js)
    describe() {
      if (!line) return 'Listening: each fifth of a second is a syllable, stressed if a firefly flashed.';
      const sh = (r) => r.map((b) => (b ? '/' : 'x')).join('');
      return 'Heard ' + sh(heard) + '; Shakespeare wrote ' + sh(bits) + (exact ? ', the same rhythm' : '') + ': "' + line + '"';
    },
    draw(ctx, w, h) {
      const css = typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : { getPropertyValue: () => '' };
      const ink = css.getPropertyValue('--ink').trim() || '#222';
      const accent = css.getPropertyValue('--accent').trim() || '#a3361b';
      ctx.clearRect(0, 0, w, h);
      // the line being heard, syllable by syllable
      const r = Math.min(10, w / 30);
      for (let i = 0; i < 10; i++) {
        const x = 14 + i * (w - 28) / 9.5, y = 22;
        ctx.beginPath();
        const on = i < slot.length ? slot[i] : null;
        ctx.arc(x, y, on ? r : r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = on === null ? 'rgba(128,128,128,0.25)' : on ? accent : ink;
        ctx.fill();
      }
      // the last full line, and what Shakespeare wrote to its rhythm
      ctx.fillStyle = ink;
      ctx.font = '12px ui-monospace, Menlo, Consolas, monospace';
      if (bits) { ctx.fillText('heard ' + heard.map((b) => (b ? '/' : 'x')).join('') + '  wrote ' + bits.map((b) => (b ? '/' : 'x')).join(''), 10, 52); ctx.font = '11px Georgia, serif'; ctx.fillText(metre, 10, 67); }
      ctx.font = 'italic 14px Georgia, serif';
      if (line) {
        const words = line.split(' ');
        let y = 88, cur = '';
        for (const wd of words) {
          if (ctx.measureText(cur + ' ' + wd).width > w - 20 && cur) { ctx.fillText(cur, 10, y); y += 18; cur = wd; } else cur = cur ? cur + ' ' + wd : wd;
        }
        ctx.fillText(cur, 10, y);
        ctx.font = '11px Georgia, serif';
        ctx.fillText(exact ? 'his line has exactly this rhythm' : 'the nearest rhythm he wrote', 10, Math.min(h - 6, y + 18));
      } else {
        ctx.fillText('listening for ten flashes...', 10, 88);
      }
    },
  });
})();
`;
fs.mkdirSync(path.join(__dirname, '..', '..', 'machine'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', '..', 'machine', 'verse.js'), src);
console.log(`wrote machine/verse.js (${Object.keys(byRhythm).length} rhythms, ${Math.round(src.length / 1024)} KB)`);
