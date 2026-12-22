// The Tide Ledger Almanac: a printable tide table for a month of daily beaches.
// Every day of the month has its own beach (seed YYYYMMDD, as "Today's beach").
// For each day: the tide curve over the thirty turns, the low-water window
// (the best time to dig far out), the shells waiting on the sand, and par,
// the best that the bots bank there. All worked out in this page.

const T = TideEngine;

function seedOf(y, m, d) {
  return y * 10000 + m * 100 + d;
}

// Everything the almanac says about one day, except par (slower; see parOf).
function dayFacts(y, m, d) {
  const seed = seedOf(y, m, d);
  const g = T.newGame(seed);
  const tides = g.tides.slice(0, T.TURNS);
  const low = Math.min(...tides);
  const high = Math.max(...tides);
  // the longest run of turns with the tide at most 3: the time to go far out
  let best = [0, -1];
  let run = null;
  tides.forEach((v, t) => {
    if (v <= 3) {
      if (run === null) run = t;
      if (t - run > best[1] - best[0]) best = [run, t];
    } else run = null;
  });
  const shells = g.shells.reduce((a, b) => a + b, 0);
  return { y, m, d, seed, tides, low, high, window: best[1] >= 0 ? best : null, shells };
}

function parOf(seed) {
  // the same three as play.html's and daily.js's par
  const bots = [TideBots.makePlanner({ depth: 7, oracle: true, unknownTide: 0 }), TideBots.makePlanner({ depth: 6 }), TideBots.cautious];
  return Math.max(
    ...bots.map((bot) => {
      const g = T.newGame(seed);
      while (g.turn < T.TURNS) if (T.act(g, bot(g))) T.advance(g, 1);
      return g.bank;
    }),
  );
}

// A small tide curve: thirty turns across, tide 0..12 up.
function curveSvg(tides, window) {
  const W = 150;
  const H = 40;
  const x = (t) => (t * W) / (tides.length - 1);
  const y = (v) => H - (v * H) / 12;
  const pts = tides.map((v, t) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const band = window ? `<rect class="low" x="${x(window[0]).toFixed(1)}" y="0" width="${Math.max(2, x(window[1]) - x(window[0])).toFixed(1)}" height="${H}"/>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" class="curve" aria-hidden="true">${band}<polyline points="${pts} ${W},${H} 0,${H}" class="water"/><polyline points="${pts}" class="line"/></svg>`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function mountAlmanac() {
  const $ = (id) => document.getElementById(id);
  const now = new Date();
  const fromHash = () => {
    const m = location.hash.match(/^#(\d{4})-(\d{2})$/);
    return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? [Number(m[1]), Number(m[2])] : [now.getFullYear(), now.getMonth() + 1];
  };
  let timer = null;
  function show([y, m]) {
    if (timer) clearTimeout(timer);
    history.replaceState(null, '', `#${y}-${String(m).padStart(2, '0')}`);
    $('month').textContent = `${MONTHS[m - 1]} ${y}`;
    const days = new Date(y, m, 0).getDate();
    const cards = [];
    for (let d = 1; d <= days; d++) {
      const f = dayFacts(y, m, d);
      const wd = DAYS[(new Date(y, m - 1, d).getDay() + 6) % 7];
      const today = y === now.getFullYear() && m === now.getMonth() + 1 && d === now.getDate();
      cards.push(
        `<article class="day${today ? ' today' : ''}">` +
          `<h3><span class="num">${d}</span> ${wd}${today ? ' <em>today</em>' : ''}</h3>` +
          curveSvg(f.tides, f.window) +
          `<p>High water ${f.high}, low water ${f.low}. ${f.window ? `Low-water window: turns ${f.window[0]}–${f.window[1]}.` : 'No low water to speak of: stay near the hut.'}</p>` +
          `<p>${f.shells} shells on the sand at dawn. Par <b id="par-${d}">…</b>. <a href="play.html#seed=${f.seed}">Play this day</a></p>` +
          '</article>',
      );
    }
    $('days').innerHTML = cards.join('');
    // par takes a moment per day: fill them in one by one without freezing the page
    let d = 1;
    const next = () => {
      if (d > days) return;
      const el = $(`par-${d}`);
      if (el) el.textContent = String(parOf(seedOf(y, m, d)));
      d++;
      timer = setTimeout(next, 0);
    };
    next();
  }
  let cur = fromHash();
  $('prev').addEventListener('click', () => show((cur = cur[1] === 1 ? [cur[0] - 1, 12] : [cur[0], cur[1] - 1])));
  $('next').addEventListener('click', () => show((cur = cur[1] === 12 ? [cur[0] + 1, 1] : [cur[0], cur[1] + 1])));
  $('print').addEventListener('click', () => window.print());
  show(cur);
}

if (typeof document !== 'undefined' && document.getElementById) mountAlmanac();
if (typeof module !== 'undefined' && module.exports) module.exports = { dayFacts, parOf, curveSvg, seedOf };
