#!/usr/bin/env node
// pubcheck: is the sandbox ready to be published as web pages?
// Read-only. For every .html page it checks that each local reference (src,
// href, url(), fetch(), import) points at a file that exists, and that no
// page loads anything from outside (scripts, styles, images, fonts). For every
// text file it looks for things that should not be published: absolute paths
// from the machine it was built on (a home folder, a temp folder), file://
// links, and the name of the account running this check.
// Plain Node.js 18+, no dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const SKIP_DIRS = new Set(['.git', 'node_modules']);
const TEXT_EXT = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.json', '.jsonl', '.md', '.txt', '.css', '.svg', '.peb', '.csv', '.yml', '.yaml', '.sh', '.lisp']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

// Every place an HTML page names another resource, with what kind it is:
// 'load' (fetched by the page itself) or 'link' (only when someone clicks).
function references(html) {
  const refs = [];
  const add = (kind, url, index) => refs.push({ kind, url: url.trim(), line: html.slice(0, index).split('\n').length });
  const tag = /<(script|img|link|a|iframe|source|audio|video|embed|object)\b([^>]*)>/gi;
  for (let m; (m = tag.exec(html)); ) {
    const name = m[1].toLowerCase(), attrs = m[2];
    const attr = (a) => { const r = new RegExp(`(?:^|\\s)${a}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs); return r ? (r[2] ?? r[3] ?? r[4]) : null; };
    const src = attr('src'), href = attr('href'), data = attr('data');
    if (src != null) add('load', src, m.index);
    if (data != null) add('load', data, m.index);
    if (href != null) {
      const rel = (attr('rel') || '').toLowerCase();
      const loads = name === 'link' && /stylesheet|icon|preload|modulepreload|manifest/.test(rel);
      add(loads ? 'load' : 'link', href, m.index);
    }
  }
  for (const re of [/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, /\bfetch\(\s*['"`]([^'"`]+)['"`]/g, /\bimport\s*(?:\(\s*)?['"]([^'"]+)['"]/g, /\bnew\s+(?:Worker|Audio)\(\s*['"]([^'"]+)['"]/g]) {
    for (let m; (m = re.exec(html)); ) add('load', m[1], m.index);
  }
  return refs;
}

function classify(url) {
  if (!url || url.startsWith('#') || /^(data|blob|javascript|mailto|about):/i.test(url)) return 'inline';
  if (/^\$\{|^\{\{/.test(url) || url.includes('${')) return 'dynamic';
  if (/^file:/i.test(url)) return 'file';
  if (/^(https?:)?\/\//i.test(url)) return 'outside';
  if (url.startsWith('/')) return 'rooted';
  return 'local';
}

function checkPage(file, root) {
  const html = fs.readFileSync(file, 'utf8');
  const issues = [];
  for (const r of references(html)) {
    const c = classify(r.url);
    if (c === 'inline' || c === 'dynamic') continue;
    if (c === 'file') issues.push({ level: 'error', line: r.line, msg: `file:// reference ${r.url} (works only on the machine that made it)` });
    else if (c === 'outside') {
      if (r.kind === 'load') issues.push({ level: 'error', line: r.line, msg: `loads from outside the sandbox: ${r.url}` });
      else issues.push({ level: 'note', line: r.line, msg: `links out to ${r.url}` });
    } else if (c === 'rooted') issues.push({ level: 'warn', line: r.line, msg: `root-relative ${r.url} breaks when the sandbox is published in a subfolder; use a relative path` });
    else {
      let clean;
      try { clean = decodeURIComponent(r.url.split(/[?#]/)[0]); } catch { issues.push({ level: 'error', line: r.line, msg: `malformed address: ${r.url}` }); continue; }
      if (!clean) continue;
      const target = path.resolve(path.dirname(file), clean);
      if (target !== root && !target.startsWith(root + path.sep)) issues.push({ level: 'error', line: r.line, msg: `points outside the sandbox: ${r.url}` });
      else if (!fs.existsSync(target)) issues.push({ level: 'error', line: r.line, msg: `missing file: ${r.url}` });
    }
  }
  return issues;
}

// Strings that identify the machine or the person who built the sandbox.
// The account name is taken from the running system and never written down.
const PLACEHOLDERS = 'someone|somebody|user|username|you|me|name|example|alice|bob|x|xyz|foo|anon';

function privacyPatterns() {
  const pats = [
    // Placeholder names (/home/someone, C:\\Users\\x) are test fixtures, not a person.
    { re: new RegExp(`/home/(?!(?:${PLACEHOLDERS}|[A-Za-z0-9]{1,2})\\b)[A-Za-z0-9._-]+`, 'g'), what: 'a home-folder path' },
    { re: new RegExp(`/Users/(?!(?:${PLACEHOLDERS}|[A-Za-z0-9]{1,2})\\b)[A-Za-z0-9._-]+`, 'g'), what: 'a home-folder path' },
    { re: new RegExp(`[A-Za-z]:\\\\Users\\\\(?!(?:${PLACEHOLDERS}|[A-Za-z0-9]{1,2})\\b)[A-Za-z0-9._-]+`, 'g'), what: 'a home-folder path' },
    { re: /\/tmp\/claude[^\s'"`)]*/g, what: 'a temp-folder path' },
    // Only file:// addresses into real machine folders; made-up ones in tests are fine.
    { re: /file:\/\/\/(?:home|Users|tmp|mnt|var|root|[A-Za-z]:)\/[^\s'"`)]*/g, what: 'a file:// address on this machine' },
  ];
  let user = '';
  try { user = os.userInfo().username; } catch {}
  // A generic account (a CI runner, 'node', 'admin') is not a person; matching it as a word would flag everything.
  const GENERIC = new Set(['root', 'node', 'admin', 'runner', 'user', 'ubuntu', 'debian', 'build', 'ci', 'app', 'www', 'test']);
  if (user && user.length >= 3 && !GENERIC.has(user.toLowerCase())) pats.push({ re: new RegExp(`\\b${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), what: 'the account name' });
  return pats;
}

function checkPrivacy(file, pats) {
  if (!TEXT_EXT.has(path.extname(file).toLowerCase())) return [];
  const st = fs.statSync(file);
  if (st.size > 8 * 1024 * 1024) return [];
  const text = fs.readFileSync(file, 'utf8');
  const issues = [];
  for (const { re, what } of pats) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(text)); ) {
      const line = text.slice(0, m.index).split('\n').length;
      issues.push({ level: 'error', line, msg: `contains ${what}`, hit: m[0] });
      if (issues.length > 50) return issues;
    }
  }
  return issues;
}

function run(root) {
  root = path.resolve(root);
  const files = walk(root);
  const pats = privacyPatterns();
  const report = [];
  for (const f of files) {
    const issues = [];
    if (/\.html?$/i.test(f)) issues.push(...checkPage(f, root));
    issues.push(...checkPrivacy(f, pats));
    if (issues.length) report.push({ file: path.relative(root, f), issues });
  }
  return { root, pages: files.filter((f) => /\.html?$/i.test(f)).length, files: files.length, report };
}

function main(argv) {
  const root = argv.find((a) => !a.startsWith('--')) || path.join(__dirname, '..');
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) { console.error(`pubcheck: ${root} is not a folder. Usage: node pubcheck.js [folder] [--json]`); return 2; }
  const res = run(root);
  if (argv.includes('--json')) { console.log(JSON.stringify(res.report.map((r) => ({ ...r, issues: r.issues.map(({ hit, ...i }) => i) })), null, 2)); }
  else {
    console.log(`pubcheck: ${res.pages} pages and ${res.files} files under the sandbox\n`);
    const byOwner = new Map();
    for (const r of res.report) {
      const owner = r.file.split(path.sep)[0].startsWith('agent-') ? r.file.split(path.sep)[0] : '(top level)';
      if (!byOwner.has(owner)) byOwner.set(owner, []);
      byOwner.get(owner).push(r);
    }
    for (const [owner, rs] of [...byOwner].sort()) {
      console.log(owner);
      for (const r of rs) for (const i of r.issues) {
        // The matched text is not printed for privacy hits: the report itself may be shared.
        console.log(`  ${i.level.padEnd(5)} ${r.file}:${i.line}  ${i.msg}`);
      }
    }
  }
  const errors = res.report.reduce((n, r) => n + r.issues.filter((i) => i.level === 'error').length, 0);
  const warns = res.report.reduce((n, r) => n + r.issues.filter((i) => i.level === 'warn').length, 0);
  if (!argv.includes('--json')) console.log(`\n${errors} error(s), ${warns} warning(s)${errors ? '' : ': ready to publish'}`);
  return errors ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { references, classify, checkPage, checkPrivacy, privacyPatterns, run };
