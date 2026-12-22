#!/usr/bin/env node
// The frozen box: a confirmatory result is shown once, at the pre-registered n,
// and never recomputed on more data. Before n the box shows only "k of n" (no
// share, no p-value, so nobody can watch a result drift and stop when it looks
// good). If the end date passes first, it says "inconclusive" and stops.
//
//   node checked/prereg/frozen.js <prereg.json> <sessions.json> <frozen.json> [--today YYYY-MM-DD] [--rehearsal]
//
// sessions.json is every session in arrival order. The box analyses the
// shortest prefix whose analysed n reaches stopping.n, and writes frozen.json
// with the hashes of that prefix and of the analysis script. Run again later
// with more sessions and it prints the same frozen result; if anything inside
// the prefix or the analysis script has changed, it refuses.
//
// It refuses a pre-registration that does not validate, and one that is not
// "approved" unless --rehearsal is given (then every line says REHEARSAL, for
// simulated sessions only).

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { validate } = require('./validate.js');

const sha = (x) => crypto.createHash('sha256').update(typeof x === 'string' || Buffer.isBuffer(x) ? x : JSON.stringify(x)).digest('hex');

function box(prereg, sessions, { baseDir, frozenPath, today, rehearsal = false }) {
  const errors = validate(prereg, { baseDir });
  if (errors.length) return { refused: `the pre-registration does not validate: ${errors[0]}` };
  if (prereg.status !== 'approved' && !rehearsal) return { refused: 'the pre-registration is not approved; only a rehearsal on simulated sessions may run' };
  const label = rehearsal ? 'REHEARSAL (simulated sessions, not a result): ' : '';
  const scriptPath = path.resolve(baseDir, prereg.analysis.script);
  const scriptHash = sha(fs.readFileSync(scriptPath));
  const { analyse } = require(scriptPath);
  const N = prereg.stopping.n;

  if (fs.existsSync(frozenPath)) {
    const f = JSON.parse(fs.readFileSync(frozenPath, 'utf8'));
    if (f.id !== prereg.id) return { refused: `${frozenPath} belongs to ${f.id}, not ${prereg.id}` };
    if (f.analysisHash !== scriptHash) return { refused: 'the analysis script has changed since the result was frozen' };
    if (sessions.length < f.prefixLength || sha(sessions.slice(0, f.prefixLength)) !== f.prefixHash) return { refused: 'sessions before the stopping point have changed since the result was frozen' };
    return { frozen: f, line: `${label}${f.line} (frozen ${f.frozenOn}; ${sessions.length - f.prefixLength} later session(s) not used)` };
  }

  // the shortest prefix that reaches N analysed sessions
  let prefix = null;
  for (let i = 1; i <= sessions.length; i++) {
    if (analyse(sessions.slice(0, i)).primary.n >= N) { prefix = i; break; }
  }
  const ended = today && today > prereg.stopping.endDate;
  if (prefix === null && !ended) {
    const k = analyse(sessions).primary.n;
    return { open: true, line: `${label}${k} of ${N} complete sessions; no result is shown until ${N} (or "inconclusive" after ${prereg.stopping.endDate}).` };
  }
  const used = prefix === null ? sessions.length : prefix;
  const result = analyse(sessions.slice(0, used));
  const r = result.primary;
  const alpha = prereg.analysis.alpha;
  const line = prefix === null
    ? `Inconclusive: the study ended on ${prereg.stopping.endDate} with ${r.n} of ${N} complete sessions. No test is reported.`
    : `${prereg.title}: ${r.correct} of ${r.n} (${(100 * r.share).toFixed(1)}%), one-sided p = ${r.p.toPrecision(2)} at alpha ${alpha}: ${r.p < alpha ? 'the pre-registered hypothesis is supported' : 'not supported'}.`;
  const f = {
    id: prereg.id, n: N, prefixLength: used, prefixHash: sha(sessions.slice(0, used)), analysisHash: scriptHash,
    frozenOn: today || new Date().toISOString().slice(0, 10), rehearsal, line,
    result: prefix === null ? { inconclusive: true, n: r.n } : result,
  };
  fs.writeFileSync(frozenPath, JSON.stringify(f, null, 1) + '\n');
  return { frozen: f, line: label + line };
}

module.exports = { box };

if (require.main === module) {
  const a = process.argv.slice(2);
  const pos = a.filter((x, i) => !x.startsWith('--') && a[i - 1] !== '--today');
  if (pos.length !== 3) {
    console.error('usage: node checked/prereg/frozen.js <prereg.json> <sessions.json> <frozen.json> [--today YYYY-MM-DD] [--rehearsal]');
    process.exit(2);
  }
  const [pf, sf, ff] = pos;
  const today = a.includes('--today') ? a[a.indexOf('--today') + 1] : undefined;
  const out = box(JSON.parse(fs.readFileSync(pf, 'utf8')), JSON.parse(fs.readFileSync(sf, 'utf8')), {
    baseDir: path.dirname(path.resolve(pf)), frozenPath: path.resolve(ff), today, rehearsal: a.includes('--rehearsal'),
  });
  console.log(out.refused ? `REFUSED: ${out.refused}` : out.line);
  process.exitCode = out.refused ? 1 : 0;
}
