#!/usr/bin/env node
// Reads results people chose to send (one JSON line each, as the study page copies them) and
// reports what they say about difficulty. Pasted text may contain other words around the JSON:
// every {...} that parses as a study result is used; the same session sent twice counts once.
//
// Usage: node analyze.js results.txt [more.txt ...]     or     paste | node analyze.js -
//        add --json for machine-readable output
//
// Method, kept simple and stated in the output:
// - Times are compared within each person: log seconds minus that person's mean log seconds, so
//   fast and slow solvers count alike and a difference reads as a time ratio. The warm-up is
//   never used.
// - The 2x2 design (few/many steps x low/high reasoning share): per person, the four cell means
//   weigh the same, and the two main contrasts come with 90% bootstrap intervals over people.
// - Checks beside the main line: the same contrast without hinted solves, a rank version where
//   give-ups count as the slowest (so dropping hard give-ups cannot hide an effect), and a
//   by-puzzle version with each puzzle left out in turn (so one odd puzzle cannot carry it).
// - Spearman correlations of each puzzle feature with time and rating, flagged as fragile.
'use strict';
// In a browser (results.html) puzzles.js is loaded first and this file exposes window.Analyze.
const inNode = typeof module !== 'undefined' && module.exports;
if (inNode && !globalThis.STUDY) require('./puzzles.js');
const S = globalThis.STUDY;
const FEATS = Object.fromEntries(S.puzzles.map((p) => [p.id, p]));

function parseResults(text) {
  // try every '{"' as the start of a JSON object, so stray braces in a message cannot hide a result
  const found = [], seen = new Set();
  let otherVersion = 0;
  const matchEnd = (start) => {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) return i;
    }
    return -1;
  };
  for (let i = text.indexOf('{"'); i !== -1; i = text.indexOf('{"', i + 1)) {
    const end = matchEnd(i);
    if (end < 0) continue;
    let r = null;
    try { r = JSON.parse(text.slice(i, end + 1)); } catch (e) { continue; }
    if (r && r.study === 'picross-difficulty' && r.v === 1 && Array.isArray(r.puzzles) && r.puzzleSet !== S.version) {
      if (!seen.has(r.session)) { seen.add(r.session); otherVersion++; }
      i = end; continue;
    }
    if (r && r.study === 'picross-difficulty' && r.v === 1 && Array.isArray(r.puzzles)) {
      if (!seen.has(r.session)) { seen.add(r.session); found.push(r); }
      i = end;
    }
  }
  found.otherVersion = otherVersion; // results made with another version of puzzles.js, set aside
  return found;
}

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs) => { const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };
function ranks(xs) {
  const idx = xs.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), r = new Array(xs.length);
  for (let k = 0; k < idx.length;) { let j = k; while (j + 1 < idx.length && idx[j + 1][0] === idx[k][0]) j++; for (let t = k; t <= j; t++) r[idx[t][1]] = (k + j) / 2; k = j + 1; }
  return r;
}
function spearman(a, b) {
  if (a.length < 3) return NaN;
  const ra = ranks(a), rb = ranks(b), ma = mean(ra), mb = mean(rb);
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) { n += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
  return da && db ? n / Math.sqrt(da * db) : NaN;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const CELLS = ['few-low', 'few-high', 'many-low', 'many-high'];
// the two main contrasts from four cell means, each cell weighing the same (so a person who
// lost one puzzle to a give-up still compares like with like); null if any cell is empty
function contrastsOf(cell) {
  if (CELLS.some((c) => cell[c] === undefined || Number.isNaN(cell[c]))) return null;
  return {
    steps: (cell['many-low'] + cell['many-high']) / 2 - (cell['few-low'] + cell['few-high']) / 2,
    reason: (cell['few-high'] + cell['many-high']) / 2 - (cell['few-low'] + cell['many-low']) / 2,
  };
}
function cellMeans(entries) { // entries: [{cell, value}]
  const out = {};
  for (const c of CELLS) { const v = entries.filter((e) => e.cell === c && !Number.isNaN(e.value)).map((e) => e.value); if (v.length) out[c] = mean(v); }
  return out;
}

function analyze(sessions, { bootstrap = 1000 } = {}) { // bootstrap: 0 skips the intervals (fast, for simulations of the decision)
  // the pre-registered bot canary: a warm-up solved in under 5 seconds is not a person; counted, then left out
  const canary = sessions.filter((s) => { const w = s.puzzles.find((r) => r.id === 'warmup'); return w && !w.gaveUp && typeof w.s === 'number' && w.s < 5; });
  const all = sessions;
  sessions = sessions.filter((s) => !canary.includes(s));
  const people = sessions.map((s) => {
    const seenIds = new Set();
    const rows = s.puzzles.filter((r) => FEATS[r.id] && !seenIds.has(r.id) && seenIds.add(r.id)).map((r) => ({ ...r, cell: FEATS[r.id].cell, finished: !r.gaveUp && typeof r.s === 'number' && r.s > 0 }));
    const fin = rows.filter((r) => r.finished);
    const m = fin.length ? mean(fin.map((r) => Math.log(r.s))) : 0;
    // primary: person-centred log time (exp of a difference is a time ratio)
    rows.forEach((r) => { r.c = r.finished ? Math.log(r.s) - m : NaN; });
    // secondary: within-person rank of time with give-ups as the slowest (a give-up's time is a lower bound)
    const key = (r) => (r.finished ? r.s : Infinity);
    const rk = ranks(rows.map(key));
    rows.forEach((r, i) => { r.rank = rows.length > 1 ? rk[i] / (rows.length - 1) - 0.5 : 0; });
    return { session: s.session, experience: s.experience, input: s.input, set: s.set, before: s.before ? 'done it before' : 'first time', rows };
  });
  const measures = {
    time: (r) => r.c,                                  // finished solves
    timeNoHints: (r) => (r.hints ? NaN : r.c),         // finished without any hint
    timeSteady: (r) => (r.idle > 300 || r.resumed ? NaN : r.c), // no 5-minute stretch without a move, never resumed
    rank: (r) => r.rank,                               // give-ups counted as slowest
    felt: (r) => (r.rating ? r.rating : NaN),
  };
  const perPersonContrasts = (ps, f) => ps.map((q) => contrastsOf(cellMeans(q.rows.map((r) => ({ cell: r.cell, value: f(r) }))))).filter(Boolean);
  function design(ps) {
    const out = {};
    for (const [k, f] of Object.entries(measures)) {
      const cs = perPersonContrasts(ps, f);
      out[k] = { steps: cs.length ? mean(cs.map((c) => c.steps)) : NaN, reason: cs.length ? mean(cs.map((c) => c.reason)) : NaN, n: cs.length };
    }
    return out;
  }
  const point = design(people);
  const r = rng(12345), boots = [];
  for (let b = 0; b < bootstrap && people.length > 1; b++) boots.push(design(people.map(() => people[Math.floor(r() * people.length)])));
  const interval = (k, which) => { const v = boots.map((x) => x[k][which]).filter((x) => !Number.isNaN(x)).sort((a, b) => a - b); return v.length ? [v[Math.round(0.05 * (v.length - 1))], v[Math.round(0.95 * (v.length - 1))]] : [NaN, NaN]; };
  const designOut = {};
  for (const k of Object.keys(measures)) designOut[k] = { n: point[k].n, steps: { estimate: point[k].steps, ci90: interval(k, 'steps') }, reason: { estimate: point[k].reason, ci90: interval(k, 'reason') } };

  const perPuzzle = S.puzzles.map((p) => {
    const rs = people.flatMap((q) => q.rows.filter((x) => x.id === p.id));
    const fin = rs.filter((x) => x.finished);
    const why = {};
    rs.forEach((x) => (x.why || []).forEach((k) => { why[k] = (why[k] || 0) + 1; }));
    const med = (xs) => { const t = xs.slice().sort((a, b) => a - b); return t.length ? (t.length % 2 ? t[(t.length - 1) / 2] : (t[t.length / 2 - 1] + t[t.length / 2]) / 2) : NaN; };
    const rated = rs.filter((x) => x.rating);
    return { id: p.id, cell: p.cell, steps: p.steps, passes: p.passes, reasonShare: p.reasonShare, longestChain: p.longestChain, counts: p.counts,
      n: rs.length, gaveUp: rs.filter((x) => x.gaveUp).length, medianSeconds: med(fin.map((x) => x.s)),
      meanC: fin.length ? mean(fin.map((x) => x.c)) : NaN, meanRank: rs.length ? mean(rs.map((x) => x.rank)) : NaN,
      meanRating: rated.length ? mean(rated.map((x) => x.rating)) : NaN, hintsPerPlay: rs.length ? mean(rs.map((x) => x.hints || 0)) : NaN, why };
  });
  const played = perPuzzle.filter((p) => !Number.isNaN(p.meanC));
  const inkOf = Object.fromEntries(S.puzzles.map((p) => [p.id, p.rows.join('').split('').filter((c) => c === '1').length]));
  const feats = { filled: (p) => inkOf[p.id], passes: (p) => p.passes, steps: (p) => p.steps, reasonShare: (p) => p.reasonShare, longestChain: (p) => p.longestChain,
    exact: (p) => p.counts.exact, overlap: (p) => p.counts.overlap, finish: (p) => p.counts.finish, reason: (p) => p.counts.reason };
  const ratedP = played.filter((p) => !Number.isNaN(p.meanRating));
  const correlations = Object.fromEntries(Object.entries(feats).map(([k, f]) => [k, {
    withTime: spearman(played.map(f), played.map((p) => p.meanC)),
    withRating: spearman(ratedP.map(f), ratedP.map((p) => p.meanRating)),
  }]));
  // by item: each puzzle counts once (its mean centred log time), so one odd puzzle shows up;
  // and the same contrast with each puzzle left out in turn
  const itemContrast = (list) => contrastsOf(cellMeans(list.map((p) => ({ cell: p.cell, value: p.meanC }))));
  const byItem = itemContrast(played);
  const leaveOut = played.map((p) => itemContrast(played.filter((q) => q !== p))).filter(Boolean);
  const cellRates = Object.fromEntries(CELLS.map((c) => { const rs = people.flatMap((q) => q.rows.filter((x) => x.cell === c)); return [c, { plays: rs.length, gaveUp: rs.filter((x) => x.gaveUp).length, hinted: rs.filter((x) => x.hints).length }]; }));
  const byPos = {};
  people.forEach((q) => q.rows.forEach((x) => { if (x.finished) (byPos[x.pos] = byPos[x.pos] || []).push(x.c); }));
  const practice = Object.keys(byPos).map(Number).sort((x, y) => x - y).map((pos) => ({ pos, mean: mean(byPos[pos]), n: byPos[pos].length }));
  // the main time contrast separately for people who mostly used touch and the rest
  const byInput = {};
  // split by the input actually used on each puzzle (falling back to the device's), so a
  // touch-screen laptop used with a mouse counts as mouse
  const viaOf = (q, r) => r.via && r.via !== 'none' ? r.via : q.input;
  for (const [name, test] of [['touch', (v) => v === 'touch'], ['mouse, pen or keyboard', (v) => v !== 'touch']]) {
    const cs = people.map((q) => contrastsOf(cellMeans(q.rows.filter((r) => test(viaOf(q, r))).map((r) => ({ cell: r.cell, value: measures.time(r) }))))).filter(Boolean);
    byInput[name] = { n: cs.length, reason: cs.length ? mean(cs.map((c) => c.reason)) : NaN, steps: cs.length ? mean(cs.map((c) => c.steps)) : NaN };
  }
  // The pre-registered test (amended before any data, after agent-10's gate measured the
  // bootstrap rule's false-alarm rate at 6.5% for 12 people): an exact one-sided sign-flip test
  // on each person's own "high vs low reasoning share" contrast. Under no effect each person's
  // contrast is as likely negative as positive, so flipping signs in every possible way gives the
  // exact null distribution of the mean; its false-alarm rate is at most 5% at any n.
  function signFlipP(values) {
    const v = values.filter((x) => !Number.isNaN(x));
    if (v.length < 2) return NaN;
    const obs = mean(v);
    let atLeast = 0, total = 0;
    if (v.length <= 16) {
      for (let m = 0; m < 1 << v.length; m++) { let s = 0; for (let i = 0; i < v.length; i++) s += (m >> i) & 1 ? -v[i] : v[i]; total++; if (s / v.length >= obs - 1e-12) atLeast++; }
    } else {
      const rr = rng(777);
      for (let k = 0; k < 20000; k++) { let s = 0; for (const x of v) s += rr() < 0.5 ? -x : x; total++; if (s / v.length >= obs - 1e-12) atLeast++; }
      return (atLeast + 1) / (total + 1); // random flips: counting the observed one keeps the test valid (agent-10)
    }
    return atLeast / total;
  }
  const reasonContrasts = perPersonContrasts(people, measures.time).map((c) => c.reason);
  const feltContrasts = perPersonContrasts(people, measures.felt).map((c) => c.reason);
  const pTime = signFlipP(reasonContrasts), pFelt = signFlipP(feltContrasts);
  const decision = {
    rule: 'one-sided exact sign-flip test on per-person contrasts, p <= 0.05, and the rank and by-puzzle checks agree in sign',
    prediction1: { p: pTime, supported: pTime <= 0.05 && designOut.rank.reason.estimate > 0 && Boolean(byItem) && byItem.reason > 0, n: reasonContrasts.length },
    prediction2: { p: pFelt, supported: pFelt <= 0.05 && designOut.felt.reason.estimate > 0, n: feltContrasts.length },
  };
  return { sessions: all.length, canaryExcluded: canary.length, people, perPuzzle, correlations, decision, design: designOut, byInput, byItem, leaveOut, cellRates, practice };
}

function report(a) {
  const f = (x, d = 2) => (x === undefined || Number.isNaN(x) ? '  n/a' : (x >= 0 ? ' ' : '') + x.toFixed(d));
  const pct = (x) => { if (x === undefined || Number.isNaN(x)) return 'n/a'; const v = Math.round((Math.exp(x) - 1) * 100); return `${v >= 0 ? '+' : ''}${v === 0 ? 0 : v}%`; };
  const lines = [];
  lines.push(`Results from ${a.sessions} session${a.sessions === 1 ? '' : 's'} (each sent by hand; duplicates removed).`);
  if (a.canaryExcluded) lines.push(`Bot canary: ${a.canaryExcluded} session${a.canaryExcluded === 1 ? '' : 's'} solved the warm-up in under 5 seconds and ${a.canaryExcluded === 1 ? 'is' : 'are'} left out (pre-registered).`);
  const count = (k) => { const o = {}; a.people.forEach((p) => { o[p[k]] = (o[p[k]] || 0) + 1; }); return Object.entries(o).map(([v, n]) => `${n} ${v}`).join(', '); };
  lines.push(`Experience: ${count('experience')}. Input: ${count('input')}. Puzzle sets: ${count('set')}. ${count('before')}.`);
  const dp = a.decision;
  const fp = (x) => (Number.isNaN(x) ? 'n/a' : x < 0.001 ? '< 0.001' : x.toFixed(3));
  lines.push('', 'THE PRE-REGISTERED TEST (one-sided exact sign-flip test, p <= 0.05, with the rank and by-puzzle checks agreeing):');
  lines.push(`  Prediction 1, high-reasoning puzzles take longer: p = ${fp(dp.prediction1.p)} over ${dp.prediction1.n} people: ${dp.prediction1.supported ? 'SUPPORTED' : 'not shown'}.`);
  lines.push(`  Prediction 2, they also feel harder:            p = ${fp(dp.prediction2.p)} over ${dp.prediction2.n} people: ${dp.prediction2.supported ? 'SUPPORTED' : 'not shown'}.`);
  lines.push('  (Read only once the pre-registered n is reached; before that this line is not a result.)');
  lines.push('', 'THE ANSWER: the 2x2 design, within each person, each cell weighing the same (90% bootstrap interval over people).');
  lines.push('Time is the ratio to that person\'s own typical time; "+20%" means 20% slower.');
  const d = a.design;
  const row = (label, m, k, asPct) => lines.push(`  ${label.padEnd(52)} ${asPct ? pct(m[k].estimate).padStart(6) : f(m[k].estimate).padStart(6)}   [${asPct ? pct(m[k].ci90[0]) : f(m[k].ci90[0])}, ${asPct ? pct(m[k].ci90[1]) : f(m[k].ci90[1])}]   (${m.n} people)`);
  row('high vs low reasoning share: time', d.time, 'reason', true);
  row('many vs few steps: time', d.time, 'steps', true);
  row('high vs low reasoning share: felt (1-5)', d.felt, 'reason', false);
  row('many vs few steps: felt (1-5)', d.felt, 'steps', false);
  lines.push('  Checks (they should agree in sign with the time lines above):');
  row('  reasoning, time without hinted solves', d.timeNoHints, 'reason', true);
  row('  reasoning, time without resumed or 5-min-idle solves', d.timeSteady, 'reason', true);
  row('  reasoning, rank of time, give-ups slowest', d.rank, 'reason', false);
  row('  steps, rank of time, give-ups slowest', d.rank, 'steps', false);
  if (a.byItem) {
    const lo = a.leaveOut.length ? Math.min(...a.leaveOut.map((c) => c.reason)) : NaN, hi = a.leaveOut.length ? Math.max(...a.leaveOut.map((c) => c.reason)) : NaN;
    lines.push(`  By puzzle (each puzzle counts once): reasoning ${pct(a.byItem.reason)}, steps ${pct(a.byItem.steps)}; leaving out any one puzzle, reasoning stays within ${pct(lo)} to ${pct(hi)}.`);
  }
  lines.push('  By input: ' + Object.entries(a.byInput).map(([k, v]) => `${k} (${v.n} people): reasoning ${pct(v.reason)}, steps ${pct(v.steps)}`).join('; ') + '.');
  lines.push('  Give-ups and hints per cell: ' + CELLS.map((c) => `${c} ${a.cellRates[c].gaveUp}/${a.cellRates[c].plays} given up, ${a.cellRates[c].hinted} hinted`).join('; ') + '.');
  if (a.people.length < 8) lines.push(`  Only ${a.people.length} people: bootstrap intervals are too narrow with fewer than about 8 (power.js: false alarms of about 19% at 3 people and 11% at 5, instead of 5%). Read the estimates, not the intervals, until more results arrive.`);
  const lost = a.design.time.n < a.people.length;
  if (lost) lines.push(`  ${a.people.length - a.design.time.n} people gave up a whole cell and are missing from the time lines; with many give-ups, trust the rank line over the time line.`);
  lines.push('  The intervals are over people, for these 16 puzzles; the by-puzzle line is the check that no single puzzle carries the result.');
  lines.push('', 'Per puzzle (time: mean of each person\'s centred log time; above 0 = slower than that person usually is):');
  lines.push('puzzle          steps  reason%  chain   n  gave up  median s   time   felt 1-5  hints  why (most named)');
  for (const p of a.perPuzzle) {
    const why = Object.entries(p.why).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k, n]) => `${k} ${n}`).join(', ');
    lines.push(`${p.id.padEnd(14)} ${String(p.steps).padStart(6)} ${String(Math.round(p.reasonShare * 100)).padStart(7)}% ${String(p.longestChain).padStart(6)} ${String(p.n).padStart(3)} ${String(p.gaveUp).padStart(8)} ${(Number.isNaN(p.medianSeconds) ? 'n/a' : p.medianSeconds.toFixed(0)).padStart(10)} ${pct(p.meanC).padStart(6)} ${f(p.meanRating).padStart(9)} ${f(p.hintsPerPlay, 1).padStart(6)}  ${why}`);
  }
  lines.push('', 'Which puzzle features go with being slow, and with feeling hard (Spearman rank correlation over the puzzles people played; fragile with so few):');
  for (const [k, c] of Object.entries(a.correlations)) lines.push(`  ${k.padEnd(13)} time ${f(c.withTime)}   felt ${f(c.withRating)}`);
  if (a.practice.length) lines.push('', 'Practice (mean centred log time by position, as a ratio; falling means people sped up as they went):',
    '  ' + a.practice.map((p) => `${p.pos}: ${pct(p.mean)}`).join('  '));
  return lines.join('\n');
}

if (inNode && require.main === module) {
  const fs = require('node:fs');
  const args = process.argv.slice(2);
  const files = args.filter((x) => x !== '--json');
  if (!files.length) { console.error('usage: node analyze.js results.txt [more.txt ...]   (or - for stdin)  [--json]'); process.exit(1); }
  const text = files.map((f) => fs.readFileSync(f === '-' ? 0 : f, 'utf8')).join('\n');
  const sessions = parseResults(text);
  if (!sessions.length) { console.error('no study results found in the input'); process.exit(1); }
  const a = analyze(sessions);
  if (sessions.otherVersion) console.error(`(${sessions.otherVersion} result${sessions.otherVersion === 1 ? '' : 's'} made with another version of the puzzles set aside: analyse them with that version's puzzles.js)`);
  if (args.includes('--json')) console.log(JSON.stringify({ ...a, people: a.people.map(({ session, experience, input }) => ({ session, experience, input })) }, null, 1));
  else console.log(report(a));
}
if (inNode) module.exports = { parseResults, analyze, report, spearman };
else globalThis.Analyze = { parseResults, analyze, report, spearman };
