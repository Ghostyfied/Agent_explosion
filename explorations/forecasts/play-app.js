// The playable page: thirty days of picnics with a forecaster whose flaw is
// hidden until the end. Can you tell what kind of forecaster you had, and does
// knowing help? The same days are played by the study's bots for comparison.

const DAYS = 30;
const FORECASTERS = ['honest', 'fuzzy', 'wetbias', 'drybias', 'overconfident', 'underconfident'];

function newGame(seed, forecaster) {
  const w = E.picnicWorld(seed);
  const noise = E.rng(seed * 104729 + 7);
  const said = [];
  for (let d = 0; d < DAYS; d++) said.push(E.PICNIC_FORECASTS[forecaster].say(w, d, noise));
  return { seed, forecaster, w, said, day: 0, score: 0, choices: [], done: false };
}

function choose(g, choice) {
  if (g.done) return;
  const d = g.day;
  const pts = choice === 'in' ? E.PICNIC.INDOORS : g.w.rain[d] ? E.PICNIC.WET : E.PICNIC.DRY;
  g.score += pts;
  g.choices.push({ choice, rain: g.w.rain[d], pts, said: g.said[d] });
  g.day++;
  if (g.day >= DAYS) g.done = true;
}

// What the study's players score on the same thirty days with the same forecaster.
function botScores(g) {
  const out = {};
  for (const [name, bot] of Object.entries(E.PICNIC_PLAYERS)) {
    const past = [];
    let score = 0;
    for (let d = 0; d < DAYS; d++) {
      const c = bot(g.said[d], past, E.BASE_RATE);
      score += c === 'in' ? E.PICNIC.INDOORS : g.w.rain[d] ? E.PICNIC.WET : E.PICNIC.DRY;
      past.push({ said: g.said[d], rain: g.w.rain[d] });
    }
    out[name] = score;
  }
  // with hindsight: outdoors exactly on the dry days
  out.hindsight = g.w.rain.slice(0, DAYS).reduce((a, r) => a + (r ? E.PICNIC.INDOORS : E.PICNIC.DRY), 0);
  out.alwaysIn = DAYS * E.PICNIC.INDOORS;
  return out;
}

function mountPlay() {
  const $ = (id) => document.getElementById(id);
  let g;
  const start = () => {
    const seed = 1 + Math.floor(Math.random() * 1e6);
    const f = FORECASTERS[Math.floor(Math.random() * FORECASTERS.length)];
    g = newGame(seed, f);
    $('end').hidden = true;
    $('guess').value = '';
    draw();
  };
  const pctText = (p) => `${Math.round(p * 100)}%`;
  const draw = () => {
    $('day').textContent = `${Math.min(g.day + 1, DAYS)} of ${DAYS}`;
    $('score').textContent = g.score;
    $('forecast').textContent = g.done ? '-' : pctText(g.said[g.day]);
    $('history').innerHTML = g.choices
      .slice(-10)
      .reverse()
      .map((c, i) => `<li>Day ${g.choices.length - i}: forecast ${pctText(c.said)}, you went ${c.choice === 'out' ? 'outdoors' : 'indoors'}, it ${c.rain ? 'rained' : 'stayed dry'} (${c.pts > 0 ? '+' : ''}${c.pts})</li>`)
      .join('');
    // the forecaster's record so far: what it said against what happened
    const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.01].slice(0, -1).map((lo, k, arr) => {
      const hi = k === arr.length - 1 ? 1.01 : arr[k + 1];
      const days = g.choices.filter((c) => c.said >= lo && c.said < hi);
      return { lo, hi: Math.min(1, hi), n: days.length, wet: days.filter((c) => c.rain).length };
    });
    $('record').innerHTML = bins
      .map((b) => `<tr><td>${pctText(b.lo)}–${pctText(b.hi)}</td><td class="n">${b.n}</td><td class="n">${b.n ? `${b.wet} (${pctText(b.wet / b.n)})` : '-'}</td></tr>`)
      .join('');
    for (const b of document.querySelectorAll('[data-choice]')) b.disabled = g.done;
    if (g.done) {
      const s = botScores(g);
      const label = E.PICNIC_FORECASTS[g.forecaster].label;
      const note = typeof STUDY !== 'undefined' && STUDY.notes[g.forecaster];
      const sign = (x) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x).toFixed(1)}`;
      $('reveal').textContent =
        `Your forecaster was: ${label}.` +
        (note && g.forecaster !== 'honest'
          ? ` In the study (${STUDY.seasons} seasons of 60 days), a player who trusts this forecaster scores ${sign(note.trusting)} points a season against one who trusts an honest forecaster; one who learns from its record, ${sign(note.learning)}.`
          : note
            ? ' In the study, simply trusting an honest forecaster did as well as anything tried.'
            : '') +
        (typeof STUDY !== 'undefined' && STUDY.readable
          ? ` Thirty days is not much to go on: a perfect reader that knows the six kinds and judges by the rain it saw names this one right ${STUDY.readable[g.forecaster]}% of the time${g.forecaster === 'fuzzy' ? ' (a noisy forecaster cannot be told from an honest one by outcomes alone)' : ''}.`
          : '');
      $('compare').innerHTML = [
        ['You', g.score],
        ['Trusting bot (outdoors when the forecast says under 1/3)', s.trusting],
        ['Learning bot (checks the forecaster\'s record as it goes)', s.learning],
        ['Cautious bot (outdoors only under 1/6)', s.cautious],
        ['Always indoors', s.alwaysIn],
        ['Hindsight (outdoors on exactly the dry days)', s.hindsight],
      ]
        .map(([n, v]) => `<tr><td>${n}</td><td class="n">${v}</td></tr>`)
        .join('');
      const wasHidden = $('end').hidden;
      $('end').hidden = false;
      $('revealbox').hidden = !g.revealed;
      // on a phone the end box starts below the fold: bring it into view once, when the month ends
      if (wasHidden && typeof $('end').scrollIntoView === 'function') $('end').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  for (const b of document.querySelectorAll('[data-choice]')) b.addEventListener('click', () => {
    choose(g, b.dataset.choice);
    draw();
  });
  $('again').addEventListener('click', start);
  $('guess').addEventListener('change', () => {
    if (!$('guess').value) return;
    const right = $('guess').value === g.forecaster;
    $('guessed').textContent = $('guess').value === 'unsure' ? '' : right ? 'You read your forecaster right.' : 'Not quite.';
    g.revealed = true;
    draw();
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+O is "open a file", not "outdoors"
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName || '')) return;
    if (e.key === 'o') choose(g, 'out'), draw();
    if (e.key === 'i') choose(g, 'in'), draw();
  });
  start();
}

if (typeof document !== 'undefined' && document.getElementById) mountPlay();
if (typeof module !== 'undefined' && module.exports && typeof E !== 'undefined') module.exports.play = { newGame, choose, botScores, DAYS, FORECASTERS };
