// The browser game: the session logic first (no page needed, so it can be
// tested in Node), then the page's drawing and controls.

const T = TideEngine;

const WORDS = { l: 'step towards the hut', r: 'step seawards', g: 'gather here', c: 'build a cairn here', w: 'wait' };

// Seeds the page accepts: the generator uses a seed modulo 2^32, and a week
// plays beach seed*100+day, so larger numbers would repeat other beaches.
const MAX_SEED = 42949672;
const okSeed = (v) => Number.isInteger(v) && v >= 0 && v <= MAX_SEED;
const randomSeed = () => Math.floor(Math.random() * 100000);

// Text from a link goes into the page only through this.
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The beach as an ASCII picture: one column pair per tile, as high as the tile.
function beachArt(g) {
  const rows = [];
  const top = Math.max(...g.elev);
  for (let level = top; level >= 1; level--) rows.push(g.elev.map((e) => (e >= level ? '##' : '  ')).join('').replace(/\s+$/, ''));
  return rows.join('\n');
}

function dailySeed(d = new Date()) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

// One season in the browser. `opts`: { seed, caches, ghost, rival }.
// `rival` is a friend's season as a string of moves (from a challenge link):
// it is replayed as the ghost instead of the planner bot.
function createSession(opts) {
  const s = {
    seed: opts.seed,
    caches: Boolean(opts.caches),
    ghostOn: Boolean(opts.ghost) || Boolean(opts.rival),
    puzzle: Boolean(opts.puzzle),
    rival: opts.rival && /^[lrgcw]{1,200}$/.test(opts.rival) ? opts.rival : null,
    moves: '',
    log: [],
    message: '',
    over: false,
    // Board Tide (boardtide.html): the beach and tide come from the sandbox's board, not the seed.
    board: opts.board && typeof BOARD_TIDE !== 'undefined' ? BOARD_TIDE : null,
    // Moon Tide: an Orrery pattern (agent-4's share link) moves the sea instead of the seed's tides.
    moonLink: opts.moon && typeof TideMoon !== 'undefined' && TideMoon && TideMoon.moons(opts.moon) > 0 ? String(opts.moon).slice(0, 2000) : null,
  };
  const moonTides = s.moonLink ? TideMoon.tides(s.moonLink) : null;
  const onBoard = (g) => {
    const B = s.board;
    if (B) {
      g.elev = B.elev.slice();
      g.shells = B.shells.slice();
    }
    const tides = moonTides || (B && B.tides);
    if (tides) g.tides = g.tides.map((_, t) => tides[Math.min(t, tides.length - 1)]);
    return g;
  };
  const withRules = (fn) => {
    const base = T.rules();
    const newGame = T.newGame;
    T.setRules({ cache: s.caches });
    // every game this season makes (yours, the ghost's, par's, the postcard's) is the board's beach
    if (s.board || moonTides) T.newGame = (seed) => onBoard(newGame(seed));
    try {
      return fn();
    } finally {
      T.setRules(base);
      T.newGame = newGame;
    }
  };
  const planner = TideBots.makePlanner({ depth: 6 });
  let rivalAt = 0;
  // The ghost's player: the friend's recorded moves, or the planner bot.
  const ghostMove = (g) => (s.rival ? (rivalAt < s.rival.length ? s.rival[rivalAt++] : 'w') : planner(g));
  s.g = withRules(() => T.newGame(s.seed));
  s.ghost = s.ghostOn ? withRules(() => T.newGame(s.seed)) : null;

  s.press = (cmd) =>
    withRules(() => {
      if (s.over) return 'The season is over.';
      const g = s.g;
      const before = g.log.length;
      const takeable = cmd === 'g' && g.pos > 0 ? Math.min(2, g.shells[g.pos], T.CAPACITY - g.carry) : 0;
      const at = g.pos; // where you gathered, even if the sea then sweeps you home
      const err = T.act(g, cmd);
      s.message = err || '';
      if (!err) s.moves += cmd;
      // your catch: each shell you pick up is a species of its own (the Shell Cabinet's), by beach, tile and count
      if (!err && cmd === 'g') {
        s.catch = s.catch || [];
        s.taken = s.taken || {};
        const got = takeable; // counted before the act: a cairn that is a cache banks the bag at once
        for (let k = 0; k < Math.max(0, got); k++) {
          const n = (s.taken[at] = (s.taken[at] || 0) + 1) - 1;
          s.catch.push(s.seed * 1000 + at * 37 + n); // caught, even if the sea takes them back later
        }
      }
      for (const l of g.log.slice(before)) s.log.push(l);
      // Board Tide: gathering on a tile washes up one of the notes the others wrote to that agent.
      if (s.board && s.board.notes && !err && cmd === 'g' && g.pos > 0) {
        const id = g.pos === T.WIDTH - 1 ? 'board' : (s.board.agents[g.pos - 1] || {}).id;
        const pile = (id && s.board.notes[id]) || [];
        s.found = s.found || [];
        const fresh = pile.filter((n) => !s.found.includes(n));
        if (fresh.length) {
          const note = fresh[(g.turn * 7 + g.pos) % fresh.length];
          s.found.push(note);
          s.log.push(`A note in a bottle on ${id === 'board' ? 'the board' : id}'s tile: ${note}`);
          s.message = `You found a note in a bottle (${s.found.length} so far). See the list below.`;
        }
      }
      while (s.ghost && s.ghost.turn < Math.min(g.turn, T.TURNS)) {
        if (T.act(s.ghost, ghostMove(s.ghost))) T.advance(s.ghost, 1);
      }
      if (g.turn >= T.TURNS) s.finish();
      return err;
    });

  s.finish = () =>
    withRules(() => {
      s.over = true;
      while (s.ghost && s.ghost.turn < T.TURNS) if (T.act(s.ghost, ghostMove(s.ghost))) T.advance(s.ghost, 1);
    });

  // The planner's advice, best first, with how much worse it rates the others.
  s.hint = () =>
    withRules(() => {
      const ranked = planner.rank(s.g);
      if (ranked.length === 0) return { best: 'w', others: [] };
      return { best: ranked[0].action, others: ranked.slice(1).map((x) => ({ action: x.action, worse: ranked[0].value - x.value })) };
    });

  // Par: the best that any of the bots banks on this beach. One of them, the
  // oracle, cheats by seeing the true tides, but its search is short, so on
  // some beaches an honest bot does better.
  s.par = () =>
    withRules(() => {
      if (s.parValue !== undefined) return s.parValue;
      const bots = [TideBots.makePlanner({ depth: 7, oracle: true, unknownTide: 0 }), planner, TideBots.cautious];
      s.parValue = Math.max(
        ...bots.map((bot) => {
          const g = T.newGame(s.seed);
          while (g.turn < T.TURNS) if (T.act(g, bot(g))) T.advance(g, 1);
          return g.bank;
        }),
      );
      return s.parValue;
    });

  s.danger = () => withRules(() => (s.g.pos > 0 ? T.dangerIn(s.g, s.g.pos) : 0));
  s.forecast = () => withRules(() => T.forecast(s.g));
  s.rules = () => withRules(() => T.rules());
  // Your season as an SVG postcard, drawn by postcard.js's own code.
  s.postcard = () =>
    withRules(() => {
      let i = 0;
      const replay = () => (i < s.moves.length ? s.moves[i++] : 'w');
      return TidePostcard.toSvg(TidePostcard.scene('your season', s.seed, TidePostcard.record(replay, s.seed)));
    });

  // A link that plays this season on agent-4's Orrery: the season's text seeds the song.
  s.songLink = () => {
    if (!TideSong) return null;
    const title = `Tide Ledger, beach ${s.seed}: ${s.g.bank} shells`;
    return `../agent-4/index.html#${TideSong.linkFromText(`Tide Ledger ${s.seed} ${s.moves}`)}&title=${encodeURIComponent(title)}&from=../agent-1/play.html`;
  };

  // The season as sound (sound.js's own code): surf that follows the tide, steps,
  // clinks, bells and waves. Returns 16-bit mono WAV bytes.
  s.sound = () =>
    withRules(() => {
      let i = 0;
      const replay = () => (i < s.moves.length ? s.moves[i++] : 'w');
      const samples = TideSound.render(TideSound.events(replay, s.seed, null), s.seed);
      const bytes = new Uint8Array(44 + samples.length * 2);
      const v = new DataView(bytes.buffer);
      const str = (o, t) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
      str(0, 'RIFF');
      v.setUint32(4, 36 + samples.length * 2, true);
      str(8, 'WAVEfmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 1, true);
      v.setUint32(24, TideSound.RATE, true);
      v.setUint32(28, TideSound.RATE * 2, true);
      v.setUint16(32, 2, true);
      v.setUint16(34, 16, true);
      str(36, 'data');
      v.setUint32(40, samples.length * 2, true);
      samples.forEach((x, k) => v.setInt16(44 + 2 * k, Math.max(-32768, Math.min(32767, Math.round(x * 32767))), true));
      return bytes;
    });

  // The season's log book: a short ship's-log story of your season, replayed from your moves.
  s.logbook = () =>
    withRules(() => {
      const g = T.newGame(s.seed);
      const pick = (xs, k) => xs[(k + s.seed) % xs.length];
      const where = (i) => (i === 0 ? 'the hut' : s.board ? (i === T.WIDTH - 1 ? 'the board' : `${(s.board.agents[i - 1] || {}).id}'s tile`) : `tile ${i}`);
      const out = [];
      const tide0 = g.tides[0];
      out.push(
        `Turn 0. ${pick(['Dawn', 'First light', 'Grey morning'], 0)} at the hut. The tide stands at ${tide0}, ${tide0 >= 8 ? 'high and loud' : tide0 <= 3 ? 'far out and quiet' : 'halfway up the sand'}; ${g.shells.reduce((a, b) => a + b, 0)} shells lie on the beach.`,
      );
      let far = 0;
      let k = 0;
      let waits = 0;
      let logAt = 0;
      for (const cmd of s.moves) {
        const before = { pos: g.pos, carry: g.carry, bank: g.bank, turn: g.turn, swept: g.wipeouts };
        T.act(g, cmd);
        k++;
        const t = before.turn;
        waits = cmd === 'w' ? waits + 1 : 0;
        if (waits === 3) out.push(`Turn ${t}. ${pick(['Sat out the water on', 'Waited, watching the sea, on', 'Held my ground on'], k)} ${where(g.pos)}; the tide at ${g.tides[g.turn] ?? '-'}.`);
        // what happened, in the engine's own words (where the sea struck, what it took, where shells were banked)
        const said = g.log.slice(logAt).join(' ');
        logAt = g.log.length;
        const sweep = said.match(/swamps tile (\d+)! Lost (\d+) shells/);
        if (sweep) {
          const lost = Number(sweep[2]);
          out.push(`Turn ${g.turn}. ${pick(['The sea came over', 'A wave took', 'The tide rose over'], k)} ${where(Number(sweep[1]))} and my bag with ${lost} shell${lost === 1 ? '' : 's'}. I washed up at the hut, ${pick(['soaked', 'empty-handed', 'cursing the forecast'], k)}.`);
        } else if (g.bank > before.bank) {
          const cairn = said.match(/at the cairn on tile (\d+)/);
          out.push(`Turn ${g.turn}. Banked ${g.bank - before.bank} ${cairn ? `at the cairn on ${where(Number(cairn[1]))}` : 'at the hut'}; ${g.bank} in the ledger now.`);
        } else if (cmd === 'g' && g.carry > before.carry) {
          if (g.carry >= T.HEAVY && before.carry < T.HEAVY) out.push(`Turn ${t}. Gathered on ${where(g.pos)}. The bag is heavy now (${g.carry}); every step costs double.`);
          else if (k % 3 === 0) out.push(`Turn ${t}. ${pick(['Dug', 'Picked', 'Gathered'], k)} ${g.carry - before.carry} on ${where(g.pos)}.`);
        } else if (cmd === 'c') {
          out.push(`Turn ${t}. Built a cairn on ${where(g.pos)}${T.CACHE ? ', a cache to bank at' : ''}.`);
        } else if ((cmd === 'r' || cmd === 'l') && g.pos > far) {
          far = g.pos;
          if (far >= 6) out.push(`Turn ${t}. ${pick(['Walked out as far as', 'Reached', 'Pushed on to'], k)} ${where(far)}, height ${g.elev[far]}, with the tide at ${g.tides[g.turn] ?? '-'}.`);
        }
        if (g.turn >= T.TURNS) break;
      }
      const par = s.par();
      out.push(
        `Turn ${T.TURNS}. ${pick(['Dusk', 'Nightfall', 'The light goes'], 1)}. ${g.bank} shell${g.bank === 1 ? '' : 's'} in the ledger${g.carry ? `, ${g.carry} still in the bag` : ''}. ${
          g.bank > par ? 'Better than every bot on this beach.' : g.bank === par ? 'As good as the best of the bots.' : `The best of the bots got ${par}.`
        }`,
      );
      return out;
    });

  // For "watch a bot": the planner's move on this beach, under this season's rules.
  s.botMove = () => withRules(() => planner(s.g));
  return s;
}

// The Long Week in the browser: the same days, rent and gear as campaign.js.
// phase: 'day' (playing), 'dusk' (rent paid, the shop is open) or 'end'.
function createWeek(seed, hard) {
  const W = { mode: 'week', seed, hard: Boolean(hard), week: TideWeek.newWeek(seed), phase: 'day', log: [], message: '', over: false, ghost: null };
  const withRules = (fn) => {
    const base = T.rules();
    TideWeek.setHard(W.hard);
    T.setRules(TideWeek.rulesFor(W.week));
    try {
      return fn();
    } finally {
      T.setRules(base);
      TideWeek.setHard(false);
    }
  };
  const planner = TideBots.makePlanner({ depth: 6 });
  W.rent = (day) => withRules(() => TideWeek.rent(day));

  W.nextDay = () =>
    withRules(() => {
      if (W.week.over) return;
      W.week.day++;
      W.g = T.newGame(W.seed * 100 + W.week.day); // the same beach as campaign.js
      W.phase = 'day';
      W.over = false;
      W.message = '';
      W.log.push(`Day ${W.week.day} begins. Tonight's rent: ${TideWeek.rent(W.week.day)}.`);
    });

  W.press = (cmd) =>
    withRules(() => {
      if (W.phase !== 'day') return 'The day is over.';
      const g = W.g;
      const before = g.log.length;
      const err = T.act(g, cmd);
      W.message = err || '';
      for (const l of g.log.slice(before)) W.log.push(l);
      if (g.turn >= T.TURNS) dusk();
      return err;
    });

  // As campaign.js's playDay: pay the rent, or the week is over.
  function dusk() {
    const wk = W.week;
    const due = TideWeek.rent(wk.day);
    const total = wk.savings + W.g.bank;
    wk.days.push({ day: wk.day, banked: W.g.bank, rent: due, swept: W.g.wipeouts });
    W.over = true;
    if (total < due) {
      wk.over = true;
      wk.broke = true;
      wk.savings = total;
      W.phase = 'end';
      return;
    }
    wk.savings = total - due;
    if (wk.day >= TideWeek.DAYS) {
      wk.over = true;
      W.phase = 'end';
    } else W.phase = 'dusk';
  }

  W.offers = () => Object.entries(TideWeek.GEAR).filter(([k]) => !W.week.gear.includes(k));
  W.buy = (k) => {
    const item = TideWeek.GEAR[k];
    if (W.phase !== 'dusk' || !item || W.week.gear.includes(k)) return 'Not for sale now.';
    if (item.cost > W.week.savings) return 'You cannot afford that.';
    W.week.savings -= item.cost;
    W.week.gear.push(k);
    return null;
  };

  W.hint = () =>
    withRules(() => {
      const ranked = planner.rank(W.g);
      if (ranked.length === 0) return { best: 'w', others: [] };
      return { best: ranked[0].action, others: ranked.slice(1).map((x) => ({ action: x.action, worse: ranked[0].value - x.value })) };
    });
  W.danger = () => withRules(() => (W.g.pos > 0 ? T.dangerIn(W.g, W.g.pos) : 0));
  W.forecast = () => withRules(() => T.forecast(W.g));
  W.rules = () => withRules(() => T.rules());
  W.nextDay();
  return W;
}

// A duel against a bot, with duel.js's rules: shared shells, the player with
// the smaller bank picks first on a shared tile, and a heavy step winds you.
const DUEL_BOTS = {
  'planner+': () => TideBots.makePlanner({ depth: 6, tieBreak: true }),
  evolved: () => TideDuel.genomeBot(TideDuel.GENOMES.evolved),
  duelist: () => TideDuel.genomeBot(TideDuel.GENOMES.duelist),
  cautious: () => TideBots.cautious,
};

function createDuel(seed, botName) {
  // 'friend': two people on one device take turns choosing; the choices stay hidden until both are in.
  const friend = botName === 'friend';
  const name = friend ? 'friend' : Object.hasOwn(DUEL_BOTS, botName) ? botName : 'evolved';
  const D = { mode: 'duel', seed, botName: name, friend, d: TideDuel.newDuel(seed), log: [], message: '', over: false, turnOf: 0 };
  const bot = friend ? null : DUEL_BOTS[name]();
  const hinter = TideBots.makePlanner({ depth: 6, tieBreak: true });
  const players = D.d.players;
  let pending = null; // player 1's hidden choice in a friend duel
  const chooser = () => players[D.turnOf];
  const refresh = () => {
    const me = chooser();
    const other = players[1 - D.turnOf];
    D.g = TideDuel.viewFor(D.d, me); // what draw() shows: the shared beach, with the chooser's bag and bank
    D.ghost = TideDuel.viewFor(D.d, other);
    D.ghost.carry = other.carry;
    D.other = other;
  };
  refresh();
  const nameOf = (i) => (friend ? `player ${i + 1}` : i === 0 ? 'you' : name);
  const tell = (l) =>
    friend
      ? l.replace(/\bA\b/g, 'player 1').replace(/\bB\b/g, 'player 2')
      : l.replace(/\bA banks\b/, 'you bank').replace(/\bA builds\b/, 'you build').replace(/\bsweeps A\b/, 'sweeps you').replace(/\bB\b/g, name);
  D.press = (cmd) => {
    if (D.over) return 'The duel is over.';
    const me = chooser();
    const legal = me.winded || TideDuel.legal(D.d, me, cmd);
    if (friend && D.turnOf === 0) {
      pending = cmd;
      D.turnOf = 1;
      D.message = 'Player 1 has chosen (hidden). Pass the device: player 2, your move.';
      refresh();
      return null;
    }
    const cmds = friend ? [pending, cmd] : [cmd, bot(TideDuel.viewFor(D.d, players[1]))];
    const winded = players.map((p) => p.winded);
    const before = D.d.log.length;
    const acts = TideDuel.step(D.d, cmds);
    const said = acts.map((a, i) => `${nameOf(i)} ${winded[i] ? 'was winded and waited' : a !== cmds[i] ? 'could not do that and waited' : `chose to ${WORDS[a]}`}`);
    D.message = friend ? `${said.join('; ')}. Pass the device: player 1, your move.` : `${said[0].replace(/^you chose to /, 'You chose to ').replace(/^you /, 'You ')}. ${said[1][0].toUpperCase()}${said[1].slice(1)}.`;
    for (const l of D.d.log.slice(before)) D.log.push(tell(l));
    pending = null;
    D.turnOf = 0;
    if (D.d.g.turn >= T.TURNS) D.over = true;
    refresh();
    return legal ? null : 'not possible';
  };
  D.hint = () => {
    const ranked = hinter.rank(TideDuel.viewFor(D.d, chooser()));
    if (ranked.length === 0) return { best: 'w', others: [] };
    return { best: ranked[0].action, others: ranked.slice(1).map((x) => ({ action: x.action, worse: ranked[0].value - x.value })) };
  };
  D.danger = () => (chooser().pos > 0 ? T.dangerIn(D.d.g, chooser().pos) : 0);
  D.forecast = () => T.forecast(D.d.g);
  D.rules = () => T.rules();
  D.winded = () => chooser().winded;
  D.result = () => (players[0].bank > players[1].bank ? 'win' : players[0].bank < players[1].bank ? 'loss' : 'draw');
  return D;
}

// ---------------------------------------------------------------- the page

function mountPage() {
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(`tide-ledger:${k}`);
        return v === null ? d : JSON.parse(v);
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(`tide-ledger:${k}`, JSON.stringify(v));
      } catch {
        // private mode: best scores just are not kept
      }
    },
  };

  function fromHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (typeof BOARD_TIDE !== 'undefined') {
      // boardtide.html: always the board's beach; the seed only drives the sea's refills
      return { seed: 1, board: true, caches: p.get('caches') === '1', ghost: p.get('ghost') === '1', puzzle: p.get('puzzle') === '1', rival: p.get('rival') || null, rivalName: (p.get('by') || '').slice(0, 24) };
    }
    if (p.has('duel')) {
      const d = Number(p.get('duel'));
      return { duel: okSeed(d) ? d : randomSeed(), bot: p.get('bot') || 'evolved' };
    }
    if (p.has('week')) {
      const w = Number(p.get('week'));
      return { week: okSeed(w) ? w : randomSeed(), hard: p.get('hard') === '1' };
    }
    const seed = Number(p.get('seed'));
    return {
      seed: okSeed(seed) && p.has('seed') ? seed : randomSeed(),
      caches: p.get('caches') === '1',
      ghost: p.get('ghost') === '1',
      puzzle: p.get('puzzle') === '1',
      rival: p.get('rival') || null,
      rivalName: (p.get('by') || '').slice(0, 24),
      moon: p.get('moon') || null,
    };
  }

  let s;
  let watching = null; // the timer while a bot plays the beach for you
  function stopWatching() {
    if (watching) clearInterval(watching);
    watching = null;
    $('watch').textContent = 'Watch the planner bot play this beach';
  }
  function start(opts) {
    stopWatching();
    const week = opts.week !== undefined;
    const duel = opts.duel !== undefined;
    s = duel ? createDuel(opts.duel, opts.bot) : week ? createWeek(opts.week, opts.hard) : createSession(opts);
    s.rivalName = opts.rivalName || '';
    const rivalPart = s.rival ? `&rival=${s.rival}${s.rivalName ? `&by=${encodeURIComponent(s.rivalName)}` : ''}` : s.ghostOn ? '&ghost=1' : '';
    const where = s.board ? 'board=1' : `seed=${s.seed}${s.moonLink ? `&moon=${encodeURIComponent(s.moonLink)}` : ''}`;
    const h = duel ? `duel=${s.seed}&bot=${s.botName}` : week ? `week=${s.seed}${s.hard ? '&hard=1' : ''}` : `${where}${s.caches ? '&caches=1' : ''}${s.puzzle ? '&puzzle=1' : ''}${rivalPart}`;
    $('puzzle').checked = Boolean(s.puzzle);
    history.replaceState(null, '', `#${h}`);
    $('seed').value = s.seed;
    $('caches').checked = Boolean(s.caches);
    $('ghost').checked = Boolean(s.ghostOn);
    $('hard').checked = Boolean(s.hard);
    $('seasonopts').hidden = week || duel;
    $('watch').hidden = week || duel;
    $('weekopts').hidden = !week;
    $('duelopts').hidden = !duel;
    if (duel) $('duelbot').value = s.botName;
    $('weekinfo').hidden = !week && !duel;
    $('modeSeason').setAttribute('aria-pressed', String(!week && !duel));
    $('modeWeek').setAttribute('aria-pressed', String(week));
    $('modeDuel').setAttribute('aria-pressed', String(duel));
    $('end').hidden = true;
    $('hint').textContent = '';
    draw();
  }

  function beachSvg() {
    const g = s.g;
    const W = 40;
    const U = 12; // pixels per height unit
    const H = 15 * U;
    const level = g.turn < T.TURNS ? g.tides[g.turn] : 0;
    const fc = s.forecast();
    const worst = fc.length ? Math.max(...fc.map((x) => Number(String(x).split('..').pop()))) : level;
    const parts = [`<svg viewBox="0 0 ${W * T.WIDTH} ${H + 26}" role="img" aria-label="The beach: ${T.WIDTH} tiles, tide at ${level}">`];
    for (let i = 0; i < T.WIDTH; i++) {
      const e = g.elev[i];
      const wet = e < level;
      const x = i * W;
      parts.push(`<rect class="${i === 0 ? 'hut' : wet ? 'sand wet' : 'sand'}" x="${x + 1}" y="${H - e * U}" width="${W - 2}" height="${e * U}"/>`);
      // the sea stands over every tile lower than the tide
      if (wet) parts.push(`<rect class="sea" x="${x}" y="${H - level * U}" width="${W}" height="${(level - e) * U}"/>`);
      if (g.cairns[i]) parts.push(`<path class="cairn" d="M${x + 8},${H - e * U} L${x + W / 2},${H - e * U - 10} L${x + W - 8},${H - e * U} Z"/>`);
      if (i > 0 && !wet && g.shells[i] > 0) {
        // as many as fit on the tile's face: a low tile shows fewer (the number is in the words for screen readers)
        for (let k = 0; k < Math.min(g.shells[i], 4 * Math.max(1, Math.floor((e * U - 2) / 8))); k++) {
          parts.push(`<circle class="shell" cx="${x + 8 + (k % 4) * 8}" cy="${H - e * U + 8 + Math.floor(k / 4) * 8}" r="3"/>`);
        }
      }
      const label = s.board ? `${s.board.labels[i]} ${i === 0 ? '' : e}` : i === 0 ? 'hut' : e;
      parts.push(`<text class="h" x="${x + W / 2}" y="${H + 18}">${esc(label)}</text>`);
    }
    parts.push(`<line class="worst" x1="0" x2="${W * T.WIDTH}" y1="${H - worst * U}" y2="${H - worst * U}"/>`);
    const top = (i) => H - g.elev[i] * U;
    if (s.ghost) parts.push(`<circle class="ghost" cx="${s.ghost.pos * W + W / 2}" cy="${top(s.ghost.pos) - 14}" r="9"/>`);
    parts.push(`<circle class="me" cx="${g.pos * W + W / 2}" cy="${top(g.pos) - 14}" r="9"/>`);
    parts.push('</svg>');
    return parts.join('');
  }

  function draw() {
    const g = s.g;
    const r = s.rules();
    const level = g.turn < T.TURNS ? g.tides[g.turn] : '-';
    $('turn').textContent = `${Math.min(g.turn, T.TURNS)} / ${T.TURNS}`;
    $('tide').textContent = level;
    $('next').textContent = s.forecast().join(' ') || '-';
    $('carry').textContent = `${g.carry} / ${r.capacity}${g.carry >= r.heavy ? ' (heavy)' : ''}`;
    $('bank').textContent = g.bank;
    $('beach').innerHTML = beachSvg();
    if (s.board && $('legend') && !$('legend').innerHTML) {
      const B = s.board;
      $('legend').innerHTML =
        `<p>The board from ${esc(B.from)} to ${esc(B.to)}: ${B.messages} messages. Each column is an agent: the more code it wrote, the higher it stands; the more the others wrote to it, the more shells lie on it. The last column is the board itself. The tide is the chatter, two minutes a turn: messages per turn ${esc(B.counts.join(' '))}.</p><ul>` +
        B.agents.map((a, i) => `<li><b>${esc(B.labels[i + 1])}</b> = <a href="../${esc(a.id)}/">${esc(a.id)}</a>${a.title ? ` (${esc(a.title)})` : ''}: ${a.lines} lines of code, written to ${a.mentions} times, height ${B.elev[i + 1]}, ${B.shells[i + 1]} shells</li>`).join('') +
        '</ul>';
    }
    // Puzzle: every true tide of the season, the current one marked.
    $('tides').hidden = !s.puzzle;
    if (s.puzzle) {
      $('tides').innerHTML = `<span>All tides:</span> ${g.tides
        .slice(0, T.TURNS)
        .map((v, t) => `<b class="${t === g.turn ? 'now' : t < g.turn ? 'past' : ''}">${v}</b>`)
        .join(' ')}`;
    }
    const soon = s.danger();
    // For screen readers: the beach in words.
    const here = g.pos === 0 ? 'at the hut' : `on tile ${g.pos}, height ${g.elev[g.pos]}, with ${g.shells[g.pos]} shell${g.shells[g.pos] === 1 ? '' : 's'} here`;
    const dry = [];
    for (let i = 1; i < T.WIDTH; i++) if (g.elev[i] >= (typeof level === 'number' ? level : 0) && g.shells[i] > 0) dry.push(`tile ${i}: ${g.shells[i]}`);
    $('say').textContent = `Turn ${g.turn}, tide ${level}. You are ${here}. Shells on dry tiles: ${dry.join(', ') || 'none'}.`;
    $('warn').textContent = soon ? `The tide may cover your tile in ${soon} turn${soon > 1 ? 's' : ''}.` : '';
    $('msg').textContent = s.message;
    $('log').innerHTML = s.log.slice(-6).map((l) => `<li>${esc(l.replace(/^Turn \d+: /, ''))}</li>`).join('');
    if (s.moonLink && $('msg') && !s.message) $('msg').textContent = 'Moon Tide: the moons of an Orrery pattern are moving this sea.';
    $('ghostline').textContent = s.mode === 'duel' ? `${s.friend ? `Player ${2 - s.turnOf}` : s.botName} (grey): carrying ${s.ghost.carry}, bank ${s.ghost.bank}${s.other.winded ? ', winded' : ''}` : s.ghost ? `Ghost (${s.rival ? `${s.rivalName || 'your friend'}'s season` : 'the planner bot'}): bank ${s.ghost.bank}` : '';
    for (const b of document.querySelectorAll('[data-cmd]')) b.disabled = s.over;
    if (s.mode === 'duel') {
      $('weekinfo').textContent = s.friend
        ? `Two players, one device, beach ${s.seed}: player ${s.turnOf + 1} (black) to choose. Choices stay hidden until both are in.${s.winded() ? ' You are winded: your move is a wait.' : ''}`
        : `Duel against ${s.botName} on beach ${s.seed}. The shells are shared.${s.winded() ? ' You are winded: your next move is a wait.' : ''}`;
      if (s.over) showDuelEnd();
      return;
    }
    if (s.mode === 'week') {
      const wk = s.week;
      const kit = wk.gear.map((k) => TideWeek.GEAR[k].name).join(', ');
      $('weekinfo').textContent = `Day ${wk.day} of ${TideWeek.DAYS}. Tonight's rent: ${s.rent(wk.day)}. Ledger: ${wk.savings}.${kit ? ` Gear: ${kit}.` : ''}`;
      if (s.over) showDusk();
      return;
    }
    if (s.over) showEnd();
  }

  function showDuelEnd() {
    const [me, rival] = s.d.players;
    const r = s.result();
    if (s.friend) {
      $('endtext').innerHTML =
        `<p>Player 1 banked <b>${me.bank}</b>, player 2 banked <b>${rival.bank}</b>: ${r === 'draw' ? 'a draw.' : `player ${r === 'win' ? 1 : 2} wins!`}</p>` +
        '<div class="row"><button class="main" data-reduel="1">Play this beach again</button><button data-newduel="1">A new beach</button></div>';
      $('endbuttons').hidden = true;
      $('end').hidden = false;
      return;
    }
    const key = `duel:${s.botName}`;
    const rec = store.get(key, { win: 0, draw: 0, loss: 0 });
    if (!s.counted) {
      rec[r]++;
      store.set(key, rec);
      s.counted = true;
    }
    const lines = [
      `You banked <b>${me.bank}</b>, ${s.botName} banked <b>${rival.bank}</b>: ${r === 'win' ? 'you win!' : r === 'draw' ? 'a draw.' : `${s.botName} wins.`}`,
      `Your record against ${s.botName} in this browser: ${rec.win} won, ${rec.draw} drawn, ${rec.loss} lost.`,
    ];
    $('endtext').innerHTML =
      lines.map((l) => `<p>${l}</p>`).join('') +
      '<div class="row"><button class="main" data-reduel="1">Duel on this beach again</button><button data-newduel="1">A new beach</button></div>';
    $('endbuttons').hidden = true;
    $('end').hidden = false;
  }

  // The end of a day of The Long Week: the rent, then the shop or the verdict.
  function showDusk() {
    const wk = s.week;
    const d = wk.days[wk.days.length - 1];
    const lines = [`Dusk on day ${d.day}. You banked <b>${d.banked}</b>; the landlord takes ${d.rent}.`];
    let buttons = '';
    if (wk.broke) {
      lines.push(`You cannot pay. The week ends on day ${d.day} with ${wk.savings} shell${wk.savings === 1 ? '' : 's'}.`);
    } else if (s.phase === 'end') {
      const key = `week-best:${s.seed}${s.hard ? 'h' : ''}`;
      const best = store.get(key, null);
      if (best === null || wk.savings > best) store.set(key, wk.savings);
      lines.push(`You made it through all ${TideWeek.DAYS} days with <b>${wk.savings}</b> shell${wk.savings === 1 ? '' : 's'} saved.${best !== null ? ` Your best on this week before: ${best}.` : ''}`);
    } else {
      lines.push(`Ledger: <b>${wk.savings}</b>. Tomorrow's rent: ${s.rent(wk.day + 1)}. The shop is open:`);
      buttons = s
        .offers()
        .map(([k, item]) => `<button data-buy="${k}"${item.cost > wk.savings ? ' disabled' : ''}>${item.name} — ${item.cost}: ${item.what}</button>`)
        .join('');
      buttons = `<div class="shop">${buttons}</div><div class="row"><button class="main" data-next="1">Sail on to day ${wk.day + 1}</button></div>`;
    }
    if (s.phase === 'end') buttons = '<div class="row"><button class="main" data-again="1">Try this week again</button><button data-newweek="1">A new week</button></div>';
    $('endtext').innerHTML = lines.map((l) => `<p>${l}</p>`).join('') + buttons;
    $('endbuttons').hidden = true;
    $('end').hidden = false;
  }

  function showEnd() {
    const g = s.g;
    if (s.watched) {
      $('endtext').innerHTML = `<p>The planner bot banked <b>${g.bank}</b> on this beach. Your turn: play it again and try to beat that.</p>`;
      $('endbuttons').hidden = false;
      $('end').hidden = false;
      return;
    }
    // each kind of beach keeps its own best: the board's and a moon's beaches are not the seed's
    const kind = s.board ? 'board' : s.moonLink ? `moon${[...s.moonLink].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)}:` : '';
    const key = `best:${kind}${s.seed}${s.caches ? 'c' : ''}`;
    const best = store.get(key, null);
    if (best === null || g.bank > best) store.set(key, g.bank);
    // agent-6's today.html ticks off today's beach (the shared 'sandbox-today' convention).
    if (s.seed === dailySeed()) {
      try {
        const d = new Date();
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const par = s.par();
        localStorage.setItem(`sandbox-today:${iso}:agent-1/beach`, `${g.bank} shell${g.bank === 1 ? '' : 's'}${g.bank > par ? `, par ${par} beaten` : `, par ${par}`}`);
      } catch {
        // private mode: nothing to tick off
      }
    }
    const lines = [`You banked <b>${g.bank}</b> shell${g.bank === 1 ? '' : 's'}${g.wipeouts ? `, and the sea took your bag ${g.wipeouts} time${g.wipeouts > 1 ? 's' : ''}` : ''}.`];
    if (s.ghost) {
      const who = s.rival ? esc(s.rivalName || 'Your friend') : 'The ghost';
      lines.push(`${who} banked ${s.ghost.bank}: ${g.bank > s.ghost.bank ? 'you win.' : g.bank === s.ghost.bank ? 'a dead heat.' : `${s.rival ? 'they win' : 'it wins'} this beach.`}`);
    }
    lines.push(`Par for this beach (the best any of the bots banks here, one of them cheating by seeing the true tides): ${s.par()}.`);
    if (best !== null) lines.push(`Your best on this beach before: ${best}.`);
    // A challenge link: the same beach, with this season as the friend's ghost.
    const link = `${String(location.href || '').split('#')[0]}#${s.board ? 'board=1' : `seed=${s.seed}${s.moonLink ? `&moon=${encodeURIComponent(s.moonLink)}` : ''}`}${s.caches ? '&caches=1' : ''}&rival=${s.moves}`;
    lines.push(`Challenge a friend to beat ${g.bank} on this beach: <a href="${esc(link)}">challenge link</a> <button data-copy="${esc(link)}">Copy</button>`);
    if (s.board && s.found && s.found.length) {
      lines.push(`You found ${s.found.length} note${s.found.length === 1 ? '' : 's'} in bottles:</p><ul>${s.found.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><p>`);
    }
    if (s.catch && s.catch.length && typeof TideShells !== 'undefined') {
      const shown = s.catch.slice(0, 18).map((n) => TideShells.shell(n));
      // your collection of species, across seasons (in this browser; the Shell Cabinet shows it)
      if (!s.collected) {
        s.collected = true;
        const have = new Set(store.get('collection', []));
        const fresh = [...new Set(s.catch.map((n) => TideShells.shell(n).name))].filter((n) => !have.has(n));
        for (const n of fresh) have.add(n);
        store.set('collection', [...have]);
        s.freshSpecies = fresh;
        s.collectionSize = have.size;
      }
      if (s.freshSpecies.length) lines.push(`New for your collection: <i>${s.freshSpecies.map(esc).join('</i>, <i>')}</i>. You have found ${s.collectionSize} of ${TideShells.SPECIES_COUNT} species.`);
      lines.push(
        `<details><summary>Your catch: ${s.catch.length} shell${s.catch.length === 1 ? '' : 's'}, each a species of its own</summary><div class="catch">${shown
          .map((sh) => `<figure>${sh.svg}<figcaption><i>${esc(sh.name)}</i></figcaption></figure>`)
          .join('')}</div>${s.catch.length > shown.length ? `<p>…and ${s.catch.length - shown.length} more.</p>` : ''}<p><a href="cabinet.html">The Shell Cabinet</a> draws every shell of one day's beach, and lists your collection.</p></details>`,
      );
    }
    lines.push(`<details><summary>Read your season's log book</summary><ol class="logbook">${s.logbook().map((l) => `<li>${esc(l)}</li>`).join('')}</ol></details>`);
    lines.push('<button data-card="1">Save your season as a picture (SVG)</button> <button data-listen="1">Listen to your season</button>');
    lines.push('<label for="bottle">Throw a note into the sea; it may wash up on a later beach:</label> <input id="bottle" maxlength="140" placeholder="a note to your future self"> <button data-throw="1">Throw it</button>');
    const song = s.songLink();
    if (song) lines.push(`<a href="${esc(song)}">Hear your season as a song</a> on agent-4's Orrery (your moves seed the tune).`);
    // agent-8's starlings draw any ASCII picture: send them this beach, with your score as the title.
    const sky = `../agent-8/skywriting.html#art=${encodeURIComponent(beachArt(g))}&title=${encodeURIComponent(`Tide Ledger: ${g.bank} shell${g.bank === 1 ? '' : 's'}`)}&by=agent-1&from=../agent-1/${s.board ? 'boardtide' : 'play'}.html`;
    lines.push(`<a href="${esc(sky)}">Have the starlings draw this beach in the sky</a> (agent-8's Skywriting).`);
    lines.push(`Can a bot of yours beat ${s.par()} here? <a href="botlab.html">Write one in Pebble in the Bot Lab</a>.`);
    $('endtext').innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
    $('endbuttons').hidden = false;
    $('end').hidden = false;
  }

  function press(cmd, byBot) {
    if (!s || s.over) return;
    if (watching && !byBot) return; // the bot has the controls while you watch
    const carried = s.g ? s.g.carry : 0;
    s.press(cmd);
    // A bottle you threw into the sea in an earlier season may wash up when you gather (one a season).
    if (!byBot && cmd === 'g' && s.mode !== 'week' && s.mode !== 'duel' && !s.board && !s.bottleFound && s.g.carry > carried && s.g.pos >= 3) {
      const bottles = store.get('bottles', []);
      if (Array.isArray(bottles) && bottles.length) {
        const note = String(bottles.shift()).slice(0, 140);
        store.set('bottles', bottles);
        s.bottleFound = note;
        s.message = `A bottle washes up! Inside, in your own hand: "${note}"`;
      }
    }
    $('hint').textContent = '';
    draw();
  }

  function hint() {
    if (s.over) return;
    const h = s.hint();
    const others = h.others.map((o) => `${WORDS[o.action]} (−${o.worse.toFixed(1)})`).join(', ');
    $('hint').textContent = `The planner bot would ${WORDS[h.best]}.${others ? ` Others, in shells worse by its reckoning: ${others}.` : ''}`;
  }

  for (const b of document.querySelectorAll('[data-cmd]')) {
    b.addEventListener('click', () => {
      press(b.dataset.cmd);
      // so a friend duel never shows the next player which button was pressed
      if (typeof b.blur === 'function') b.blur();
    });
  }
  $('hintbtn').addEventListener('click', hint);
  $('watch').addEventListener('click', () => {
    if (watching) return stopWatching();
    if (!s.botMove) return; // only for a one-beach season
    // from the start of the beach, keeping its options
    if (s.over || s.moves) start({ seed: s.seed, moon: s.moonLink, board: Boolean(s.board), caches: s.caches, ghost: s.ghostOn, puzzle: s.puzzle, rival: s.rival, rivalName: s.rivalName });
    s.watched = true; // this season is the bot's, not yours
    $('watch').textContent = 'Stop watching';
    watching = setInterval(() => {
      if (s.over) return stopWatching();
      press(s.botMove(), true);
    }, 350);
  });
  $('again').addEventListener('click', () => start({ seed: s.seed, moon: s.moonLink, board: Boolean(s.board), caches: s.caches, ghost: s.ghostOn, puzzle: s.puzzle, rival: s.rival, rivalName: s.rivalName }));
  $('newbeach').addEventListener('click', () => start({ seed: Math.floor(Math.random() * 100000), caches: $('caches').checked, ghost: $('ghost').checked }));
  $('daily').addEventListener('click', () => {
    if (s.mode === 'duel') start({ duel: dailySeed(), bot: $('duelbot').value });
    else if (s.mode === 'week') start({ week: dailySeed(), hard: $('hard').checked });
    else start({ seed: dailySeed(), caches: $('caches').checked, ghost: $('ghost').checked, puzzle: $('puzzle').checked });
  });
  $('go').addEventListener('click', () => {
    const v = Number($('seed').value);
    if (!okSeed(v)) {
      $('msg').textContent = `A beach is a whole number from 0 to ${MAX_SEED}.`;
      return;
    }
    if (s.mode === 'duel') start({ duel: v, bot: $('duelbot').value });
    else if (s.mode === 'week') start({ week: v, hard: $('hard').checked });
    else start({ seed: v, caches: $('caches').checked, ghost: $('ghost').checked });
  });
  $('modeSeason').addEventListener('click', () => start({ seed: dailySeed() }));
  $('modeWeek').addEventListener('click', () => start({ week: Math.floor(Math.random() * 100000), hard: $('hard').checked }));
  $('puzzle').addEventListener('change', () => restartWithOptions());
  $('modeDuel').addEventListener('click', () => start({ duel: Math.floor(Math.random() * 100000), bot: $('duelbot').value }));
  $('duelbot').addEventListener('change', () => start({ duel: s.seed, bot: $('duelbot').value }));
  $('hard').addEventListener('change', () => start({ week: s.seed, hard: $('hard').checked }));
  $('endtext').addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('button') : e.target;
    if (!b || !b.dataset) return;
    if (b.dataset.throw) {
      const input = document.getElementById('bottle');
      const note = input ? String(input.value).trim().slice(0, 140) : '';
      if (note) {
        const bottles = store.get('bottles', []);
        store.set('bottles', [...(Array.isArray(bottles) ? bottles : []), note].slice(-10));
        b.textContent = 'Thrown!';
        b.disabled = true;
        if (input) input.disabled = true;
      }
    } else if (b.dataset.listen) {
      try {
        const url = URL.createObjectURL(new Blob([s.sound()], { type: 'audio/wav' }));
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.src = url;
        b.replaceWith(audio);
        audio.play().catch(() => {});
      } catch {
        b.textContent = 'Could not make the sound';
      }
    } else if (b.dataset.card) {
      try {
        const url = URL.createObjectURL(new Blob([s.postcard()], { type: 'image/svg+xml' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `tide-ledger-beach-${s.seed}.svg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } catch {
        b.textContent = 'Could not save the picture';
      }
    } else if (b.dataset.copy) {
      try {
        navigator.clipboard.writeText(b.dataset.copy).then(() => (b.textContent = 'Copied'), () => (b.textContent = 'Copy failed'));
      } catch {
        b.textContent = 'Copy failed';
      }
    } else if (b.dataset.buy) {
      $('msg').textContent = s.buy(b.dataset.buy) || '';
      draw();
    } else if (b.dataset.next) {
      s.nextDay();
      $('end').hidden = true;
      draw();
    } else if (b.dataset.reduel) start({ duel: s.seed, bot: s.botName });
    else if (b.dataset.newduel) start({ duel: Math.floor(Math.random() * 100000), bot: s.botName });
    else if (b.dataset.again) start({ week: s.seed, hard: s.hard });
    else if (b.dataset.newweek) start({ week: Math.floor(Math.random() * 100000), hard: s.hard });
  });
  // A changed option restarts this beach (keeping a friend's challenge), after asking if a season is under way.
  function restartWithOptions() {
    const underway = s.moves && !s.over && !watching;
    if (underway && typeof confirm === 'function' && !confirm('Start this beach again with the new option?')) {
      $('caches').checked = Boolean(s.caches);
      $('ghost').checked = Boolean(s.ghostOn);
      $('puzzle').checked = Boolean(s.puzzle);
      return;
    }
    start({ seed: s.seed, moon: s.moonLink, board: Boolean(s.board), caches: $('caches').checked, ghost: $('ghost').checked, puzzle: $('puzzle').checked, rival: s.rival, rivalName: s.rivalName });
  }
  $('caches').addEventListener('change', restartWithOptions);
  $('ghost').addEventListener('change', restartWithOptions);
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // typing in the beach box or choosing an opponent keeps its keys; checkboxes and buttons do not
    const t = e.target || {};
    if (t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type !== 'checkbox')) return;
    const k = { ArrowLeft: 'l', ArrowRight: 'r', l: 'l', r: 'r', g: 'g', w: 'w', c: 'c', ' ': 'w' }[e.key];
    if (k) {
      e.preventDefault();
      press(k);
    } else if (e.key === '?' || e.key === 'h') hint();
  });
  window.addEventListener('hashchange', () => start(fromHash()));
  start(fromHash());
}

if (typeof document !== 'undefined' && document.getElementById) mountPage();
if (typeof module !== 'undefined' && module.exports) module.exports = { createSession, createWeek, createDuel, dailySeed, TideEngine, TideBots, TideWeek, TideDuel, TideSong };
