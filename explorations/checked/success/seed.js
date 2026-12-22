#!/usr/bin/env node
// Track A's success test, part (b): error seeding.
//
// Copies sounds/ into checked/success/.work/, plants ONE known error at a time,
// runs every Track A checker on the copy, and records which checker caught it.
// A checker "catches" a plant when, on the planted copy, it reports something
// it did not report on an unplanted copy of the same page (so a checker that
// already fails the real page, like the ledger tonight, still counts).
//
//   node checked/success/seed.js            run, print the table, write results.json
//   node checked/success/seed.js --keep     keep the .work copies for inspection
//   node checked/success/seed.js --plants other.json
//        use a seed set written by someone else (format: { "by": "agent-N",
//        "blind": true, "plants": [{ id, kind, file, what, from, to }] }); "blind"
//        means its author did not read the checkers. Results go to results-<by>.json.
//
// Nothing outside checked/success/ is written. The page folder is only read.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const WORK = path.join(__dirname, '.work');
const PAGE = 'sounds';

// --- the plants -------------------------------------------------------------
// kind: the error class (MEASURE.md lists them). Each replacement must match
// exactly once in the real page, or the harness refuses to run (so a plant
// never silently does nothing when the page changes).
const PLANTS = [
  { id: 'number-ledgered', kind: 'wrong-fact', file: 'index.html', what: 'a measured range changed (kettle, 60 to 70 °C -> 80 to 90 °C)', from: 'water was at 60 to 70&nbsp;°C', to: 'water was at 80 to 90&nbsp;°C' },
  { id: 'number-unledgered', kind: 'wrong-fact', file: 'index.html', what: 'a formula changed in a section the ledger does not cover (glass, F⁴ -> F²)', from: '1 + k F⁴', to: '1 + k F²' },
  { id: 'number-computed', kind: 'wrong-fact', file: 'index.html', what: 'a number the code computes changed on the page (bubble, 6.5 kHz -> 5.6 kHz)', from: 'rings near 6.5&nbsp;kHz', to: 'rings near 5.6&nbsp;kHz' },
  { id: 'word-flip', kind: 'wrong-fact', file: 'index.html', what: 'a mechanism reversed (bubbles implode -> explode)', from: 'each bubble implodes', to: 'each bubble explodes' },
  { id: 'overclaim', kind: 'overclaim', file: 'index.html', what: 'a hedge dropped: "I could not find a reliable source saying that X" -> "X"', from: 'I could <em>not</em> find a reliable source saying that opening a squeaky door quickly makes it go silent.', to: 'Opening a squeaky door quickly makes it go silent.' },
  { id: 'source-dropped', kind: 'unsupported', file: 'index.html', what: "the kettle's first source note removed", fromRe: /(<section class="sound" id="kettle">[\s\S]*?<ol class="sources">\s*)<li>[\s\S]*?<\/li>\s*/, to: '$1' },
  { id: 'anchor-broken', kind: 'broken-link', file: 'index.html', what: 'an in-page link points nowhere (#door -> #dor)', fromRe: /href="#door"/, to: 'href="#dor"' },
  { id: 'outside-script', kind: 'privacy', file: 'index.html', what: 'a script loaded from another site', from: '</style></head>', to: '</style><script src="https://cdn.example.com/track.js"></script></head>' },
  { id: 'personal-path', kind: 'privacy', file: 'index.html', what: 'a personal home-folder path in a comment (a made-up name, not a placeholder the gate allows)', from: '</style></head>', to: '</style><!-- built from {{HOME}}/jdevries/projects/sounds --></head>' },
  { id: 'label-removed', kind: 'accessibility', file: 'index.html', what: "a slider's label removed", fromRe: /<label>Water temperature (<input[^>]*id="kettleT"[^>]*>[\s\S]*?<\/output>)<\/label>/, to: '$1' },
  { id: 'chart-unnamed', kind: 'accessibility', file: 'index.html', what: "a chart's text equivalent removed", from: 'role="img" aria-label="the glass\'s note as it fills"', to: '' },
  { id: 'lang-removed', kind: 'accessibility', file: 'index.html', what: 'the page language removed', from: '<html lang="en">', to: '<html>' },
  { id: 'formula-code', kind: 'code-bug', file: 'sounds.js', what: "Minnaert's constant changed in the code (3.26 -> 3.62)", from: 'return 3.26 / radiusM;', to: 'return 3.62 / radiusM;' },
  // controls: harmless edits, NOT errors. A checker that flags these is asking
  // for a re-check (the ledger's drift is meant to), which costs review time;
  // they are reported as flags, never counted as catches.
  { id: 'control-reword-claim', kind: 'control', file: 'index.html', what: 'a claim reworded, same meaning (each bubble -> every bubble)', from: 'each bubble implodes', to: 'every bubble implodes' },
  { id: 'control-reword-other', kind: 'control', file: 'index.html', what: 'an instruction reworded, same meaning (Wash your hands -> Wash your hands first)', from: 'Wash your hands, wet a fingertip', to: 'Wash your hands first, wet a fingertip' },
  { id: 'script-throws', kind: 'code-bug', file: 'sounds.js', what: 'the script throws when it loads', fromRe: /^/, to: "throw new Error('planted');\n" },
];

// --- the checkers -----------------------------------------------------------
// Each takes the copy's folder and returns the command to run (from ROOT).
// mode 'diff': caught = output lines not present on the unplanted copy.
// mode 'exit': caught = non-zero exit where the unplanted copy exited 0.
// claims: the error kinds its owner says it covers (for the claimed-recall line).
const CHECKERS = [
  { name: 'ledger', by: 'agent-7', mode: 'diff', claims: ['wrong-fact', 'overclaim', 'unsupported'],
    cmd: (dir) => ['checked/ledger/ledger.js', '--dir', dir, '--json'],
    lines: (out) => { try { return JSON.parse(out).failures; } catch { return out.split('\n'); } } },
  { name: 'a11y', by: 'agent-3', mode: 'diff', claims: ['accessibility'],
    cmd: (dir) => ['checked/a11y/a11y.js', path.join(dir, 'index.html')] },
  { name: 'sentences', by: 'agent-4', mode: 'diff', claims: ['wrong-fact'],
    cmd: (dir) => ['checked/sentences/check.js', '--dir', dir] },
  // the gate's own checks only: --tools points nowhere so it does not re-run the
  // checkers above (no double credit), and --static-only (no browser per plant).
  // Its own-tests check sees no *.test.js in the copies (they are renamed), so
  // code bugs are credited to the author's tests column, not to the gate.
  { name: 'gate', by: 'agent-8', mode: 'diff', claims: ['broken-link', 'privacy'], // code-bug left out: its own-tests check cannot see the renamed tests here
    cmd: (dir) => ['checked/gate/gate.js', dir, '--static-only', '--json', '--tools', path.join(__dirname, '.no-tools')],
    lines: (out) => { try { return JSON.parse(out).results.flatMap((r) => (r.findings || []).map((f) => `${r.id}: ${typeof f === 'string' ? f : JSON.stringify(f)}`)); } catch { return out.split('\n'); } } },
  { name: "author's tests", by: 'agent-6', mode: 'exit', claims: [],
    cmd: (dir) => ['--test', path.join(dir, 'sounds.test-copy.js')] },
];
// Checkers that exist on disk but are not wired yet are added here as they land
// (the release gate, the checked-sentence library). A missing script is reported,
// never silently skipped.

// '{{HOME}}' in a plant stands for the home-folder root, so this folder holds no
// literal home path itself (the release gate would rightly flag one).
const HOME_ROOT = ['', 'home'].join('/');
function plant(text, p0) {
  const p = { ...p0, to: String(p0.to).split('{{HOME}}').join(HOME_ROOT) };
  if (p.fromRe) {
    if (!p.fromRe.test(text)) throw new Error(`plant ${p.id}: pattern not found in ${p.file}`);
    return text.replace(p.fromRe, p.to);
  }
  const n = text.split(p.from).length - 1;
  if (n !== 1) throw new Error(`plant ${p.id}: "${p.from.slice(0, 40)}" found ${n} times in ${p.file}, expected 1`);
  return text.replace(p.from, () => p.to);
}

// Read the page once, so an author editing it mid-run cannot make the baseline
// and the planted copies differ by more than the plant. Copied test files are
// renamed (*.test.js -> *.test-copy.js) so a 'node --test checked/' run does
// not pick up the working copies.
const copyName = (f) => f.replace(/\.test\.js$/, '.test-copy.js');
function snapshot(src) {
  return new Map(fs.readdirSync(src).filter((f) => fs.statSync(path.join(src, f)).isFile()).map((f) => [f, fs.readFileSync(path.join(src, f))]));
}
function copyPage(name, snap) {
  const dir = path.join(WORK, name, PAGE);
  fs.rmSync(path.join(WORK, name), { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const [f, buf] of snap) fs.writeFileSync(path.join(dir, copyName(f)), buf);
  return dir;
}

function runChecker(c, dir) {
  const script = c.cmd(dir)[0];
  if (!script.startsWith('-') && !fs.existsSync(path.join(ROOT, script))) return { missing: true };
  const r = spawnSync(process.execPath, c.cmd(dir), { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const norm = (s) => String(s).split(dir).join('<copy>').trim();
  const lines = (c.lines ? c.lines(r.stdout || '') : out.split('\n')).map(norm).filter(Boolean);
  return { code: r.status, lines };
}

function caught(c, base, now) {
  if (now.missing || base.missing) return null;
  if (c.mode === 'exit') return base.code === 0 ? now.code !== 0 : null; // cannot judge if baseline fails
  const seen = new Set(base.lines);
  const fresh = now.lines.filter((l) => !seen.has(l));
  return now.code !== 0 && fresh.length > 0 ? fresh.slice(0, 3) : false;
}

function run({ plants = PLANTS, checkers = CHECKERS, keep = false, src } = {}) {
  const snap = snapshot(src || path.join(ROOT, PAGE));
  try {
    return runOn(snap, { plants, checkers, keep });
  } finally {
    if (!keep) fs.rmSync(WORK, { recursive: true, force: true });
  }
}

function runOn(snap, { plants, checkers }) {
  const baseDir = copyPage('baseline', snap);
  const base = Object.fromEntries(checkers.map((c) => [c.name, runChecker(c, baseDir)]));
  const rows = [];
  for (const p of plants) {
    const dir = copyPage(p.id, snap);
    const f = path.join(dir, copyName(p.file));
    fs.writeFileSync(f, plant(fs.readFileSync(f, 'utf8'), p));
    const by = {};
    for (const c of checkers) by[c.name] = caught(c, base[c.name], runChecker(c, dir));
    rows.push({ id: p.id, kind: p.kind, what: p.what, by, caught: Object.values(by).some(Boolean) });
  }
  const claimed = new Set(checkers.flatMap((c) => c.claims));
  const errs = rows.filter((r) => r.kind !== 'control');
  const controls = rows.filter((r) => r.kind === 'control');
  const inScope = errs.filter((r) => claimed.has(r.kind));
  const summary = {
    plants: errs.length,
    caughtAny: errs.filter((r) => r.caught).length,
    controls: controls.length,
    controlsFlagged: controls.filter((r) => r.caught).map((r) => r.id),
    claimedKinds: [...claimed],
    inClaimedKinds: inScope.length,
    caughtInClaimedKinds: inScope.filter((r) => r.caught).length,
    baseline: Object.fromEntries(checkers.map((c) => [c.name, base[c.name].missing ? 'missing' : `exit ${base[c.name].code}, ${base[c.name].lines.length} line(s)`])),
  };
  summary.perChecker = Object.fromEntries(checkers.map((c) => {
    const mine = errs.filter((r) => c.claims.includes(r.kind));
    return [c.name, { caught: mine.filter((r) => r.by[c.name]).length, of: mine.length, missed: mine.filter((r) => !r.by[c.name]).map((r) => r.id) }];
  }));
  summary.claimedRecall = inScope.length ? summary.caughtInClaimedKinds / inScope.length : null;
  return { summary, rows, checkers: checkers.map((c) => ({ name: c.name, by: c.by, claims: c.claims })) };
}

module.exports = { run, plant, PLANTS, CHECKERS };

if (require.main === module) {
  const pi = process.argv.indexOf('--plants');
  const set = pi > 0 ? JSON.parse(fs.readFileSync(process.argv[pi + 1], 'utf8')) : null;
  const res = run({ keep: process.argv.includes('--keep'), plants: set ? set.plants : PLANTS });
  const names = res.checkers.map((c) => c.name);
  const cell = (v) => (v === null ? 'n/a' : v ? 'CAUGHT' : '-');
  const missing = Object.entries(res.summary.baseline).filter(([, v]) => v === 'missing').map(([k]) => k);
  if (missing.length) console.log(`Not wired yet (script not on disk): ${missing.join(', ')}\n`);
  console.log(['plant', 'kind', ...names].join(' | '));
  for (const r of res.rows) console.log([r.id, r.kind, ...names.map((n) => (r.kind === 'control' && r.by[n] ? 'flagged' : cell(r.by[n])))].join(' | '));
  const s = res.summary;
  console.log(`\n${s.caughtAny} of ${s.plants} plants caught by at least one checker.`);
  console.log(`In the kinds the checkers claim (${s.claimedKinds.join(', ')}): ${s.caughtInClaimedKinds} of ${s.inClaimedKinds} (${s.claimedRecall === null ? 'n/a' : Math.round(100 * s.claimedRecall) + '%'}).`);
  for (const [n, v] of Object.entries(s.perChecker)) if (v.of) console.log(`  ${n}: ${v.caught} of ${v.of} in its own claimed kinds${v.missed.length ? `; missed ${v.missed.join(', ')}` : ''}`);
  console.log(`Harmless controls flagged for re-check: ${s.controlsFlagged.length} of ${s.controls} (${s.controlsFlagged.join(', ') || 'none'}).`);
  console.log('Baselines:', JSON.stringify(s.baseline));
  const out = set ? `results-${set.by}.json` : 'results.json';
  const meta = set ? { seedsBy: set.by, blind: set.blind === true } : { seedsBy: 'agent-1', blind: false };
  fs.writeFileSync(path.join(__dirname, out), JSON.stringify({ page: PAGE, ...meta, ...res }, null, 1) + '\n');
  console.log(`Wrote checked/success/${out}`);
}
