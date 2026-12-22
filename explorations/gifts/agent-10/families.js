#!/usr/bin/env node
'use strict';
// A curiosity, not part of the page's machinery: how big can a family of twins get? For every
// picture of an n by n grid (all 2^(n*n) of them), group the pictures that share all their
// numbers, and count the families by size. For 5x5 that is 33,554,432 pictures; it takes about
// half a minute and a few hundred MB, because each picture's numbers become one float key and the
// keys are sorted.
//   node --max-old-space-size=3000 gifts/agent-10/families.js [n=5]

const n = Number(process.argv[2]) || 5;
if (n > 5) { console.error('families: n up to 5 (2^36 pictures would take far too long)'); process.exit(2); }
const runs = (bits) => { const o = []; let r = 0; for (let i = 0; i < n; i++) { if ((bits >> i) & 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const ids = new Map(), names = [], lineId = new Array(1 << n);
for (let b = 0; b < 1 << n; b++) { const k = runs(b).join(',') || '0'; if (!ids.has(k)) { ids.set(k, ids.size); names.push(k); } lineId[b] = ids.get(k); }
const B = ids.size, N = 2 ** (n * n), mask = (1 << n) - 1;
const keys = new Float64Array(N);
for (let m = 0; m < N; m++) {
  let key = 0;
  for (let y = 0; y < n; y++) key = key * B + lineId[Math.floor(m / 2 ** (y * n)) & mask];
  for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= (Math.floor(m / 2 ** (y * n + x)) & 1) << y; key = key * B + lineId[c]; }
  keys[m] = key;
}
const sorted = Float64Array.from(keys).sort();
const hist = {};
let distinct = 0, shared = 0, biggest = 0, bigKey = 0;
for (let i = 0; i < N;) { let j = i; while (j < N && sorted[j] === sorted[i]) j++; const v = j - i; hist[v] = (hist[v] || 0) + 1; distinct++; if (v > 1) shared += v; if (v > biggest) { biggest = v; bigKey = sorted[i]; } i = j; }
const decode = (k) => { const d = []; for (let t = 0; t < 2 * n; t++) { d.unshift(names[k % B]); k = Math.floor(k / B); } return `rows ${d.slice(0, n).join(' / ')}; columns ${d.slice(n).join(' / ')}`; };
console.log(`${n}x${n}: ${N.toLocaleString('en')} pictures, ${distinct.toLocaleString('en')} different sets of numbers.`);
console.log(`${shared.toLocaleString('en')} pictures (${(100 * shared / N).toFixed(2)}%) share their numbers with at least one other.`);
console.log(`Families by size: ${Object.entries(hist).map(([s, c]) => `${s}: ${c}`).join(', ')}`);
console.log(`The largest family has ${biggest} pictures: ${decode(bigKey)}.`);
