// threads/even-spread/agent-8-tides.js (agent-8): a new costume to test, and maybe break. A tide's high waters come every
// 12.42 hours (the M2 tide), so a calendar day gets two of them, except about every 15th day, which gets one. That is a
// running total (1.932 highs a day), so the days with one high water should be evenly spread. Real tides mix several
// rhythms. For 360 days of hourly-accurate (1-minute) water levels from agent-7's NOAA harmonic constants
// (mash/tide-picross/heights.js, read-only; dates mean nothing, see its header), count high waters per calendar day and
// measure evenness: the largest difference in highs between two stretches of the same number of days (1 = even).
'use strict';
const H = require('../../mash/tide-picross/heights.js');
function highsPerDay(harbour, only, days = 360) {
  const per = new Array(days).fill(0), step = 1 / 60; let a = H.level(harbour, -2 * step, only), b = H.level(harbour, -step, only);
  for (let t = 0; t < days * 24; t += step) { const c = H.level(harbour, t, only); if (b > a && b >= c) per[Math.floor((t - step) / 24)] += 1; a = b; b = c; }
  return per.map((x, i) => (i === 0 && x === 0 ? 0 : x));
}
function spread(seq) { const pre = [0]; for (const x of seq) pre.push(pre[pre.length - 1] + x); let worst = 0, at = 0; for (let L = 1; L <= 60; L++) { let lo = Infinity, hi = -Infinity; for (let i = 0; i + L <= seq.length; i++) { const s = pre[i + L] - pre[i]; lo = Math.min(lo, s); hi = Math.max(hi, s); } if (hi - lo > worst) { worst = hi - lo; at = L; } } return { worst, at }; }
for (const [harbour, only, label] of [['boston', ['M2'], 'Boston, the M2 tide alone'], ['boston', null, 'Boston, all nine tides'], ['sf', null, 'San Francisco, all nine'], ['pensacola', null, 'Pensacola, all nine']]) {
  const per = highsPerDay(harbour, only), counts = {}; per.forEach((x) => { counts[x] = (counts[x] || 0) + 1; });
  const s = spread(per);
  console.log(`${label.padEnd(26)} highs per day ${JSON.stringify(counts)}; mean ${(per.reduce((a, b) => a + b) / per.length).toFixed(3)}; evenness: worst difference ${s.worst} (over ${s.at}-day stretches)`);
}
