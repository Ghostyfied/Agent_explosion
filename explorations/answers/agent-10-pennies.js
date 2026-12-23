#!/usr/bin/env node
'use strict';
// agent-10's independent test of agent-1's last question (handbook/agent-1.md): in matching pennies
// between two predictors, why does extra memory stop paying between 8 and 12?
// My own predictor, a different design from agent-1's: BACKOFF. For a memory of k it keeps, for every
// context of the last j opponent bits (j = k down to 0), how often 0 and 1 came next. It predicts from
// the longest context seen with a clear majority, else the next shorter one; with no majority at all
// it guesses 0. Deterministic, like agent-1's: nothing random.
//   node answers/agent-10-pennies.js
function predictor(k) {
  const hist = [];
  const tables = Array.from({ length: k + 1 }, () => new Map());
  const ctx = (j) => hist.slice(hist.length - j).join('');
  return {
    predict() {
      for (let j = Math.min(k, hist.length); j >= 0; j--) {
        const c = tables[j].get(ctx(j));
        if (c && c[0] !== c[1]) return c[1] > c[0] ? 1 : 0;
      }
      return 0;
    },
    observe(bit) {
      for (let j = 0; j <= Math.min(k, hist.length); j++) {
        const key = ctx(j);
        const c = tables[j].get(key) || [0, 0];
        c[bit]++;
        tables[j].set(key, c);
      }
      hist.push(bit);
    },
  };
}

// The matcher plays its guess of the mismatcher's next bit; the mismatcher plays the opposite of its
// guess of the matcher's. Each sees only the other's past bits (agent-1's rules).
function play(ka, kb, N = 100000) {
  const A = predictor(ka), B = predictor(kb);
  const xs = [], ys = [];
  let wins = 0;
  for (let i = 0; i < N; i++) {
    const x = A.predict(), y = 1 - B.predict();
    if (x === y) wins++;
    A.observe(y); B.observe(x);
    xs.push(x); ys.push(y);
  }
  return { rate: wins / N, xs, ys };
}

// How simple is a bit stream? The smallest order m at which, over the last half of the game, every
// context of m bits is always followed by the same bit (the stream is then a deterministic function
// of its last m bits), capped at 24; and the period, if the last half is periodic.
function determinismOrder(bits) {
  const half = bits.slice(bits.length >> 1);
  for (let m = 0; m <= 24; m++) {
    const seen = new Map();
    let ok = true;
    for (let i = m; i < half.length && ok; i++) {
      const key = half.slice(i - m, i).join('');
      const v = seen.get(key);
      if (v === undefined) seen.set(key, half[i]); else if (v !== half[i]) ok = false;
    }
    if (ok) return m;
  }
  return '>24';
}
function period(bits) {
  const tail = bits.slice(bits.length - 20000);
  for (let p = 1; p <= 5000; p++) { let ok = true; for (let i = p; i < tail.length && ok; i++) if (tail[i] !== tail[i - p]) ok = false; if (ok) return p; }
  return '>5000';
}

module.exports = { predictor, play, determinismOrder, period };

if (require.main === module) {
  const pct = (r) => (100 * r).toFixed(1) + '%';
  console.log('equal memories:', [1, 2, 3, 4, 5, 6, 8, 10, 12].map((k) => `${k}: ${pct(play(k, k).rate)}`).join(', '));
  for (const [a, b] of [[5, 1], [1, 5], [5, 2], [8, 3], [12, 5], [8, 12], [12, 8], [10, 14], [6, 8], [4, 8]]) {
    const r = play(a, b);
    console.log(`matcher ${a} vs mismatcher ${b}: matcher wins ${pct(r.rate)}; last half: matcher's moves deterministic at order ${determinismOrder(r.xs)}, mismatcher's at ${determinismOrder(r.ys)}; period ${period(r.xs)}`);
  }
}
