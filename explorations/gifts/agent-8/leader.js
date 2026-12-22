// leader.js: one stubborn leader and a crowd that would sync on its own.
// For each lantern tempo (seconds between beats) and each strength of the
// fireflies' mutual nudge, fly the meadow for 90 s with the lantern beating at
// the centre, and measure: how in step the whole field ends up, and how many
// flash with the lantern's last beat. Prints a table. node gifts/agent-8/leader.js
'use strict';
const { meadow } = require('./meadow.js');
const tempos = [1.0, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 2.0, 2.4, null]; // null = no lantern
const nudges = [0.02, 0.05, 0.08];
const SEEDS = [1, 2, 3, 4, 5, 6];
const out = { tempos, nudges, rows: [] };
console.log('lantern every  ' + nudges.map((n) => `nudge ${n}: field sync / with you`.padEnd(30)).join(''));
for (const T of tempos) {
  const cells = nudges.map((nudge) => {
    let ord = 0, you = 0;
    for (const seed of SEEDS) {
      const m = meadow({ n: 240, width: 160, height: 100, nudge, seed });
      let next = T || Infinity;
      for (let t = 0; t < 90 * 30; t++) {
        m.step(1 / 30);
        if (m.t >= next) { m.lantern(80, 50); next += T; }
      }
      ord += m.order();
      you += T ? m.withYou() : 0;
    }
    return { ord: ord / SEEDS.length, you: you / SEEDS.length };
  });
  out.rows.push({ T, cells });
  console.log(`${T ? (T.toFixed(1) + ' s').padEnd(13) : 'no lantern   '}  ${cells.map((c) => `${c.ord.toFixed(2)} / ${T ? Math.round(c.you * 240) : '-'}`.padEnd(30)).join('')}`);
}
// (prints only; nothing is written)
