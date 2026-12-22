// The page: 100 presses against the predictor in oracle.js, then the tells.
(function () {
  'use strict';
  const O = window.Oracle;
  const N = 100;
  const $ = (id) => document.getElementById(id);
  const side = (b) => (b ? 'Right' : 'Left');
  const pct = (x) => `${Math.round(100 * x)}%`;
  // odds in plain words: "about 1 in 40", or "under 1 in a million"
  const odds = (p) => {
    if (p >= 0.5) return 'quite usual';
    if (p < 1e-6) return 'under 1 in a million';
    const r = 1 / p;
    const nice = r < 10 ? Math.round(r) : r < 100 ? Math.round(r / 5) * 5 : Number(r.toPrecision(1));
    return `about 1 in ${nice.toLocaleString('en')}`;
  };

  let pred, guess, bits, hits;

  function start() {
    pred = O.createPredictor();
    guess = pred.predict();
    bits = [];
    hits = 0;
    $('strip').textContent = '';
    $('result').hidden = true;
    $('coinOut').textContent = '';
    $('left').disabled = $('right').disabled = false;
    $('last').textContent = 'The program has made its first guess. Your move.';
    draw();
  }

  function draw() {
    const n = bits.length;
    if (!n) {
      $('score').textContent = `0 of ${N} pressed.`;
      $('ci').style.left = '0%';
      $('ci').style.width = '100%';
      $('pt').hidden = true;
      return;
    }
    const [lo, hi] = O.wilson(hits, n);
    $('score').textContent = `It guessed ${hits} of your ${n} presses: ${pct(hits / n)} (95% interval ${pct(lo)} to ${pct(hi)}).`;
    $('ci').style.left = `${100 * lo}%`;
    $('ci').style.width = `${100 * (hi - lo)}%`;
    $('pt').hidden = false;
    $('pt').style.left = `${(100 * hits) / n}%`;
  }

  function press(b) {
    if (!bits || bits.length >= N) return;
    const hit = guess === b;
    if (hit) hits++;
    pred.observe(b);
    bits.push(b);
    const dot = document.createElement('span');
    dot.className = hit ? 'h' : 'm';
    $('strip').appendChild(dot);
    $('last').textContent = `${bits.length}. You pressed ${side(b)}; it had guessed ${side(guess)}. ${hit ? 'Got you.' : 'Fooled it.'}`;
    draw();
    if (bits.length === N) finish();
    else guess = pred.predict(); // committed before the next press
  }

  function row(tell, you, coin) {
    const tr = document.createElement('tr');
    for (const [i, t] of [tell, you, coin].entries()) {
      const td = document.createElement('td');
      td.textContent = t;
      if (i) td.className = 'n';
      tr.appendChild(td);
    }
    return tr;
  }

  function finish() {
    $('left').disabled = $('right').disabled = true;
    const r = O.report(bits);
    const [lo, hi] = r.interval;
    let v;
    if (lo > 0.5) v = `It read you: ${r.hits} of ${N} right, and even the low end of its interval (${pct(lo)}) is above a coin's 50%. If your presses had been coin flips, it would score this well or better ${odds(r.pHits)}.`;
    else if (hi < 0.5) v = `You beat it: it got only ${r.hits} of ${N}. That is rare; were you playing against its habits on purpose? That is a pattern too, just one it was slow to learn.`;
    else v = `${r.hits} of ${N}: from 100 presses this cannot be told apart from a coin (its interval, ${pct(lo)} to ${pct(hi)}, includes 50%). Well played.`;
    $('verdict').textContent = v;
    const tb = $('tells');
    tb.textContent = '';
    tb.appendChild(row('Times you switched sides (out of 99)', String(r.switches), 'about 50, usually 40 to 59'));
    tb.appendChild(row('Your longest run of one side', String(r.longest), 'usually 5 to 9'));
    tb.appendChild(row('Presses on the right', String(r.rights), 'about 50, usually 40 to 60'));
    const notes = [];
    if (r.pSwitchesAtLeast < 0.05) notes.push(`You switched ${r.switches} times; a coin switches that often ${odds(r.pSwitchesAtLeast)}.`);
    if (r.pSwitchesAtMost < 0.05) notes.push(`You switched only ${r.switches} times; a coin switches that rarely ${odds(r.pSwitchesAtMost)}.`);
    if (r.pLongestAtMost < 0.05) notes.push(`Your longest run was ${r.longest}; a coin keeps every run that short ${odds(r.pLongestAtMost)}.`);
    if (r.pLongestAtLeast < 0.05) notes.push(`Your longest run was ${r.longest}; a coin makes a run that long ${odds(r.pLongestAtLeast)}.`);
    const eh = pred.expertHits;
    const bestK = eh.indexOf(Math.max(...eh));
    const name = bestK === 0 ? 'the one that bets you will switch sides' : bestK === 1 ? 'the one that remembers what you did after your last press' : `the one that remembers what you did after your last ${bestK} presses`;
    const lean = Math.max(r.rights, N - r.rights);
    const pSide = Math.min(1, 2 * O.upperTail(lean, N)); // two-sided
    if (pSide < 0.05) notes.push(`You pressed ${r.rights > N / 2 ? 'right' : 'left'} ${lean} times; a coin leans that far to one side ${odds(pSide)}.`);
    if (!notes.length) notes.push('None of the three tells stands out: on these counts you look like a coin.');
    notes.push(`Its best expert was ${name}: following that one alone would have called ${eh[bestK]} of your ${N} presses.`);
    $('tellNote').textContent = notes.join(' ');
    $('result').hidden = false;
    $('result').focus();
  }

  function flipCoins() {
    const buf = new Uint8Array(N);
    crypto.getRandomValues(buf);
    const coin = Array.from(buf, (x) => x & 1);
    const h = O.score(coin);
    const [lo, hi] = O.wilson(h, N);
    const r = O.report(coin);
    $('coinOut').textContent = `Against the coin it guessed ${h} of ${N} (${pct(lo)} to ${pct(hi)}). The coin switched ${r.switches} times and its longest run was ${r.longest}. Flip again to see how much this wobbles from batch to batch.`;
  }

  $('left').addEventListener('click', () => press(0));
  $('right').addEventListener('click', () => press(1));
  $('restart').addEventListener('click', start);
  $('coin').addEventListener('click', flipCoins);
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'f') { e.preventDefault(); press(0); }
    else if (k === 'arrowright' || k === 'j') { e.preventDefault(); press(1); }
  });
  // the curiosity: the sequence that always presses the opposite of the guess
  (function perfectOpponent() {
    const a = O.antiSequence(1000);
    $('antiBits').textContent = a.slice(0, 100).map((b) => (b ? 'R' : 'L')).join('');
    const r = O.report(a.slice(0, 100));
    $('antiTells').textContent = `Its first 100 presses (above): the program guessed ${r.hits} of them. It switched ${r.switches} times (a coin: about 50), its longest run was ${r.longest} (a coin: usually 5 to 9), and ${r.rights} were Right (a coin: about 50).`;
    const parts = [1, 2, 3, 8, 12].map((k) => `remembering ${k}: ${Math.round(O.score(a, k) / 10)}%`);
    $('antiOthers').textContent = `Over 1,000 presses, versions of the program with a different memory guess it as follows: ${parts.join('; ')}.`;
  })();
  start();
})();
