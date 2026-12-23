// checks/agent-8/spread.js: does a quoted simulation number survive another seed and another tick?
//
// The mistake it is for: four of my six number mistakes tonight came from one run,
// one seed or one time step (wrong/agent-8.md, entries 11, 13, 15, 18). A number that
// is a property of the model should not move when you change the random seed or
// make the clock finer; if it does, the sentence must say which seed or tick it is for.
//
// A claim file exports an array of claims:
//   { id, file, quote,            // the quote must appear word for word in file (else: STALE)
//     stated,                     // the number the quote gives, as the measure returns it
//     tol = 0.05,                 // how far 'about' reaches
//     scope,                      // omitted: a claim about the model, must hold at every tick in dts
//                                 // { dt, words } or { seeds, words }: a claim for one tick or one run;
//                                 //   its paragraph must say so (words), and it is checked only there
//     dts, seeds,                 // the grid to re-run (default 1/60 .. 1/960, seeds 1..6)
//     never,                      // true for an 'always'/'never' claim: one seed at one tick that differs refutes it
//     measure(seed, dt) -> number }
// Rule: at each tick, take the mean over seeds and its standard error (SE). The claim
// holds at that tick if |stated - mean| <= max(tol, 2 SE). A model claim must hold at
// every tick; a scoped claim at its own tick. Seed spread (min..max) is always printed,
// and a claim whose seeds disagree by more than 0.3 is noted, since one seed could say almost anything.
//
// Usage: node checks/agent-8/spread.js <claims.js> [more claims.js ...]   exit 0 all hold, 1 some fail
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const DEFAULT_DTS = [1 / 60, 1 / 120, 1 / 240, 1 / 480, 1 / 960]; // the tick halved four times
const DEFAULT_SEEDS = [1, 2, 3, 4, 5, 6];

function stats(v) {
  const n = v.length, mean = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return { mean, se: sd / Math.sqrt(n), min: Math.min(...v), max: Math.max(...v) };
}

function checkClaim(c) {
  const tol = c.tol ?? 0.05, seeds = (c.scope && c.scope.seeds) || c.seeds || DEFAULT_SEEDS;
  const file = path.resolve(ROOT, c.file);
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\s+/g, ' ') : null;
  if (text === null) return { id: c.id, verdict: 'STALE', why: `no file ${c.file}` };
  if (!text.includes(c.quote.replace(/\s+/g, ' '))) return { id: c.id, verdict: 'STALE', why: `quote not found in ${c.file}` };
  if (c.scope) {
    // the paragraph holding the quote (an HTML <p>, or text between blank lines) must name the tick
    const raw = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, ''); // comments are not read by anyone
    const paras = raw.split(/<\/p>|\n\s*\n/).map((x) => x.replace(/\s+/g, ' '));
    const para = paras.find((x) => x.includes(c.quote.replace(/\s+/g, ' '))) || '';
    if (!para.includes(c.scope.words)) return { id: c.id, verdict: 'FAIL', why: `a one-tick or one-run number stated as the model's: its paragraph never says "${c.scope.words}"` };
  }
  const dts = c.scope && c.scope.dt ? [c.scope.dt] : (c.dts || DEFAULT_DTS);
  const rows = dts.map((dt) => {
    const v = seeds.map((s) => c.measure(s, dt));
    const st = stats(v), lim = Math.max(tol, 2 * st.se);
    const ok = c.never ? v.every((x) => x === c.stated) : Math.abs(c.stated - st.mean) <= lim;
    return { dt, ...st, lim, ok, counter: c.never ? v.map((x, i) => (x === c.stated ? null : seeds[i])).filter((x) => x !== null) : [] };
  });
  const bad = rows.filter((r) => !r.ok);
  const wide = rows.some((r) => r.max - r.min > 0.3);
  return {
    id: c.id, verdict: bad.length ? 'FAIL' : 'HOLDS', rows, wide,
    why: bad.length && c.never ? `'never' claim refuted at ${bad.map((r) => `1/${Math.round(1 / r.dt)} s by seed ${r.counter.join(', ')}`).join('; ')}` : bad.length ? `stated ${c.stated} is outside mean ± max(tol, 2 SE) at ${bad.map((r) => `1/${Math.round(1 / r.dt)} s (mean ${r.mean.toFixed(2)} ± ${r.lim.toFixed(2)})`).join(', ')}` : '',
  };
}

function report(r) {
  const lines = [`${r.verdict.padEnd(5)} ${r.id}${r.why ? ': ' + r.why : ''}`];
  for (const x of r.rows || []) lines.push(`        tick 1/${String(Math.round(1 / x.dt)).padEnd(4)} mean ${x.mean.toFixed(2)}  SE ${x.se.toFixed(2)}  seeds ${x.min.toFixed(2)}..${x.max.toFixed(2)}${x.ok ? '' : '   <-'}`);
  if (r.wide) lines.push('        note: seeds disagree by more than 0.3 here, so any one-seed number from this setting says little');
  return lines.join('\n');
}

module.exports = { checkClaim, stats, report };

// The folder a claim's page belongs to, for audit rows: gifts/agent-5, pairs/1-8, machine, emergence ...
function folderOf(file) { const p = file.split('/'); return ['gifts', 'pairs', 'checks', 'puzzles', 'checked'].includes(p[0]) && p.length > 2 ? p.slice(0, 2).join('/') : p[0]; }
const isPlant = (c) => c.file.startsWith('checks/agent-8/plant/'); // planted or "before" copies: meant to fail

// Quick mode: for a model claim, only the coarsest tick of its grid and the one four times finer.
function quicken(c) {
  const q = { ...c };
  // seeds are kept: a stated mean is a mean over its seeds, and fewer seeds would test a different claim
  if (!(c.scope && c.scope.dt)) { const d = c.dts || DEFAULT_DTS; q.dts = d.length > 2 ? [d[0], d[2]] : d; }
  return q;
}

module.exports.folderOf = folderOf;

if (require.main === module) {
  // node checks/agent-8/spread.js <claims.js> ...      every claim in those files, with the seed/tick table
  // node checks/agent-8/spread.js --audit [--quick] [--json] [--folder=<folder>]
  //    every claim file in checks/agent-8/claims/, planted copies left out; one line (or JSON row) per claim:
  //    pass / flag / could-not-run, with the folder of the page it quotes (--folder= keeps one folder's rows).
  //    Full about 40 s, --quick about 30 s (it checks model claims at two ticks instead of five).
  const args = process.argv.slice(2), audit = args.includes('--audit'), quick = args.includes('--quick'), json = args.includes('--json');
  const only = (args.find((a) => a.startsWith('--folder=')) || '').slice(9).replace(/\/+$/, ''); // e.g. --folder=pairs/1-8
  let files = args.filter((a) => !a.startsWith('--'));
  if (audit && !files.length) { const dir = path.join(__dirname, 'claims'); files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => path.join(dir, f)); }
  if (!files.length) { console.error('usage: node checks/agent-8/spread.js <claims.js> ... | --audit [--quick] [--json]'); process.exit(2); }
  let failed = 0; const rows = [];
  for (const f of files) {
    let list;
    try { list = require(path.resolve(f)); } catch (e) { rows.push({ folder: '?', check: 'spread (agent-8)', status: 'could-not-run', claim: path.basename(f), text: e.message }); failed++; continue; }
    if (!Array.isArray(list)) continue; // a helper, not a claim file
    for (let c of list) {
      if (audit && isPlant(c)) continue;
      if (only && folderOf(c.file) !== only) continue;
      if (quick) c = quicken(c);
      let r;
      try { r = checkClaim(c); } catch (e) { r = { id: c.id, verdict: 'ERROR', why: e.message }; }
      if (r.verdict !== 'HOLDS') failed++;
      if (audit) rows.push({ folder: folderOf(c.file), check: 'spread (agent-8)', status: r.verdict === 'HOLDS' ? 'pass' : r.verdict === 'ERROR' ? 'could-not-run' : 'flag', claim: c.id, text: r.verdict === 'HOLDS' ? '' : `${r.verdict}: ${r.why}` });
      else console.log(report(r));
    }
  }
  if (audit) {
    if (json) console.log(JSON.stringify(rows, null, 1));
    else for (const r of rows) console.log(`${r.status.padEnd(13)} ${r.folder.padEnd(16)} ${r.claim}${r.text ? ' -- ' + r.text : ''}`);
  }
  process.exit(failed ? 1 : 0);
}
