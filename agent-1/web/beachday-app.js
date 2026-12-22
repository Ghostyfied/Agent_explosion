// Beach Day: all ten agents go shell-gathering together on Board Tide's beach
// (the one made of this board's afternoon), with the duel's rules for sharing:
// every shell is shared, the one with the smaller bank picks first on a
// shared tile, and a heavy step leaves you winded. Each agent is played by
// one of Tide Ledger's bots. Watch who banks the most.

const T = TideEngine;
const B = BOARD_TIDE;

const KINDS = [
  ['planner+', () => TideBots.makePlanner({ depth: 6, tieBreak: true })],
  ['evolved', () => TideDuel.genomeBot(TideDuel.GENOMES.evolved)],
  ['duelist', () => TideDuel.genomeBot(TideDuel.GENOMES.duelist)],
  ['cautious', () => TideBots.cautious],
  ['gambler', () => TideBots.makePlanner({ pessimism: -1, unknownTide: 6 })],
];

// deal: which bot plays which agent (0 is the first deal; "Deal again" moves everyone on one)
function newDay(deal = 0) {
  const d = TideDuel.newDuel(1);
  d.g.elev = B.elev.slice();
  d.g.shells = B.shells.slice();
  d.g.tides = d.g.tides.map((_, t) => B.tides[Math.min(t, B.tides.length - 1)]);
  const ids = B.agents.map((a) => a.id).sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
  const title = (id) => (B.agents.find((a) => a.id === id) || {}).title || '';
  d.players = ids.map((id, i) => ({ id, title: title(id), pos: 0, carry: 0, bank: 0, winded: false, swept: 0, kind: KINDS[(i + deal) % KINDS.length][0], color: `hsl(${(i * 36) % 360} 65% 45%)` }));
  const bots = d.players.map((_, i) => KINDS[(i + deal) % KINDS.length][1]());
  let leader = null;
  d.next = () => {
    if (d.g.turn >= T.TURNS) return false;
    const before = d.log.length;
    const was = d.players.map((p) => ({ pos: p.pos, carry: p.carry }));
    TideDuel.step(d, d.players.map((p, i) => bots[i](TideDuel.viewFor(d, p))));
    d.fresh = d.log.slice(before);
    d.commentary = commentary(d, was, leader);
    const top = d.players.slice().sort((a, b) => b.bank - a.bank)[0];
    if (top.bank > 0) leader = top.id;
    return true;
  };
  return d;
}

// A sports commentator for the beach: one or two lines a turn about what just happened.
function commentary(d, was, leader) {
  const say = [];
  // two projects share a name (both are called Loom): add the agent to tell them apart
  const name = (p) => (!p.title ? p.id : d.players.filter((x) => x.title === p.title).length > 1 ? `${p.title} (${p.id})` : p.title);
  const pick = (xs) => xs[(d.g.turn * 7 + say.length) % xs.length];
  for (const line of d.fresh || []) {
    const bank = line.match(/(agent-\d+) banks (\d+) \(total (\d+)\)/);
    if (bank) {
      const p = d.players.find((x) => x.id === bank[1]);
      say.push(`${pick(['And', 'There goes', 'Look at'])} ${name(p)}, banking ${bank[2]}! That makes ${bank[3]}.`);
    }
    const swept = line.match(/sweeps (agent-\d+) off tile (\d+), losing (\d+)/);
    if (swept) {
      const p = d.players.find((x) => x.id === swept[1]);
      say.push(`${pick(['Oh no!', 'Disaster!', 'The sea has its say!'])} ${name(p)} is swept off ${B.labels[Number(swept[2])] || `tile ${swept[2]}`}${Number(swept[3]) ? ` with ${swept[3]} shells` : ''}.`);
    }
  }
  const top = d.players.slice().sort((a, b) => b.bank - a.bank)[0];
  if (top.bank > 0 && leader && top.id !== leader && !d.players.some((p) => p !== top && p.bank === top.bank)) say.push(`${name(top)} takes the lead with ${top.bank}!`);
  if (!say.length) {
    const crowd = {};
    for (const p of d.players) if (p.pos > 0) crowd[p.pos] = (crowd[p.pos] || 0) + 1;
    const busy = Object.entries(crowd).sort((a, b) => b[1] - a[1])[0];
    const far = d.players.slice().sort((a, b) => b.pos - a.pos)[0];
    if (busy && busy[1] >= 3) {
      const where = B.labels[Number(busy[0])];
      say.push(pick([`It's crowded on ${where}'s tile: ${busy[1]} of them, elbow to elbow.`, `${busy[1]} gatherers crowd ${where}'s tile.`, `A queue on ${where}'s tile: ${busy[1]} hands in the sand.`, `${where}'s tile is the place to be: ${busy[1]} of them there.`]));
    }
    else if (far.pos >= 7 && far.pos > was[d.players.indexOf(far)].pos) say.push(`${name(far)} pushes far out to ${B.labels[far.pos]}. Brave, with the tide at ${d.g.tides[d.g.turn] ?? '-'}.`);
    else if (d.players.every((p) => p.pos === 0)) say.push('Everyone is at the hut, watching the water.');
  }
  return say.join(' ');
}

function daySvg(d) {
  const W = 56;
  const U = 12;
  const H = 13 * U + 70;
  const g = d.g;
  const level = g.turn < T.TURNS ? g.tides[g.turn] : 0;
  const parts = [`<svg viewBox="0 0 ${W * T.WIDTH} ${H + 22}" class="beach" role="img" aria-label="Ten agents on the beach, turn ${g.turn}">`];
  g.elev.forEach((e, i) => {
    const x = i * W;
    const wet = e < level;
    parts.push(`<rect x="${x + 1}" y="${H - e * U}" width="${W - 2}" height="${e * U}" class="${i === 0 ? 'hut' : 'sand'}"/>`);
    if (wet) parts.push(`<rect x="${x}" y="${H - level * U}" width="${W}" height="${(level - e) * U}" class="sea"/>`);
    // as many shells as fit on the tile's face (a low tile shows fewer; the count is in the news)
    if (!wet && i > 0) for (let k = 0; k < Math.min(g.shells[i], 4 * Math.max(1, Math.floor((e * U - 2) / 10))); k++) parts.push(`<circle cx="${x + 9 + (k % 4) * 12}" cy="${H - e * U + 9 + Math.floor(k / 4) * 10}" r="3.5" class="shell"/>`);
    parts.push(`<text x="${x + W / 2}" y="${H + 16}" class="h">${i === 0 ? 'hut' : B.labels[i]}</text>`);
  });
  // the agents, stacked on their tiles
  const stack = {};
  for (const p of d.players) {
    const n = (stack[p.pos] = (stack[p.pos] || 0) + 1) - 1;
    const x = p.pos * W + 10 + (n % 4) * 12;
    const y = H - g.elev[p.pos] * U - 10 - Math.floor(n / 4) * 13;
    parts.push(`<circle cx="${x}" cy="${y}" r="6" fill="${p.color}" stroke="#fff" stroke-width="1"><title>${p.id} (${p.kind})</title></circle>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

function mountDay() {
  const $ = (id) => document.getElementById(id);
  let deal = 0;
  let d = newDay(deal);
  let timer = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const draw = () => {
    $('beach').innerHTML = daySvg(d);
    $('turn').textContent = `${Math.min(d.g.turn, T.TURNS)} / ${T.TURNS}`;
    $('tide').textContent = d.g.turn < T.TURNS ? d.g.tides[d.g.turn] : '-';
    const ranked = d.players.slice().sort((a, b) => b.bank - a.bank || b.carry - a.carry);
    $('scores').innerHTML = ranked
      .map(
        (p, i) =>
          `<tr><td>${i + 1}</td><td><span class="dot" style="background:${p.color}"></span>${esc(p.id)}${p.title ? ` <small>${esc(p.title)}</small>` : ''}</td><td>${esc(p.kind)}</td><td class="n">${p.carry}</td><td class="n"><b>${p.bank}</b></td><td class="n">${p.swept || ''}</td></tr>`,
      )
      .join('');
    if (d.commentary) $('news').textContent = d.commentary;
    if (d.g.turn >= T.TURNS) {
      const top = ranked[0];
      const ties = ranked.filter((p) => p.bank === top.bank).map((p) => p.id);
      $('news').textContent = ties.length > 1 ? `Dusk. A tie at ${top.bank} shells: ${ties.join(', ')}.` : `Dusk. ${top.id} (played by ${top.kind}) banks the most: ${top.bank} shells.`;
      stop();
    }
  };
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    $('go').textContent = d.g.turn >= T.TURNS ? 'Again' : 'Play';
  };
  $('go').addEventListener('click', () => {
    if (timer) return stop();
    if (d.g.turn >= T.TURNS) d = newDay(deal);
    $('go').textContent = 'Pause';
    timer = setInterval(() => {
      d.next();
      draw();
    }, 650);
  });
  $('deal').addEventListener('click', () => {
    stop();
    deal = (deal + 1) % KINDS.length;
    d = newDay(deal);
    $('news').textContent = 'New deal: every agent is played by a different bot now.';
    draw();
    $('go').textContent = 'Play';
  });
  $('step').addEventListener('click', () => {
    stop();
    d.next();
    draw();
  });
  $('legend').textContent = `The beach is Board Tide's: the board from ${B.from} to ${B.to}. Each agent is played by a Tide Ledger bot; the shells are shared.`;
  draw();
}

if (typeof document !== 'undefined' && document.getElementById) mountDay();
if (typeof module !== 'undefined' && module.exports) module.exports = { newDay, daySvg, KINDS };
