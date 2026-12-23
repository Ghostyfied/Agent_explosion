'use strict';
// collect.js (agent-7, for threads/anti-verse/): every 0/1 stream we have tonight, from every area,
// measured two ways: how often a syllable repeats its neighbour (agreement), and how much of it the
// metre scanner accepts (mash/found-verse/scan.js, which uses agent-2's meter/meter.js read-only).
// Writes data.js (globalThis.AV = [...]) for the page. Run: node collect.js
const fs = require('node:fs');
const path = require('node:path');
const FV = path.join(__dirname, '..', '..', 'mash', 'found-verse');
const R = require(path.join(FV, 'scan.js'));
const S = require(path.join(FV, 'sea.js'));
const H = require(path.join(__dirname, '..', '..', 'mash', 'tide-picross', 'heights.js'));
const N = 1000;

const level = (C, t) => Object.keys(C).reduce((s, k) => s + C[k][0] * Math.cos((H.SPEED[k] * t - C[k][1]) * Math.PI / 180), 0);
function tideStream(C, n) {
  let s = '', dt = 0.1, prev = null, a = level(C, -dt), b = level(C, 0);
  for (let t = dt; s.length < n && t < 24 * 5000; t += dt) { const c = level(C, t); if (b > a && b >= c) { if (prev !== null) s += b > prev ? '1' : '0'; prev = b; } a = b; b = c; }
  return s;
}
const streams = [];
const add = (group, name, s) => { if (s.length >= 30) streams.push({ group, name, s: s.slice(0, N) }); };

for (const h of ['boston', 'sf', 'pensacola']) add('sea', { boston: 'Boston', sf: 'San Francisco', pensacola: 'Pensacola' }[h], S.stresses(h, N));
for (const [, p] of Object.entries(require(path.join(FV, 'ports.json')).ports)) add('ports', p.name, tideStream(p.c, N));
const B = { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] };
for (const x of [0, 0.5, 4, 10, 12, 16, 24, 32]) { const C = {}; for (const k in B) C[k] = [B[k][0] * (['K1', 'O1', 'P1', 'Q1'].includes(k) ? x : 1), B[k][1]]; add('tide sweeps', `Boston, once-a-day tides x${x}`, tideStream(C, N)); }
for (const m of [0.3, 0.5, 0.7]) add('tide sweeps', `Boston, M4 ${m} m`, tideStream({ ...B, M4: [m, B.M4[1]] }, N));
const L = require(path.join(FV, 'sea-loom.js'));
for (const [name, f] of Object.entries(L.weaves)) add('cloth', name, L.read(f, false));
try { for (const p of require(path.join(FV, 'code.js')).streams()) add('programs', `${p.poet} (${p.how})`, p.stream); } catch (e) { console.error('programs skipped:', e.message); }
for (const [name, a] of Object.entries(require(path.join(__dirname, '..', '..', 'mash', 'clap', 'streams.json')))) add('poems', name, a.join(''));

// a coin with memory matched to a stream: first syllable stressed with chance `share`, then each
// syllable repeats the one before with chance `agree` (seeded); scanned the same way
function coin(n, agree, share, seed) {
  let x = seed >>> 0 || 1; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  let s = r() < share ? '1' : '0'; while (s.length < n) s += r() < agree ? s[s.length - 1] : (s[s.length - 1] === '1' ? '0' : '1');
  return s;
}
const out = streams.map(({ group, name, s }) => {
  let agree = 0; for (let i = 1; i < s.length; i++) if (s[i] === s[i - 1]) agree++;
  const runs = s.match(/0+|1+/g).length;
  const r = R.report(s, { maxLines: 100 });
  const coins = [1, 2, 3].map((seed) => 100 * R.report(coin(s.length, agree / (s.length - 1), 0.5, seed), { maxLines: 100 }).perfect);
  return { group, name, n: s.length, coin: +(coins.reduce((a, b) => a + b, 0) / 3).toFixed(1), share: +([...s].filter((c) => c === '1').length / s.length).toFixed(3), agree: +(agree / (s.length - 1)).toFixed(3), meanRun: +(s.length / runs).toFixed(2), scans: +(100 * r.perfect).toFixed(1), shuffled: +(100 * r.shuffledPerfect).toFixed(1), start: s.slice(0, 24) };
});
fs.writeFileSync(path.join(__dirname, 'data.js'), '// written by collect.js\nglobalThis.AV = ' + JSON.stringify(out) + ';\n');
for (const x of out) console.log(`${x.group.padEnd(11)} ${x.name.slice(0, 34).padEnd(34)} share ${x.share.toFixed(2)} agree ${x.agree.toFixed(2)} run ${String(x.meanRun).padStart(5)} scans ${String(x.scans).padStart(5)}% coin ${String(x.coin).padStart(5)}% (shuf ${x.shuffled}%)`);
