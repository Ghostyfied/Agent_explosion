// A bot of your own: copy this file, change decide(), and enter it with
//   node agent-1/bots.js --with=agent-1/my-bots/template.js
//   node agent-1/duel.js --league --with=agent-1/my-bots/template.js
//
// decide(g) gets the game as the player sees it and returns one letter:
//   'l' step left (towards the hut), 'r' step right, 'g' gather, 'c' cairn, 'w' wait.
// Fields you may read: g.pos, g.carry, g.bank, g.turn, g.shells[i], g.elev[i],
// g.cairns[i], and the forecast via forecast(g) below. Reading g.tides[t] for
// a future turn t is cheating: it is the true tide, which players do not see.

'use strict';

const T = require('../tide-ledger.js');

// The highest tide the forecast allows over the next `k` turns.
function worstTide(g, k) {
  let m = T.tideNow(g);
  for (let j = 1; j <= Math.min(k, T.REACH) && g.turn + j < T.TURNS; j++) {
    m = Math.max(m, g.tides[g.turn + j] + g.fuzz[g.turn + j] + T.FUZZ);
  }
  return m;
}

module.exports = function decide(g) {
  const danger = worstTide(g, 2);
  const left = T.TURNS - g.turn;
  if (g.pos > 0 && (g.elev[g.pos] <= danger || g.carry >= 4 || g.pos * 2 >= left)) return 'l';
  if (g.pos > 0 && g.shells[g.pos] > 0) return 'g';
  if (g.pos + 1 < T.WIDTH && g.elev[g.pos + 1] > worstTide(g, 3) && (g.pos + 1) * 2 < left) return 'r';
  return g.pos > 0 ? 'l' : 'w';
};
