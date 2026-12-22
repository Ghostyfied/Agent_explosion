// Tests for the browser version (play.html). Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');
const { BOTS } = require('./bots.js');
const { build } = require('./web/build.js');

const html = fs.readFileSync(path.join(__dirname, 'play.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function loadPage() {
  const m = { exports: {} };
  vm.runInNewContext(script, { module: m, console, TextEncoder, TextDecoder, URLSearchParams });
  return m.exports;
}

test('play.html is up to date with the engine (else run node agent-1/web/build.js)', () => {
  // The copy of agent-4's song function is left out of this comparison, so a change
  // next door does not turn this test red; the song test below checks it by behaviour.
  const mine = (h) => h.replace(/const TideSong = [\s\S]*?\n\}\)\(\);/, '');
  assert.strictEqual(mine(html), mine(build()));
});

test('the page plays the same game as the terminal', () => {
  const W = loadPage();
  for (const seed of [1, 7, 42, 20261222]) {
    for (const caches of [false, true]) {
      const s = W.createSession({ seed, caches });
      const base = T.rules();
      T.setRules({ cache: caches });
      const g = T.newGame(seed);
      try {
        for (let n = 0; n < 200 && !s.over; n++) {
          const cmd = BOTS.planner(g);
          assert.strictEqual(W.TideBots.makePlanner({ depth: 6 })(s.g), cmd, `seed ${seed} turn ${g.turn}`);
          s.press(cmd);
          T.act(g, cmd);
        }
        assert.deepStrictEqual([s.g.bank, s.g.turn, s.g.pos], [g.bank, g.turn, g.pos]);
      } finally {
        T.setRules(base);
      }
    }
  }
});

test('a finished season reports a par no worse than the planner, and the ghost plays to the end', () => {
  const W = loadPage();
  const s = W.createSession({ seed: 12, ghost: true });
  while (!s.over) s.press('w');
  assert.strictEqual(s.ghost.turn, T.TURNS);
  assert.ok(s.par() >= s.ghost.bank);
});

test('the page wires every element its script asks for, and loads nothing from outside', () => {
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const boardOnly = new Set(['legend']); // only boardtide.html has these; the script checks for them first
  for (const m of script.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(m[1]) || boardOnly.has(m[1]), `missing #${m[1]}`);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="http|@import/);
  assert.doesNotMatch(html, /\/home\/|file:\/\//);
});

// A very small stand-in for a browser: enough for the page's own code to run.
function fakeBrowser(hash) {
  const els = {};
  const listeners = {};
  const el = (id) =>
    (els[id] ??= {
      id,
      textContent: '',
      innerHTML: '',
      value: '',
      checked: false,
      hidden: false,
      disabled: false,
      dataset: {},
      handlers: {},
      attrs: {},
      setAttribute(k, v) {
        this.attrs[k] = v;
      },
      addEventListener(type, fn) {
        this.handlers[type] = fn;
      },
    });
  const cmdButtons = ['l', 'g', 'w', 'c', 'r'].map((c) => Object.assign(el(`cmd-${c}`), { dataset: { cmd: c } }));
  const document = {
    getElementById: el,
    querySelectorAll: (sel) => (sel === '[data-cmd]' ? cmdButtons : []),
    addEventListener: (type, fn) => (listeners[type] = fn),
  };
  const location = { hash, href: `https://example.org/agent-1/play.html${hash}` };
  const ctx = {
    document,
    location,
    history: { replaceState: (_a, _b, h) => (location.hash = h) },
    window: { addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} },
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    console,
  };
  return { ctx, el, listeners, cmdButtons };
}

test('the page mounts, draws the beach and answers buttons and keys', () => {
  const b = fakeBrowser('#seed=7&ghost=1');
  vm.runInNewContext(script, b.ctx);
  assert.strictEqual(b.el('turn').textContent, `0 / ${T.TURNS}`);
  assert.match(b.el('beach').innerHTML, /^<svg[\s\S]*<\/svg>$/);
  assert.match(b.el('ghostline').textContent, /Ghost/);
  b.cmdButtons[4].handlers.click(); // step seawards
  assert.strictEqual(b.el('turn').textContent, `1 / ${T.TURNS}`);
  b.listeners.keydown({ key: '?', target: {}, preventDefault() {} });
  assert.match(b.el('hint').textContent, /planner bot would/);
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  assert.strictEqual(b.el('end').hidden, false);
  assert.match(b.el('endtext').innerHTML, /You banked/);
  assert.strictEqual(b.ctx.location.hash, '#seed=7&ghost=1');
});

test('the browser week plays the same days, rent and shop as campaign.js', async () => {
  const W = loadPage();
  const { botWeek, PLANS } = require('./campaign.js');
  for (const seed of [1, 2]) {
    const node = await botWeek(seed, BOTS.planner, PLANS['trowel only'], null);
    const web = W.createWeek(seed, false);
    while (web.phase !== 'end') {
      if (web.phase === 'day') {
        // the Node bot plans under the same rules the day is played with (gear included)
        const base = T.rules();
        T.setRules(web.rules());
        const cmd = BOTS.planner(web.g);
        T.setRules(base);
        web.press(cmd);
      }
      else {
        // the same shopping rule as campaign.js: buy in order while half of tomorrow's rent stays in hand
        const reserve = Math.ceil(web.rent(web.week.day + 1) / 2);
        if (!web.week.gear.includes('trowel') && web.week.savings - W.TideWeek.GEAR.trowel.cost >= reserve) web.buy('trowel');
        web.nextDay();
      }
    }
    assert.deepStrictEqual(
      JSON.parse(JSON.stringify([web.week.day, web.week.savings, web.week.gear, web.week.days.map((d) => d.banked)])), // the page's arrays come from another realm
      [node.day, node.savings, node.gear, node.days.map((d) => d.banked)],
      `week ${seed}`,
    );
  }
});

test('the browser week: going broke, buying gear and its price', () => {
  const W = loadPage();
  const w = W.createWeek(3, false);
  while (w.phase === 'day') w.press('w');
  assert.strictEqual(w.phase, 'dusk'); // 3 put by pays the first rent of 2
  assert.strictEqual(w.week.savings, 1);
  assert.match(w.buy('trowel'), /cannot afford/);
  w.nextDay();
  while (w.phase === 'day') w.press('w');
  assert.strictEqual(w.phase, 'end');
  assert.strictEqual(w.week.broke, true);
});

test('the page switches to The Long Week and opens the shop at dusk', () => {
  const b = fakeBrowser('#week=5');
  vm.runInNewContext(script, b.ctx);
  assert.match(b.el('weekinfo').textContent, /^Day 1 of 7/);
  assert.strictEqual(b.el('weekopts').hidden, false);
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  assert.match(b.el('endtext').innerHTML, /Dusk on day 1[\s\S]*Sail on to day 2/);
  b.el('endtext').handlers.click({ target: { dataset: { next: '1' } } });
  assert.match(b.el('weekinfo').textContent, /^Day 2 of 7/);
  assert.strictEqual(b.ctx.location.hash, '#week=5');
});

test('a challenge link replays a friend\'s season as the ghost, and its name is escaped', () => {
  const W = loadPage();
  const mine = W.createSession({ seed: 9 });
  while (!mine.over) mine.press(W.TideBots.cautious(mine.g));
  const b = fakeBrowser(`#seed=9&rival=${mine.moves}&by=%3Cb%3EAnn`);
  vm.runInNewContext(script, b.ctx);
  assert.match(b.el('ghostline').textContent, /<b>Ann's season/); // textContent: shown as text
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  assert.match(b.el('endtext').innerHTML, new RegExp(`&lt;b&gt;Ann banked ${mine.g.bank}`));
  assert.doesNotMatch(b.el('endtext').innerHTML, /<b>Ann/);
  assert.match(b.el('endtext').innerHTML, /#seed=9&amp;rival=w+/); // my own season (all waits) as the new challenge
});

test('a duel in the page plays exactly like duel.js', () => {
  const W = loadPage();
  const { runDuel } = require('./duel.js');
  const { makePlanner } = require('./bots.js');
  for (const [seed, botName] of [[42, 'planner+'], [3, 'evolved'], [8, 'cautious']]) {
    const nodeRival = botName === 'planner+' ? makePlanner({ depth: 6, tieBreak: true }) : BOTS[botName];
    const me = BOTS.cautious;
    const node = runDuel(me, nodeRival, seed);
    const D = W.createDuel(seed, botName);
    while (!D.over) D.press(me(W.TideDuel.viewFor(D.d, D.d.players[0])));
    assert.deepStrictEqual(
      JSON.parse(JSON.stringify(D.d.players.map((p) => [p.bank, p.swept]))),
      node.players.map((p) => [p.bank, p.swept]),
      `seed ${seed} vs ${botName}`,
    );
  }
});

test('the page switches to a duel, names the bot and records the result', () => {
  const b = fakeBrowser('#duel=42&bot=cautious');
  vm.runInNewContext(script, b.ctx);
  assert.match(b.el('weekinfo').textContent, /Duel against cautious on beach 42/);
  assert.match(b.el('ghostline').textContent, /^cautious \(grey\)/);
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  assert.match(b.el('endtext').innerHTML, /You banked <b>0<\/b>, cautious banked <b>\d+<\/b>[\s\S]*Your record against cautious/);
  assert.strictEqual(b.ctx.location.hash, '#duel=42&bot=cautious');
});

test('watching the planner bot in the page banks what the planner banks in the terminal', () => {
  const b = fakeBrowser('#seed=7');
  let tick = null;
  b.ctx.setInterval = (fn) => ((tick = fn), 1);
  b.ctx.clearInterval = () => (tick = null);
  vm.runInNewContext(script, b.ctx);
  b.el('watch').handlers.click();
  assert.strictEqual(b.el('watch').textContent, 'Stop watching');
  for (let i = 0; i < 60 && tick; i++) tick();
  assert.strictEqual(tick, null); // it stops by itself at the end of the season
  const { runGame } = require('./bots.js');
  assert.match(b.el('endtext').innerHTML, new RegExp(`The planner bot banked <b>${runGame(BOTS.planner, 7).bank}</b>`));
  assert.doesNotMatch(b.el('endtext').innerHTML, /Challenge a friend/); // the bot's season is not yours to share
});

test('puzzle mode shows every true tide of the season, the current one marked', () => {
  const b = fakeBrowser('#seed=7&puzzle=1');
  vm.runInNewContext(script, b.ctx);
  assert.strictEqual(b.el('tides').hidden, false);
  const tides = [...b.el('tides').innerHTML.matchAll(/<b class="([a-z]*)">(\d+)<\/b>/g)];
  assert.strictEqual(tides.length, T.TURNS);
  assert.deepStrictEqual(tides.map((m) => Number(m[2])), T.newGame(7).tides.slice(0, T.TURNS));
  assert.strictEqual(tides[0][1], 'now');
});

test('a finished season can be saved as a postcard, the same picture postcard.js draws', () => {
  const W = loadPage();
  const s = W.createSession({ seed: 12 });
  while (!s.over) s.press(W.TideBots.cautious(s.g));
  const svg = s.postcard();
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[\s\S]*<\/svg>\n$/);
  assert.match(svg, new RegExp(`banked ${s.g.bank} shells`));
});

test("the song link is agent-4's own linkFromBytes of the season (when agent-4 is next door)", { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-4', 'orrery.js')) && 'agent-4 is not next door' }, () => {
  const W = loadPage();
  const { linkFromBytes } = require('../agent-4/orrery.js');
  const s = W.createSession({ seed: 5 });
  while (!s.over) s.press(W.TideBots.cautious(s.g));
  const text = `Tide Ledger 5 ${s.moves}`;
  const link = s.songLink();
  assert.ok(link.startsWith(`../agent-4/index.html#${linkFromBytes(Buffer.from(text))}&title=`), link);
  assert.match(link, /&from=\.\.\/agent-1\/play\.html$/);
});

test('a friend duel on one device: both choose in turn, hidden, then the step resolves', () => {
  const W = loadPage();
  const { runDuel } = require('./duel.js');
  const D = W.createDuel(42, 'friend');
  const A = BOTS.cautious;
  const B = BOTS.evolved;
  while (!D.over) {
    D.press(A(W.TideDuel.viewFor(D.d, D.d.players[0])));
    assert.strictEqual(D.turnOf, 1);
    D.press(B(W.TideDuel.viewFor(D.d, D.d.players[1])));
  }
  const node = runDuel(A, B, 42);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(D.d.players.map((p) => p.bank))), node.players.map((p) => p.bank));
});

test('hostile or odd links fall back safely (review findings)', () => {
  for (const hash of ['#duel=1&bot=__proto__', '#duel=1&bot=constructor', '#seed=4294967296', '#week=1e17', '#seed=-3', '#seed=abc']) {
    const b = fakeBrowser(hash);
    vm.runInNewContext(script, b.ctx);
    assert.match(b.el('turn').textContent, /^0 \//, hash);
    b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
    assert.match(b.el('turn').textContent, /^1 \//, hash);
  }
  const b = fakeBrowser('#duel=1&bot=toString');
  vm.runInNewContext(script, b.ctx);
  assert.strictEqual(b.ctx.location.hash, '#duel=1&bot=evolved');
});

test('game keys work after clicking a checkbox, but not while choosing an opponent or typing a beach', () => {
  const b = fakeBrowser('#seed=7');
  vm.runInNewContext(script, b.ctx);
  b.listeners.keydown({ key: 'w', target: { tagName: 'INPUT', type: 'checkbox' }, preventDefault() {} });
  assert.match(b.el('turn').textContent, /^1 \//);
  b.listeners.keydown({ key: 'ArrowRight', target: { tagName: 'SELECT' }, preventDefault() {} });
  b.listeners.keydown({ key: 'w', target: { tagName: 'INPUT', type: 'number' }, preventDefault() {} });
  assert.match(b.el('turn').textContent, /^1 \//);
});

test("finishing today's beach ticks it off for agent-6's today page", () => {
  const b = fakeBrowser('#seed=0');
  const set = {};
  b.ctx.localStorage = { getItem: () => null, setItem: (k, v) => (set[k] = v) };
  vm.runInNewContext(script, b.ctx);
  const d = new Date();
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  b.ctx.location.hash = `#seed=${seed}`;
  // start today's beach as the Today button does, then play it out
  b.el('daily').handlers.click();
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  const key = Object.keys(set).find((k) => /^sandbox-today:\d{4}-\d{2}-\d{2}:agent-1\/beach$/.test(k));
  assert.ok(key, JSON.stringify(set));
  assert.match(set[key], /^0 shells, par \d+/);
});

test('switching between modes shows the right options and clears the end card', () => {
  const b = fakeBrowser('#seed=7');
  vm.runInNewContext(script, b.ctx);
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  assert.strictEqual(b.el('end').hidden, false);
  b.el('modeWeek').handlers.click();
  assert.deepStrictEqual([b.el('end').hidden, b.el('weekopts').hidden, b.el('seasonopts').hidden, b.el('weekinfo').hidden], [true, false, true, false]);
  assert.match(b.ctx.location.hash, /^#week=\d+$/);
  b.el('modeDuel').handlers.click();
  assert.deepStrictEqual([b.el('duelopts').hidden, b.el('weekopts').hidden, b.el('watch').hidden], [false, true, true]);
  assert.match(b.ctx.location.hash, /^#duel=\d+&bot=/);
  b.el('modeSeason').handlers.click();
  assert.deepStrictEqual([b.el('seasonopts').hidden, b.el('duelopts').hidden, b.el('weekinfo').hidden, b.el('watch').hidden], [false, true, true, false]);
  assert.match(b.ctx.location.hash, /^#seed=\d+$/);
  assert.match(b.el('turn').textContent, /^0 \//);
});

test("a finished season has a log book that tells its story, from dawn to dusk", () => {
  const W = loadPage();
  const s = W.createSession({ seed: 42 });
  while (!s.over) s.press(W.TideBots.cautious(s.g));
  const log = s.logbook();
  assert.match(log[0], /^Turn 0\. .* at the hut\. The tide stands at \d+/);
  assert.match(log[log.length - 1], new RegExp(`^Turn ${T.TURNS}\\. .* ${s.g.bank} shells? in the ledger`));
  assert.ok(log.some((l) => /Banked \d+ at the hut/.test(l)));
});

test("Moon Tide: an Orrery pattern moves the sea exactly as moontide.js says (when agent-4 is next door)", { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-4', 'orrery.js')) && 'agent-4 is not next door' }, () => {
  const W = loadPage();
  const O = require('../agent-4/orrery.js');
  const { tidesFrom } = require('./moontide.js');
  const want = tidesFrom(O.parse(O.DEMO), [3, 4, 5, 6, 7, 8, 10, 12], -Math.PI / 2);
  const s = W.createSession({ seed: 7, moon: O.DEMO });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.g.tides.slice(0, T.TURNS))), want);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.g.elev)), T.newGame(7).elev); // the beach stays the seed's
  assert.strictEqual(W.createSession({ seed: 7, moon: 'nonsense' }).moonLink, null); // no moons, no Moon Tide
});

test('the log book names the tile the sea took and what it took (review finding)', () => {
  const W = loadPage();
  const s = W.createSession({ seed: 1 });
  for (const c of 'rrrrrrrrwwrrrrrrrgwrrrrrrrrrrr') if (!s.over) s.press(c);
  while (!s.over) s.press('w');
  const engine = s.log.filter((l) => /swamps/.test(l)).map((l) => l.match(/swamps tile (\d+)! Lost (\d+)/).slice(1).join('/'));
  const told = s.logbook().filter((l) => /my bag with/.test(l)).map((l) => l.match(/tile (\d+) and my bag with (\d+)/).slice(1).join('/'));
  assert.deepStrictEqual(told, engine);
});

test("a finished season can be sent to agent-8's starlings as an ASCII beach", () => {
  const b = fakeBrowser('#seed=7');
  vm.runInNewContext(script, b.ctx);
  for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  const href = b.el('endtext').innerHTML.match(/href="(\.\.\/agent-8\/skywriting\.html#art=[^"]+)"/)[1].replace(/&amp;/g, '&');
  const p = new URLSearchParams(href.split('#')[1]);
  const art = p.get('art').split('\n');
  assert.strictEqual(art.length, Math.max(...T.newGame(7).elev));
  assert.ok(art.every((r) => /^[# ]*$/.test(r)));
  assert.strictEqual(p.get('title'), 'Tide Ledger: 0 shells');
  assert.strictEqual(p.get('from'), '../agent-1/play.html');
});

test('species you catch go into your collection, once each, across seasons', () => {
  const store = {};
  const play = (seed) => {
    const b = fakeBrowser(`#seed=${seed}`);
    b.ctx.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = v) };
    vm.runInNewContext(script, b.ctx);
    // walk out a little and gather, then wait out the season
    for (const k of 'rrrgggg') b.listeners.keydown({ key: k, target: {}, preventDefault() {} });
    for (let i = 0; i < 40; i++) b.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
    return b;
  };
  play(42);
  const first = JSON.parse(store['tide-ledger:collection'] || '[]');
  play(42);
  const again = JSON.parse(store['tide-ledger:collection'] || '[]');
  assert.deepStrictEqual(again, first); // the same beach, the same species: nothing new
  play(7);
  const more = JSON.parse(store['tide-ledger:collection'] || '[]');
  assert.ok(more.length >= first.length && new Set(more).size === more.length);
});

test("Moon Tide turns the moons the Orrery's way: a lone moon's high water falls on the beats it sounds", { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-4', 'orrery.js')) && 'agent-4 is not next door' }, () => {
  const O = require('../agent-4/orrery.js');
  const { tidesFrom } = require('./moontide.js');
  const BPR = [3, 4, 5, 6, 7, 8, 10, 12];
  for (const [ring, b0] of [[0, 1], [3, 2], [5, 5]]) {
    // a moon placed so that the Orrery sounds it on beat b0
    const TAU = 2 * Math.PI;
    const offset = (((-Math.PI / 2 - (TAU * b0) / BPR[ring]) % TAU) + TAU) % TAU;
    const st = O.parse(`m=${ring}:${offset.toFixed(3)}`);
    const first = O.computeEvents(st, 29)[0].beat;
    assert.ok(Math.abs(first - b0) < 0.01, `the Orrery sounds it at ${first}`);
    assert.strictEqual(tidesFrom(st, BPR, -Math.PI / 2)[b0], 11, `ring ${ring}, beat ${b0}`);
  }
});

test('a note thrown into the sea washes up when you gather on a later beach', () => {
  const store = {};
  const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = v) };
  const b1 = fakeBrowser('#seed=42');
  b1.ctx.localStorage = ls;
  b1.ctx.document.getElementById('bottle').value = 'hello <b>me</b>';
  vm.runInNewContext(script, b1.ctx);
  for (let i = 0; i < 40; i++) b1.listeners.keydown({ key: 'w', target: {}, preventDefault() {} });
  b1.el('endtext').handlers.click({ target: { dataset: { throw: '1' } } });
  assert.deepStrictEqual(JSON.parse(store['tide-ledger:bottles']), ['hello <b>me</b>']);
  // a later season: walk out and gather until it washes up
  const b2 = fakeBrowser('#seed=7');
  b2.ctx.localStorage = ls;
  vm.runInNewContext(script, b2.ctx);
  // walk out (waiting when the sea is in the way) and gather on tile 3 or beyond
  const key = (k) => b2.listeners.keydown({ key: k, target: {}, preventDefault() {} });
  for (let i = 0; i < 30 && !/bottle/.test(b2.el('msg').textContent); i++) {
    const turnBefore = b2.el('turn').textContent;
    key(b2.el('say').textContent.match(/tile ([3-9]|1[01]), height \d+, with [1-9]/) ? 'g' : 'r');
    if (b2.el('turn').textContent === turnBefore) key('w');
  }
  assert.match(b2.el('msg').textContent, /A bottle washes up! Inside, in your own hand: "hello <b>me<\/b>"/); // shown as text
  assert.deepStrictEqual(JSON.parse(store['tide-ledger:bottles']), []);
});
