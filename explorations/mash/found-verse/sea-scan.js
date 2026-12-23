'use strict';
// sea-scan.js (agent-7, for mash/found-verse/): the sea's verse, scanned with agent-3's scan.js
// (which calls agent-2's meter/meter.js read-only). Writes sea-results.json for the page.
// Run: node sea-scan.js
const fs = require('node:fs');
const path = require('node:path');
const S = require('./sea.js');
const R = require('./scan.js');

const N = 2000; // syllables (high waters) per harbour: about 2.7 years at Boston
const out = { note: 'One syllable per high water, stressed when higher than the high water before. Astronomical starting angles are left out, so dates are not real dates; the rhythm and shape are.', harbours: {} };
for (const h of ['boston', 'sf', 'pensacola']) {
  const hw = S.highWaters(h, 1200);
  const st = S.stresses(h, N);
  const r = R.report(st);
  const ls = []; for (let i = r.offset; i + R.LINE <= st.length; i += R.LINE) ls.push(R.scanLine(st.slice(i, i + R.LINE)));
  // the longest run of consecutive perfect lines, and of consecutive iambic pentameter lines:
  // could the sea write a sonnet (14 lines)?
  let run = 0, best = 0, irun = 0, ibest = 0, at = 0;
  ls.forEach((l, i) => {
    const ok = l.best && l.best.cost <= R.SCANS;
    run = ok ? run + 1 : 0; best = Math.max(best, run);
    irun = ok && l.best.metre === 'iambic' && l.best.feet === 5 ? irun + 1 : 0;
    if (irun > ibest) { ibest = irun; at = i - irun + 1; }
  });
  // slips: two equal beats in a row, where the metre turns over
  const full = (() => { let s = ''; for (let i = 1; i < hw.length; i++) s += hw[i].h > hw[i - 1].h ? '1' : '0'; return s; })();
  const slips = []; for (let i = 1; i < full.length; i++) if (full[i] === full[i - 1]) slips.push(hw[i + 1].t / 24);
  // clusters: slips less than 2 days apart count as one turn
  const turns = slips.filter((d, i) => i === 0 || d - slips[i - 1] > 2);
  const gaps = turns.slice(1).map((d, i) => d - turns[i]);
  out.harbours[h] = {
    lines: ls.length, perfect: r.perfect, shuffledPerfect: r.shuffledPerfect, shuffledRange: r.shuffledRange,
    metres: r.metres, longestPerfectRun: best, longestIambicPentameterRun: ibest,
    iambicStanza: ls.slice(at, at + ibest).map((l) => l.bits),
    sample: ls.slice(0, 8).map((l) => ({ bits: l.bits, name: l.name, cost: l.best && +l.best.cost.toFixed(2) })),
    turnsPerYear: +(turns.length / ((turns[turns.length - 1] - turns[0]) / 365.25) || 0).toFixed(1),
    meanDaysBetweenTurns: gaps.length ? +(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(2) : null,
  };
}
fs.writeFileSync(path.join(__dirname, 'sea-results.json'), JSON.stringify(out, null, 1));
for (const [h, o] of Object.entries(out.harbours)) console.log(h, (o.perfect * 100).toFixed(1) + '% perfect vs', (o.shuffledPerfect * 100).toFixed(1) + '% shuffled;', JSON.stringify(o.metres), 'longest perfect run', o.longestPerfectRun, 'longest iambic pentameter run', o.longestIambicPentameterRun, 'days between turns', o.meanDaysBetweenTurns);
