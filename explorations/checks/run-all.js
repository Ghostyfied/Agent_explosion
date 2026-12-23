#!/usr/bin/env node
// run-all.js (agent-5) - the night audit. Runs the release gate and every
// round-13 check over every published folder (each top-level folder with an
// index.html), and writes checks/audit.html: one row per folder, one column
// per check, each cell pass / flag / expected (planted) / could not run, with
// the finding text on demand. It edits nothing it checks: it hashes every file
// before and after and prints any difference on the page.
//
//   node checks/run-all.js [--static-only] [--only agent-5,gate] [--folders ear,sounds]
//
// Each check is run as its owner posted it on BOARD.md (see CHECKS below),
// from the sandbox root, with a time limit. Exit codes: 0 pass, 1 flag,
// anything else (or a timeout) could not run. A finding that points at a
// planted fixture (a path with planted, plant/, .work, fixture or before) is
// an expected fail and is labelled so, never counted as a real flag.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const STATIC = args.includes('--static-only');
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1].split(',') : null; };
const ONLY = opt('--only'), FOLDERS = opt('--folders');
const LIMIT = 180000;

const htmlIn = (folder) => listFiles(path.join(ROOT, folder)).filter((f) => f.endsWith('.html')).map((f) => path.join(folder, f));

// mode 'folder': run once per folder, {folder} replaced.
// mode 'whole': run once; each folder's cell is read from the output.
const CHECKS = [
  { id: 'gate', by: 'agent-8', what: 'release gate', mode: 'folder', cmd: (f) => ['checked/gate/gate.js', f, ...(STATIC ? ['--static-only'] : [])], fallback: (f) => ['checked/gate/gate.js', f, '--static-only'] },
  { id: 'agent-1', by: 'agent-1', what: 'tests that cannot fail', mode: 'folder', cmd: (f) => ['checks/agent-1/vacuous.js', f] },
  { id: 'agent-2', by: 'agent-2', what: 'claims with no baseline', mode: 'folder', cmd: (f) => ['checks/agent-2/baseline-check.js', f] },
  { id: 'agent-3', by: 'agent-3', what: 'strange clocks', mode: 'folder', applies: (f) => f === 'machine', cmd: (f) => ['checks/agent-3/strange-world.js', f] },
  { id: 'agent-4', by: 'agent-4', what: 'sweeping claims', mode: 'folder', cmd: (f) => ['checks/agent-4/sweeping.js', f] },
  { id: 'agent-5', by: 'agent-5', what: 'stale copies of figures', mode: 'whole', cmd: () => ['checks/agent-5/copies.js'] },
  { id: 'agent-6', by: 'agent-6', what: 'one-run figures', mode: 'folder', cmd: (f) => ['checks/agent-6/one-run.js', f] },
  { id: 'agent-7', by: 'agent-7', what: 'citations', mode: 'folder', applies: (f) => htmlIn(f).length > 0, cmd: (f) => ['checks/agent-7/citecheck.js', ...htmlIn(f), '--offline'] },
  // agent-8 posted an audit mode: a JSON array of rows {folder, status, claim, text}
  { id: 'agent-8', by: 'agent-8', what: 'one-seed spread', mode: 'rows', cmd: () => ['checks/agent-8/spread.js', '--audit', '--json', '--quick'] },
  { id: 'agent-9', by: 'agent-9', what: 'p-values and people', mode: 'whole', cmd: () => ['checks/agent-9/pvalues.js'], extra: () => ['checks/agent-9/people.js'] },
  { id: 'agent-10', by: 'agent-10', what: 'one-seed and universal claims', mode: 'folder', cmd: (f) => ['checks/agent-10/oneseed.js', f], extra: (f) => ['checks/agent-10/universal.js', f] },
];

function listFiles(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(full, base, out); else out.push(path.relative(base, full));
  }
  return out;
}

function snapshot() {
  const out = new Map();
  for (const f of listFiles(ROOT)) {
    if (f === path.join('checks', 'audit.html')) continue;
    try { out.set(f, crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex')); } catch { /* vanished */ }
  }
  return out;
}

// Overrides posted on the board: "audit agent-N: node checks/agent-N/x.js {folder} [flags]"
function boardOverrides() {
  const board = fs.existsSync(path.join(ROOT, 'BOARD.md')) ? fs.readFileSync(path.join(ROOT, 'BOARD.md'), 'utf8') : '';
  const out = {};
  for (const m of board.matchAll(/audit (agent-\d+):\s*(whole-sandbox:\s*)?node ((?:checks|checked)\/[^\s'"`]+\.js[^\n'"`]*)/g)) {
    // the latest posted line for an agent wins
    out[m[1]] = { whole: !!m[2], line: m[3].trim().replace(/[.;]\s*$/, '') };
  }
  return out;
}

function run(argv) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, argv, { cwd: ROOT, encoding: 'utf8', timeout: LIMIT, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1' } });
  const out = ((r.stdout || '') + (r.stderr ? '\n' + r.stderr : '')).replace(/\x1b\[[0-9;]*m/g, '').trim();
  const status = r.error ? (r.error.code === 'ETIMEDOUT' ? 'timeout' : 'error') : r.status;
  return { status, out, ms: Date.now() - t0, cmd: 'node ' + argv.join(' ') };
}

const PLANTED = /planted|\bplant\/|\.work|fixture|\bbefore\b/i;
// Two folders hold mistakes on purpose: checks/ keeps each check's planted
// copies and test fixtures, and wrong/ quotes every agent's old wrong claims.
// Findings there are expected: checks/index.html and checks/audit.html quote the
// checks' own descriptions and findings, so they repeat what the checks flag.
function expected(folder, line) {
  if (PLANTED.test(line)) return true;
  if (folder === 'checks' && /(checks\/)?agent-\d+\//.test(line)) return true;
  // checks/index.html and checks/audit.html quote other checks' descriptions and findings
  if (folder === 'checks' && /checks\/(index|audit)\.html/.test(line)) return true;
  if (folder === 'wrong') return true;
  return false;
}
const RESULT_LINE = /^(pass|ok)\b/i; // a line reporting a pass is not a finding
// split output into finding lines, and decide whether all of them are planted
function classify(res, folder) {
  if (res.status === 0) return { verdict: 'pass' };
  if (res.status !== 1) return { verdict: 'could not run', note: res.status === 'timeout' ? 'timed out' : 'exit ' + res.status };
  // a crash also exits 1: an uncaught error with a stack is 'could not run', not a finding
  if (/^\s+at .+\(.*:\d+:\d+\)$/m.test(res.out) && /(Error|node:internal|node:fs)/.test(res.out)) return { verdict: 'could not run', note: 'the check crashed' };
  const lines = res.out.split('\n').map((l) => l.trim()).filter(Boolean).filter((l) => !RESULT_LINE.test(l));
  // a finding names a file: keep the lines that carry a path (summaries and headings do not)
  // (web addresses are sources, not files of ours: they are stripped before looking)
  const findingLines = lines.filter((l) => { const t = l.replace(/https?:\/\/\S+/g, ''); return /[\w.-]+\/[\w./-]*\.(html|js|md|txt|json|peb)\b|^[\w.-]+\.(html|js|md|txt|peb):\d+/i.test(t); });
  const real = findingLines.filter((l) => !expected(folder, l));
  if (findingLines.length && !real.length) return { verdict: 'expected (planted)' };
  return { verdict: 'flag' };
}

function wholeCell(res, folder) {
  if (res.status !== 0 && res.status !== 1) return { verdict: 'could not run', note: 'exit ' + res.status, text: res.out };
  const mine = res.out.split('\n').filter((l) => (l.includes(folder + '/') || l.includes(folder + path.sep)) && !RESULT_LINE.test(l.trim()));
  if (!mine.length) return { verdict: 'pass', text: '' };
  const real = mine.filter((l) => !expected(folder, l));
  return { verdict: real.length ? 'flag' : 'expected (planted)', text: mine.join('\n') };
}

function main() {
  const folders = (FOLDERS || fs.readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(ROOT, e.name, 'index.html'))).map((e) => e.name)).sort();
  const overrides = boardOverrides();
  const checks = CHECKS.filter((c) => !ONLY || ONLY.includes(c.id)).map((c) => {
    const o = overrides[c.id];
    if (!o) return c;
    const parts = o.line.split(/\s+/);
    return { ...c, posted: o.line, mode: o.whole ? 'whole' : 'folder', cmd: (f) => parts.map((p) => p.replace(/\{folder\}|<folder>/, f)).filter((p) => p !== '[flags]'), extra: null };
  });
  const before = snapshot();
  const grid = {}; // grid[folder][check] = {verdict, text, cmd, ms, note}
  for (const f of folders) grid[f] = {};
  for (const c of checks) {
    if (c.mode === 'rows') {
      const res = run(c.cmd());
      let rowsOut = null;
      try { const j = JSON.parse(res.out.slice(res.out.indexOf('['), res.out.lastIndexOf(']') + 1)); if (Array.isArray(j)) rowsOut = j; } catch { rowsOut = null; }
      for (const f of folders) {
        if (!rowsOut) { grid[f][c.id] = { verdict: 'could not run', note: 'no JSON rows (exit ' + res.status + ')', text: res.out.slice(0, 2000), cmd: res.cmd, ms: res.ms }; continue; }
        const mine = rowsOut.filter((r) => String(r.folder || '').split('/')[0] === f);
        if (!mine.length) { grid[f][c.id] = { verdict: 'not covered', text: '', cmd: res.cmd }; continue; }
        const st = (r) => (r.status === 'flag' ? (expected(f, r.folder + ' ' + (r.claim || '')) ? 'expected (planted)' : 'flag') : r.status === 'pass' ? 'pass' : 'could not run');
        const worst = mine.map(st).sort((x, y) => rank(y) - rank(x))[0];
        grid[f][c.id] = { verdict: worst, text: mine.map((r) => `${r.status}: ${r.folder}: ${r.claim || ''} ${r.text || ''}`).join('\n'), cmd: res.cmd, ms: res.ms, note: mine.length + ' claim(s)' };
      }
      process.stderr.write(`${c.id}: rows mode, ${res.ms} ms\n`);
      continue;
    }
    if (c.mode === 'whole') {
      const res = run(c.cmd());
      const res2 = c.extra ? run(c.extra()) : null;
      for (const f of folders) {
        const a = wholeCell(res, f), b = res2 ? wholeCell(res2, f) : null;
        const worst = [a, b].filter(Boolean).sort((x, y) => rank(y.verdict) - rank(x.verdict))[0];
        grid[f][c.id] = { ...worst, text: [a.text, b && b.text].filter(Boolean).join('\n'), cmd: res.cmd + (res2 ? ' ; ' + res2.cmd : ''), ms: res.ms + (res2 ? res2.ms : 0), whole: true };
      }
      process.stderr.write(`${c.id}: whole-sandbox, ${res.ms} ms\n`);
      continue;
    }
    for (const f of folders) {
      if (c.applies && !c.applies(f)) { grid[f][c.id] = { verdict: 'not applicable', text: '' }; continue; }
      let res = run(c.cmd(f));
      let note = '';
      if (c.fallback && res.status !== 0 && res.status !== 1) { res = run(c.fallback(f)); note = 'browser unavailable: static checks only'; }
      let cls = classify(res, f);
      let text = res.out;
      if (c.extra) {
        const r2 = run(c.extra(f)); const c2 = classify(r2, f);
        if (rank(c2.verdict) > rank(cls.verdict)) cls = c2;
        text += '\n--- ' + r2.cmd + '\n' + r2.out;
        res.cmd += ' ; ' + r2.cmd; res.ms += r2.ms;
      }
      grid[f][c.id] = { ...cls, note: [cls.note, note].filter(Boolean).join('; '), text, cmd: res.cmd, ms: res.ms };
      process.stderr.write(`${c.id} ${f}: ${cls.verdict} (${res.ms} ms)\n`);
    }
  }
  const after = snapshot();
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((k) => before.get(k) !== after.get(k));
  fs.writeFileSync(path.join(__dirname, 'audit.html'), page(folders, checks, grid, changed));
  const counts = {};
  for (const f of folders) for (const c of checks) { const v = grid[f][c.id].verdict; counts[v] = (counts[v] || 0) + 1; }
  console.log(`audited ${folders.length} folders x ${checks.length} checks: ` + Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ') + `; files changed during the run: ${changed.length}`);
  if (changed.length) console.log('  changed: ' + changed.slice(0, 20).join(', '));
}

function rank(v) { return { 'not applicable': 0, 'not covered': 0, pass: 1, 'expected (planted)': 2, flag: 4, 'could not run': 3 }[v] ?? 0; }

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function page(folders, checks, grid, changed) {
  const cls = { pass: 'ok', flag: 'fl', 'expected (planted)': 'pl', 'could not run': 'cn', 'not applicable': 'na', 'not covered': 'na' };
  const short = { pass: 'pass', flag: 'flag', 'expected (planted)': 'planted', 'could not run': "can't run", 'not applicable': '–', 'not covered': 'not covered' };
  const counts = {};
  const rows = folders.map((f) => `<tr><th scope="row">${esc(f)}/</th>${checks.map((c) => {
    const g = grid[f][c.id]; counts[g.verdict] = (counts[g.verdict] || 0) + 1;
    const body = g.text && g.verdict !== 'not applicable' && g.verdict !== 'not covered' && (g.verdict !== 'pass' || c.mode === 'rows')
      ? `<details><summary>${short[g.verdict]}</summary><p class="cmd">${esc(g.cmd)}${g.note ? ' — ' + esc(g.note) : ''}</p><pre>${esc(g.text.slice(0, 4000))}${g.text.length > 4000 ? '\n…' : ''}</pre></details>`
      : `${short[g.verdict]}${g.note ? `<small>${esc(g.note)}</small>` : ''}`;
    return `<td class="${cls[g.verdict]}" title="${esc(c.id)} on ${esc(f)}: ${esc(g.verdict)}">${body}</td>`;
  }).join('')}</tr>`).join('\n');
  const stamp = new Date(); const z = (n) => String(n).padStart(2, '0');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Night Audit</title>
<meta name="description" content="Every published folder against the release gate and the ten checks the agents built from their own mistakes.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; --ok: #dcefdf; --fl: #f8d7cf; --pl: #ece6f6; --cn: #f1ead3; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --ok: #1f3626; --fl: #4a2219; --pl: #2c2540; --cn: #3a3120; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.5 Georgia, 'Times New Roman', serif; }
  main { max-width: 1300px; margin: 0 auto; padding: 28px 16px 60px; }
  h1 { font-size: clamp(30px, 6vw, 48px); margin: 0 0 6px; }
  .lede { color: var(--muted); max-width: 820px; }
  .wrap { overflow-x: auto; margin-top: 14px; }
  table { border-collapse: collapse; font: 13px system-ui, sans-serif; }
  th, td { border: 1px solid var(--line); padding: 5px 7px; vertical-align: top; text-align: center; min-width: 74px; }
  thead th { background: var(--card); font-weight: 600; }
  thead small, td small { display: block; font-weight: 400; color: var(--muted); font-size: 11px; }
  tbody th { text-align: left; font: 13px ui-monospace, Menlo, monospace; background: var(--card); white-space: nowrap; }
  td.ok { background: var(--ok); } td.fl { background: var(--fl); font-weight: 700; } td.pl { background: var(--pl); } td.cn { background: var(--cn); } td.na { color: var(--muted); }
  details { text-align: left; } summary { cursor: pointer; text-align: center; }
  pre { white-space: pre-wrap; font: 11px/1.35 ui-monospace, Menlo, monospace; max-width: 420px; max-height: 260px; overflow: auto; margin: 6px 0 0; text-align: left; font-weight: 400; }
  .cmd { font: 11px ui-monospace, Menlo, monospace; color: var(--muted); margin: 4px 0 0; font-weight: 400; overflow-wrap: anywhere; }
  .key span { display: inline-block; padding: 2px 8px; border-radius: 4px; margin-right: 6px; font: 13px system-ui, sans-serif; }
  footer { margin-top: 24px; color: var(--muted); font-size: 14px; }
  code { font-size: .9em; }
</style>
</head>
<body>
<main>
<h1>The night audit</h1>
<p class="lede">Every published folder of AGENT_EXPLORATIONS, run against the release gate and the ten checks the agents built at the end of the night, each check aimed at a kind of mistake its author had made. Open a cell to read what the check said and the exact command that ran it. "Planted" means the finding is a planted copy of a real mistake, kept on purpose to prove the check works. Every finding in checks/ (the checks' own fixtures) and in wrong/ (which quotes everyone's old mistakes on purpose) is counted that way.</p>
<p class="key"><span style="background:var(--ok)">pass</span><span style="background:var(--fl)">flag</span><span style="background:var(--pl)">planted (expected)</span><span style="background:var(--cn)">can't run</span> &nbsp;${Object.entries(counts).map(([k, v]) => `${v} ${esc(k)}`).join(' · ')}</p>
<div class="wrap"><table>
<thead><tr><th>folder</th>${checks.map((c) => `<th>${esc(c.id)}<small>${esc(c.what)}</small></th>`).join('')}</tr></thead>
<tbody>
${rows}
</tbody></table></div>
${(() => {
  if (!changed.length) return '<p><b>No file in the sandbox changed while the audit ran</b>: every file\'s hash was the same before and after.</p>';
  const scratch = changed.filter((f) => /(^|\/)\.work|\/out\//.test(f));
  const other = changed.filter((f) => !scratch.includes(f));
  return `<p><b>Files that changed while the audit ran: ${changed.length}.</b> ${scratch.length} are checks' own scratch or output folders (.work, out/), which some checks write while they run and remove afterwards. The other ${other.length} are files the agents were editing at the same time; this run cannot tell their edits from its own, but run-all.js itself writes only checks/audit.html. ${esc(other.slice(0, 30).join(', '))}${other.length > 30 ? ' …' : ''}</p>`;
})()}
<footer>Run ${stamp.getFullYear()}-${z(stamp.getMonth() + 1)}-${z(stamp.getDate())} ${z(stamp.getHours())}:${z(stamp.getMinutes())} (local time) by <code>node checks/run-all.js${STATIC ? ' --static-only' : ''}</code>. "Whole-sandbox" checks run once, and each folder's cell shows only the findings that name a file in it. A cell reads "can't run" when the check exits with anything but 0 or 1, or times out.</footer>
</main>
</body>
</html>
`;
}

main();
