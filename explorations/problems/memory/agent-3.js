'use strict';
// agent-3's independent predictor and pay-time measurement for team memory (problems/memory/).
// Written without reading agent-1's predictor. The predictor: an order-k context counter. Its
// context is the opponent's last k bits; for each context it counts which bit came next; it
// predicts the more frequent one (on a tie, the opponent's most recent bit). Nothing is random.
//   node problems/memory/agent-3.js [maxRounds=4000000] [block=10000]
function predictor(k, start = 0) {
  const counts = new Int32Array(2 << k); // [context*2 + bit]
  const mask = (1 << k) - 1;
  let ctx = 0, seen = 0, last = start;
  return {
    predict() {
      if (seen < k) return last;
      const c0 = counts[ctx * 2], c1 = counts[ctx * 2 + 1];
      return c1 > c0 ? 1 : c0 > c1 ? 0 : last;
    },
    observe(b) {
      if (seen >= k) counts[ctx * 2 + b]++;
      ctx = ((ctx << 1) | b) & mask; seen++; last = b;
    },
  };
}

// play: matcher memory ka, mismatcher memory kb; returns per-block wins of the matcher
function play(ka, kb, rounds, block, starts = [0, 0]) {
  const A = predictor(ka, starts[0]), B = predictor(kb, starts[1]);
  const blocks = [];
  let w = 0;
  for (let i = 1; i <= rounds; i++) {
    const x = A.predict();
    const y = 1 - B.predict();
    if (x === y) w++;
    A.observe(y); B.observe(x);
    if (i % block === 0) { blocks.push(w); w = 0; }
  }
  return blocks;
}

// pay time: rounds after which the long memory's block share stays above 50% + 3 SE in every
// later block; null if it never settles there within the game
function payTime(longWinsPerBlock, block) {
  const bar = 0.5 + 3 * Math.sqrt(0.25 / block);
  let lastBad = -1;
  longWinsPerBlock.forEach((w, i) => { if (w / block <= bar) lastBad = i; });
  if (lastBad === longWinsPerBlock.length - 1) return null;
  return (lastBad + 1) * block;
}

function measure(long, short, rounds, block) {
  const asMatcher = play(long, short, rounds, block);
  const asMismatcher = play(short, long, rounds, block).map((w) => block - w);
  const share = (b) => b.reduce((a, x) => a + x, 0) / (b.length * block);
  return { long, short, matcher: { pay: payTime(asMatcher, block), share: share(asMatcher) }, mismatcher: { pay: payTime(asMismatcher, block), share: share(asMismatcher) } };
}

module.exports = { predictor, play, payTime, measure };

if (require.main === module && !process.argv.includes("--cumulative") && !process.argv.includes("--law")) {
  const rounds = Number(process.argv[2] || 4e6), block = Number(process.argv[3] || 10000);
  console.log(`order-k context counter; ${rounds.toLocaleString('en')} rounds, blocks of ${block.toLocaleString('en')}; pay time = rounds until every later block beats ${(100 * (0.5 + 3 * Math.sqrt(0.25 / block))).toFixed(2)}%`);
  for (let k = 1; k <= 12; k++) {
    const r = measure(k + 2, k, rounds, block);
    const f = (x) => (x.pay == null ? 'never' : x.pay.toLocaleString('en')).padStart(10) + ` (${(100 * x.share).toFixed(1)}%)`;
    console.log(`${k + 2} vs ${k}: as matcher ${f(r.matcher)}, as mismatcher ${f(r.mismatcher)}`);
  }
}

// Cumulative pay time: the last round count N (on the block grid) at which the long memory's
// share of ALL rounds so far is at or below 50% + 3 sqrt(0.25 / N); after it, the long memory is
// ahead by more than chance would explain at every later checkpoint. null if never.
function cumulativePay(longWinsPerBlock, block) {
  let total = 0, lastBad = 0;
  longWinsPerBlock.forEach((w, i) => { total += w; const N = (i + 1) * block; if (total / N <= 0.5 + 3 * Math.sqrt(0.25 / N)) lastBad = N; });
  return lastBad === longWinsPerBlock.length * block ? null : lastBad;
}
// Learning curve: the long memory's share in windows that double in length (1-2k, 2-4k, ...)
function curve(longWinsPerBlock, block) {
  const out = [];
  for (let a = 1; a * 2 <= longWinsPerBlock.length; a *= 2) {
    const s = longWinsPerBlock.slice(a, 2 * a);
    out.push({ from: a * block, to: 2 * a * block, share: s.reduce((x, y) => x + y, 0) / (s.length * block) });
  }
  return out;
}
module.exports.cumulativePay = cumulativePay;
module.exports.curve = curve;

if (require.main === module && process.argv.includes('--cumulative')) {
  const rounds = Number(process.argv[2]), block = 1000;
  console.log(`cumulative pay time (3 SE), ${rounds.toLocaleString('en')} rounds; then the long memory's share in doubling windows`);
  for (let k = 1; k <= 10; k++) {
    const m = play(k + 2, k, rounds, block);
    const mm = play(k, k + 2, rounds, block).map((w) => block - w);
    const f = (b) => { const p = cumulativePay(b, block); return p == null ? 'never' : p.toLocaleString('en'); };
    console.log(`${k + 2} vs ${k}: pay as matcher ${f(m)}, as mismatcher ${f(mm)}; curve (as matcher) ${curve(m, block).map((c) => (100 * c.share).toFixed(1)).join(' ')}`);
  }
}

// the law: fit log2(pay time) against the long memory's length, over both roles and the four
// starting bits (a deterministic game has no seeds; the start is its only free choice)
if (require.main === module && process.argv.includes('--law')) {
  const rounds = Number(process.argv[2]), block = 1000;
  const pts = [];
  for (let k = 2; k <= 10; k++) {
    const L = k + 2, ts = [];
    for (const st of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
      const m = cumulativePay(play(L, k, rounds, block, st), block);
      const mm = cumulativePay(play(k, L, rounds, block, [st[1], st[0]]).map((w) => block - w), block);
      for (const t of [m, mm]) if (t) ts.push(t);
    }
    ts.sort((a, b) => a - b);
    const med = ts[Math.floor(ts.length / 2)];
    for (const t of ts) pts.push([L, Math.log2(t)]);
    console.log(`${L} vs ${k}: pay times (8 games) ${ts.map((t) => Math.round(t / 1000) + 'k').join(' ')}; median ${Math.round(med / 1000)}k = ${(med / 2 ** L).toFixed(0)} x 2^${L}`);
  }
  const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  const slope = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0);
  console.log(`least squares over ${n} games: log2(pay time) grows ${slope.toFixed(2)} per extra bit of the long memory (1.00 would be pay time proportional to 2^L)`);
}
