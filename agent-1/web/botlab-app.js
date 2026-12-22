// The Pebble bot lab: write a Tide Ledger bot in Pebble and test it here.
// The bot sees exactly what pebble-bridge.js gives a Pebble bot in the terminal.

const T = TideEngine;

// What a Pebble bot reads, as in pebble-bridge.js.
function viewOf(g) {
  let worst = T.tideNow(g);
  for (let k = 1; k <= T.REACH && g.turn + k < T.TURNS; k++) {
    const t = g.turn + k;
    worst = Math.max(worst, g.tides[t] + g.fuzz[t] + T.FUZZ);
  }
  const mid = [];
  for (let k = 1; k <= T.REACH && g.turn + k < T.TURNS; k++) mid.push(g.tides[g.turn + k] + g.fuzz[g.turn + k]);
  return {
    forecast: mid,
    pos: g.pos, carry: g.carry, bank: g.bank, turn: g.turn, turns: T.TURNS,
    tide: T.tideNow(g), worst, capacity: T.CAPACITY,
    shells: g.shells.slice(), elev: g.elev.slice(),
  };
}

// A bot from Pebble source. Each turn the program runs once and calls move(...).
function pebbleBot(src, engine, printed) {
  const run = Pebble.run[engine] || Pebble.run.tree;
  return (g) => {
    let choice = 'w';
    const move = (c) => {
      choice = String(c);
      return null;
    };
    run(src, (line) => printed && printed.length < 40 && printed.push(String(line).slice(0, 200)), { globals: { ...viewOf(g), move }, maxSteps: 200000 });
    return 'lrgcw'.includes(choice) && choice.length === 1 ? choice : 'w';
  };
}

function season(bot, seed, frames) {
  const g = T.newGame(seed);
  while (g.turn < T.TURNS) {
    const cmd = bot(g);
    if (T.act(g, cmd)) T.advance(g, 1);
    if (frames) frames.push({ turn: g.turn, pos: g.pos, carry: g.carry, bank: g.bank, cmd, shells: g.shells.slice(), elev: g.elev.slice(), tide: g.turn < T.TURNS ? g.tides[g.turn] : 0 });
  }
  return { bank: g.bank, swept: g.wipeouts };
}

// Your bot, the planner and cautious on the same beaches.
function trial(src, engine, seeds) {
  const mine = pebbleBot(src, engine);
  const planner = TideBots.makePlanner({ depth: 6 });
  const rows = { yours: [], planner: [], cautious: [] };
  for (let s = 1; s <= seeds; s++) {
    rows.yours.push(season(mine, s).bank);
    rows.planner.push(season(planner, s).bank);
    rows.cautious.push(season(TideBots.cautious, s).bank);
  }
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const wins = rows.yours.filter((v, i) => v > rows.planner[i]).length;
  return { mean: { yours: mean(rows.yours), planner: mean(rows.planner), cautious: mean(rows.cautious) }, wins, seeds, rows };
}

// play.html's challenge link: your bot's season on that beach becomes the ghost.
// play.html replays the moves the way season() plays them (a refused move waits).
function raceLink(src, engine, seed) {
  const frames = [];
  season(pebbleBot(src, engine), seed, frames);
  return `play.html#seed=${seed}&rival=${frames.map((f) => f.cmd).join('')}&by=${encodeURIComponent('your Pebble bot')}`;
}

const MAX_SEED = 42949672; // as play.html
const seedOf = (v) => Math.max(0, Math.min(MAX_SEED, Math.floor(Number(v) || 0)));
const beachesOf = (v) => Math.max(1, Math.min(200, Math.floor(Number(v)) || 30));

// One button press, as plain data in and text out, so it can run in a Worker
// (a slow or runaway bot then cannot freeze the page) or, failing that, here.
function runJob(job) {
  const { kind, src, engine } = job;
  if (kind === 'test') {
    const n = beachesOf(job.seeds);
    const r = trial(src, engine, n);
    return {
      text: [
        `On ${n} beaches (the same ones for every bot), shells banked per season:`,
        `  your bot   ${r.mean.yours.toFixed(2)}`,
        `  planner    ${r.mean.planner.toFixed(2)}   (searches 6 moves ahead)`,
        `  cautious   ${r.mean.cautious.toFixed(2)}   (a few simple rules)`,
        '',
        `Your bot beat the planner on ${r.wins} of ${n} beaches.`,
        `Per beach, yours: ${r.rows.yours.join(' ')}`,
      ].join('\n'),
    };
  }
  if (kind === 'watch') {
    const seed = seedOf(job.seed);
    const printed = [];
    const frames = [];
    const r = season(pebbleBot(src, engine, printed), seed, frames);
    const lines = frames.map((f) => {
      let row = '';
      for (let i = 0; i < T.WIDTH; i++) {
        if (i === f.pos) row += '@';
        else if (i === 0) row += 'H';
        else if (f.elev[i] < f.tide) row += '~';
        else row += f.shells[i] > 0 ? String(Math.min(9, f.shells[i])) : '.';
      }
      return `${String(f.turn).padStart(2)}  ${f.cmd}  ${row}  carry ${f.carry} bank ${f.bank}`;
    });
    return {
      text: [`Beach ${seed}: your bot banked ${r.bank}, swept away ${r.swept} time(s).`, 'turn move beach (H hut, @ your bot, ~ water, digits: shells)', ...lines]
        .concat(printed.length ? ['', 'Your bot printed (the first 40 lines, 200 characters each):', ...printed] : [])
        .join('\n'),
    };
  }
  if (kind === 'all') {
    const n = beachesOf(job.seeds);
    const entries = [['your bot', src], ...Object.entries(EXAMPLES)];
    const rows = entries.map(([name, code]) => {
      try {
        const bot = pebbleBot(code, engine);
        let sum = 0;
        for (let seed = 1; seed <= n; seed++) sum += season(bot, seed).bank;
        return { name, mean: sum / n };
      } catch {
        return { name, mean: null };
      }
    });
    const planner = TideBots.makePlanner({ depth: 6 });
    let p = 0;
    for (let seed = 1; seed <= n; seed++) p += season(planner, seed).bank;
    rows.push({ name: 'planner (JavaScript, for reference)', mean: p / n });
    rows.sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1));
    return {
      text: [`Every bot on the same ${n} beaches, shells banked per season:`, ...rows.map((r, i) => `${String(i + 1).padStart(2)}. ${r.name.padEnd(38)} ${r.mean === null ? 'error' : r.mean.toFixed(2)}`)].join('\n'),
    };
  }
  if (kind === 'race') return { href: raceLink(src, engine, seedOf(job.seed)) };
  throw new Error(`unknown job ${kind}`);
}

function describe(e, src) {
  return Pebble.describeError ? Pebble.describeError(e, src) : String((e && e.message) || e);
}

// Inside a Worker: answer jobs from the page.
if (typeof document === 'undefined' && typeof self !== 'undefined' && typeof postMessage === 'function' && typeof module === 'undefined') {
  self.onmessage = (e) => {
    try {
      postMessage({ ok: runJob(e.data) });
    } catch (err) {
      postMessage({ error: describe(err, e.data.src) });
    }
  };
}

function mountLab() {
  const $ = (id) => document.getElementById(id);
  const LAB_SOURCE = document.currentScript ? document.currentScript.textContent : null;
  const LIMIT_S = 20; // a press that takes longer than this is stopped
  const out = (text, cls) => {
    $('out').className = cls || '';
    $('out').textContent = text;
  };
  const KEY = 'tide-ledger:botlab';
  const store = {
    get(k = KEY) {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set(v, k = KEY) {
      try {
        localStorage.setItem(k, v);
      } catch {
        // not kept in private mode
      }
    },
  };
  // A shared bot comes in the link: botlab.html#bot=<the source, base64 of its UTF-8>.
  const fromLink = (() => {
    const m = location.hash && location.hash.match(/^#bot=([A-Za-z0-9_-]{1,40000}={0,2})$/);
    if (!m) return null;
    try {
      const bytes = Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return null;
    }
  })();
  const saved = store.get();
  // A shared bot does not replace yours: your saved bot stays in the list until you edit the shared one.
  const examples = { ...(fromLink && saved && saved !== fromLink ? { 'your saved bot': saved } : {}), ...EXAMPLES };
  $('src').value = fromLink || saved || EXAMPLES.sandpiper;
  if (fromLink && saved && saved !== fromLink) out('This bot came from a link. Your own saved bot is still here: pick "your saved bot" and press Load.');
  $('src').addEventListener('input', () => store.set($('src').value));
  for (const [name] of Object.entries(examples)) {
    const o = document.createElement('option');
    o.value = name;
    o.textContent = name === 'your saved bot' ? name : `${name}.peb`;
    $('example').appendChild(o);
  }
  // show the bot that is in the editor, when it is one of the list
  const shown = Object.keys(examples).find((k) => examples[k] === $('src').value);
  if (shown) $('example').value = shown;
  $('load').addEventListener('click', () => {
    $('src').value = examples[$('example').value];
    store.set($('src').value);
  });

  let busy = null;
  function run(kind, extra) {
    if (busy) return;
    const job = { kind, src: $('src').value, engine: $('engine').value, ...extra };
    const done = (msg) => {
      busy = null;
      if (msg.error) out(`Your bot stopped with an error:\n${msg.error}`, 'err');
      else if (msg.ok.href) location.href = msg.ok.href;
      else out(msg.ok.text);
    };
    let worker = null;
    try {
      if (LAB_SOURCE && typeof Worker === 'function') worker = new Worker(URL.createObjectURL(new Blob([LAB_SOURCE], { type: 'text/javascript' })));
    } catch {
      worker = null; // no Worker here: run on the page instead
    }
    const inline = () => {
      try {
        done({ ok: runJob(job) });
      } catch (e) {
        done({ error: describe(e, job.src) });
      }
    };
    if (!worker) return inline();
    out('Playing...');
    const timer = setTimeout(() => {
      worker.terminate();
      done({ error: `It took longer than ${LIMIT_S} seconds, so it was stopped. Is there a loop that never ends, or a very large list?` });
    }, LIMIT_S * 1000);
    busy = worker;
    worker.onmessage = (e) => {
      clearTimeout(timer);
      worker.terminate();
      done(e.data);
    };
    worker.onerror = (e) => {
      // Bot errors come back as messages; this means the Worker itself could
      // not run (some browsers refuse one on a page opened from a file), so play here.
      if (e && e.preventDefault) e.preventDefault();
      clearTimeout(timer);
      worker.terminate();
      inline();
    };
    worker.postMessage(job);
  }

  // Pebble's own checker (agent-3's lint), told which names the game provides.
  $('check').addEventListener('click', () => {
    if (!Pebble.check) return out('This Pebble has no checker.');
    const host = '# host: pos carry bank turn turns tide worst forecast shells elev capacity move\n';
    try {
      const issues = Pebble.check(host + $('src').value).map((i) => `line ${i.line - 1}: ${i.level}: ${i.msg}`);
      out(issues.length ? `Pebble's checker says:\n${issues.join('\n')}` : "Pebble's checker finds nothing wrong.", issues.some((x) => / error: /.test(x)) ? 'err' : '');
    } catch (e) {
      out(`Your bot does not parse:\n${describe(e, $('src').value)}`, 'err');
    }
  });
  $('test').addEventListener('click', () => run('test', { seeds: $('seeds').value }));
  $('watchbtn').addEventListener('click', () => run('watch', { seed: $('watchseed').value }));
  $('all').addEventListener('click', () => run('all', { seeds: $('seeds').value }));
  $('play').addEventListener('click', () => run('race', { seed: $('watchseed').value }));

  $('share').addEventListener('click', () => {
    const bytes = new TextEncoder().encode($('src').value);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const code = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_');
    const link = `${String(location.href || '').split('#')[0]}#bot=${code}`;
    out(`A link that opens this page with your bot in it:\n${link}`);
    try {
      navigator.clipboard.writeText(link).then(() => ($('share').textContent = 'Link copied'));
    } catch {
      // the link is shown above to copy by hand
    }
  });
}

if (typeof document !== 'undefined' && document.getElementById) mountLab();
if (typeof module !== 'undefined' && module.exports) module.exports = { pebbleBot, trial, season, viewOf, raceLink, runJob };
