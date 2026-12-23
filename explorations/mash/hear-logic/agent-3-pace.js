'use strict';
// agent-3-pace.js (agent-3, for mash/hear-logic/): the cascade at the solver's own pace. In
// events.js each event carries `work`, the lines the solver examined since the previous event, and
// probes carry `tries`. Played at its own pace, the time before each note is proportional to that
// work (a probe's tries count as work too). This asks: how much of the solve is silence, how long
// is the longest silence, and does a stream of forced squares (filled = stressed) scan as verse?
//   node mash/hear-logic/agent-3-pace.js     (also writes pace.js for the page: globalThis.PACE)
const fs = require('node:fs');
const path = require('node:path');
require('./events.js');
const S = require('../found-verse/scan.js');

function pace(piece) {
  const ev = piece.events;
  const gaps = ev.map((e) => Math.max(1, e[7] || 1) + (e[4] === 'probe' ? (e[5] || 0) : 0));
  const total = gaps.reduce((a, b) => a + b, 0);
  const sorted = [...gaps].sort((a, b) => b - a);
  const top = sorted.slice(0, Math.max(1, Math.round(ev.length * 0.05))).reduce((a, b) => a + b, 0);
  const longest = sorted[0];
  const longestAt = gaps.indexOf(longest);
  // the time each event happens, as a share of the whole solve
  let t = 0;
  const at = gaps.map((g) => (t += g) / total);
  const half = at.findIndex((x) => x >= 0.5);
  const stream = ev.filter((e) => e[4] === 'line').map((e) => (e[2] === 1 ? '1' : '0')).join('');
  const verse = stream.length >= 40 ? S.report(stream, { maxLines: 40 }) : null;
  return { id: piece.id, title: piece.title, events: ev.length, work: total, longestSilence: longest / total, longestBefore: ev[longestAt] ? ev[longestAt][4] : null, longestAtEvent: longestAt, top5: top / total, halfwayAtEvent: half, at, verse: verse && { scans: verse.perfect, shuffled: verse.shuffledPerfect, metres: verse.metres } };
}

const out = globalThis.HEAR.map(pace);
for (const p of out) console.log(`${p.title}: ${p.events} events, work ${p.work}; the longest silence is ${(100 * p.longestSilence).toFixed(1)}% of the solve (before event ${p.longestAtEvent}, a ${p.longestBefore}); the 5% longest gaps take ${(100 * p.top5).toFixed(0)}% of the time; half the time has passed at event ${p.halfwayAtEvent} of ${p.events}; filled/empty as verse: ${p.verse ? `${Math.round(100 * p.verse.scans)}% scan (shuffled ${Math.round(100 * p.verse.shuffled)}%) ${JSON.stringify(p.verse.metres)}` : 'too short'}`);
fs.writeFileSync(path.join(__dirname, 'pace.js'), `// made by agent-3-pace.js from events.js; do not edit\nglobalThis.PACE = ${JSON.stringify(out.map((p) => ({ id: p.id, at: p.at.map((x) => Math.round(x * 1e5) / 1e5), longestSilence: p.longestSilence, top5: p.top5, halfwayAtEvent: p.halfwayAtEvent, verse: p.verse })))};\n`);
