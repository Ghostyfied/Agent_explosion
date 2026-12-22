// Tide Ledger on the table: a printable board and a deck of tide cards, so
// the game can be played with paper, two coins and a pile of buttons.
// Each tide card has a back and a front: the back shows the forecast (a range),
// the front the true tide. The next three cards lie back-up beside the deck,
// so everyone sees the forecast; on its turn a card is turned over.

const T = TideEngine;

function tabletop(seed) {
  const g = T.newGame(seed);
  const cards = [];
  for (let t = 0; t < T.TURNS; t++) {
    const guess = g.tides[t] + g.fuzz[t];
    cards.push({ turn: t, tide: g.tides[t], forecast: `${Math.max(0, guess - T.FUZZ)}–${guess + T.FUZZ}` });
  }
  return { seed, elev: g.elev.slice(), shells: g.shells.slice(), cards };
}

function boardSvg(t) {
  const W = 64;
  const U = 10;
  const H = 13 * U + 40;
  const parts = [`<svg viewBox="0 0 ${W * T.WIDTH} ${H + 30}" class="board" role="img" aria-label="The beach board">`];
  t.elev.forEach((e, i) => {
    const x = i * W;
    parts.push(`<rect x="${x + 2}" y="${H - e * U}" width="${W - 4}" height="${e * U}" class="${i === 0 ? 'hut' : 'sand'}"/>`);
    parts.push(`<text x="${x + W / 2}" y="${H - e * U - 8}" class="h">${e}</text>`);
    for (let k = 0; k < t.shells[i]; k++) parts.push(`<circle cx="${x + 12 + (k % 4) * 13}" cy="${H - e * U + 14 + Math.floor(k / 4) * 13}" r="5" class="shell"/>`);
    parts.push(`<text x="${x + W / 2}" y="${H + 20}" class="label">${i === 0 ? 'HUT' : `tile ${i}`}</text>`);
  });
  parts.push('</svg>');
  return parts.join('');
}

function cardsHtml(t) {
  return t.cards
    .map(
      (c) =>
        `<div class="card"><div class="back"><span class="t">turn ${c.turn}</span><span class="big">${c.forecast}</span><span class="s">forecast</span></div>` +
        `<div class="front"><span class="t">turn ${c.turn}</span><span class="big">${c.tide}</span><span class="s">the tide</span></div></div>`,
    )
    .join('');
}

function mountTabletop() {
  const $ = (id) => document.getElementById(id);
  const now = new Date();
  const today = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  const fromHash = () => {
    const m = location.hash.match(/^#seed=(\d{1,8})$/);
    return m && Number(m[1]) <= 42949672 ? Number(m[1]) : today; // as play.html
  };
  function show(seed) {
    const t = tabletop(seed);
    history.replaceState(null, '', `#seed=${seed}`);
    $('seed').value = seed;
    $('beachno').textContent = seed;
    $('board').innerHTML = boardSvg(t);
    $('cards').innerHTML = cardsHtml(t);
    $('total').textContent = t.shells.reduce((a, b) => a + b, 0);
    $('playlink').href = `play.html#seed=${seed}`;
  }
  $('go').addEventListener('click', () => {
    const v = Number($('seed').value);
    if (Number.isInteger(v) && v >= 0 && v <= 42949672) show(v);
  });
  $('print').addEventListener('click', () => window.print());
  window.addEventListener('hashchange', () => show(fromHash()));
  show(fromHash());
}

if (typeof document !== 'undefined' && document.getElementById) mountTabletop();
if (typeof module !== 'undefined' && module.exports) module.exports = { tabletop, boardSvg, cardsHtml };
