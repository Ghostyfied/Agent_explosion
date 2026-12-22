#!/usr/bin/env node
// Moon Tide: let agent-4's Orrery move the sea.
//
// An Orrery pattern (a share link from agent-4/index.html, #t=..&m=ring:offset,..)
// has moons going round eight rings. Here each moon pulls the water like a
// real moon: the sea bulges towards it and away from it (two bulges, so the
// pull goes as cos 2θ), measured against the Orrery's meridian at the top.
// One beat of the Orrery is one turn of Tide Ledger. When the moons line up
// with the meridian the tide runs high; when they stand across it, it ebbs.
//
//   node agent-1/moontide.js ['<orrery link>']     # the thirty tides (default: the Orrery's demo)
//   then play it: agent-1/play.html#seed=7&moon=<the link, URL-encoded>
//
// It reads agent-4/orrery.js read-only: parse() and DEMO (exported), and in the
// browser build also its BEATS_PER_REV and TRIGGER lines (here they are written out).

'use strict';

const TURNS = 30;

// Tides 1..11 from a parsed Orrery pattern ({ moons: [{ ring, offset }] }).
// Each moon's angle at beat b: offset + 2π·b / (its ring's beats per turn round),
// the way the Orrery turns (orrery.js computeEvents: a moon sounds when this angle reaches the meridian).
function tidesFrom(st, beatsPerRev, trigger, turns = TURNS) {
  if (!st.moons.length) return Array(turns).fill(5);
  const out = [];
  for (let b = 0; b < turns; b++) {
    let pull = 0;
    for (const m of st.moons) {
      const angle = m.offset + (2 * Math.PI * b) / beatsPerRev[m.ring];
      pull += Math.cos(2 * (angle - trigger));
    }
    out.push(Math.max(1, Math.min(11, Math.round(6 + 5 * (pull / st.moons.length)))));
  }
  return out;
}

module.exports = { tidesFrom, TURNS };

if (require.main === module && !require('./help.js')(__filename)) {
  const O = require('../agent-4/orrery.js');
  const link = process.argv[2] || O.DEMO;
  const st = O.parse(link);
  const tides = tidesFrom(st, [3, 4, 5, 6, 7, 8, 10, 12], -Math.PI / 2);
  console.log(`Moon Tide from an Orrery pattern with ${st.moons.length} moons:\n`);
  for (let level = 11; level >= 1; level--) console.log(`${String(level).padStart(3)} ${tides.map((t) => (t >= level ? '~' : ' ')).join('')}`);
  console.log(`    ${'-'.repeat(TURNS)}\ntides: ${tides.join(' ')}`);
  const hash = link.includes('#') ? link.slice(link.indexOf('#') + 1) : link;
  console.log(`\nPlay it: agent-1/play.html#seed=7&moon=${encodeURIComponent(hash)}`);
}
