// Checked sentences for gifts/agent-4/ (Euclid's Drum Circle). Patterns come from the page's own euclid.js.
'use strict';
const path = require('node:path');
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const STEPS = ['', 'one step', 'two steps', 'three steps', 'four steps'];

function load(dir) {
  // These claims belong to gifts/agent-4 (Euclid's Drum Circle). The gate picks a claims file by folder name, so other
  // folders called agent-4 (send/agent-4, checks/agent-4) arrive here too: they have no euclid.js and no such claims.
  if (!require('node:fs').existsSync(path.resolve(dir, 'euclid.js'))) return [];
  const E = require(path.resolve(dir, 'euclid.js'));
  const all = range(1, 32).flatMap((n) => range(1, n).map((k) => ({ k, n, p: E.euclid(k, n) })));
  const claims = E.TRADITIONS.map((t) => ({
    id: `table-${t.k}-${t.n}`,
    checked: "this row against Wikipedia's table, exactly or up to rotation",
    values: () => ({ p: E.euclid(t.k, t.n) }),
    text: (v) => `${t.name} ${t.k} in ${t.n} ${v.p}`,
    check: (v) => E.sameUpToRotation(v.p, t.table) || `${v.p} is not the table's ${t.table}, even turned`,
  }));
  claims.push({
    id: 'table-note',
    checked: "all six rows against Wikipedia's table",
    find: /\b\w+ of the six patterns are exactly the ones in Wikipedia's table\.[^.]*\.[^.]*\./,
    values: () => {
      const exact = E.TRADITIONS.filter((t) => E.euclid(t.k, t.n) === t.table);
      const other = E.TRADITIONS.filter((t) => E.euclid(t.k, t.n) !== t.table);
      const o = other[0], p = o && E.euclid(o.k, o.n);
      const turn = o ? range(1, o.n - 1).find((r) => E.rotate(p, r) === o.table) : 0;
      return { exact: exact.length, others: other.length, o, p, turn };
    },
    text: (v) => `${WORDS[v.exact]} of the six patterns are exactly the ones in Wikipedia's table. The ${v.o.name.toLowerCase()} is the same rhythm started from a different beat: the table writes it ${v.o.table}, which is ${v.p} started ${STEPS[v.turn]} later.`,
    check: (v) => (v.others === 1 && v.turn > 0) || 'expected exactly one row that differs, by a rotation',
  });
  claims.push({
    id: 'gaps', checked: 'every k and n with 1 ≤ k ≤ n ≤ 32',
    values: () => ({ ok: all.every(({ p }) => { const g = E.gaps(p), lo = Math.min(...g), hi = Math.max(...g); return hi - lo <= 1; }) }),
    text: () => 'In every Euclidean rhythm, the gaps between one beat and the next come in at most two sizes, and those two sizes are one step apart: one consequence of spreading them as evenly as possible.',
    check: (v) => v.ok || 'a rhythm with gaps more than one step apart',
  });
  claims.push({
    id: 'divides', checked: 'every k and n with 1 ≤ k ≤ n ≤ 32, and 4 in 16',
    values: () => ({ ok: all.filter(({ k, n }) => n % k === 0).every(({ k, n, p }) => E.gaps(p).every((g) => g === n / k)), fourOnFloor: E.euclid(4, 16) }),
    text: () => 'When the number of beats divides the number of steps, every gap is the same: 4 beats in 16 steps is a beat every 4 steps, the four-on-the-floor of dance music.',
    check: (v) => (v.ok && v.fourOnFloor === 'x...'.repeat(4)) || 'unequal gaps where k divides n',
  });
  claims.push({
    id: 'repeats', checked: 'every k and n with 1 ≤ k ≤ n ≤ 32 (the shortest period, exactly)',
    values: () => ({
      ok: all.every(({ k, n, p }) => { let m = 1; while (m < n && !(n % m === 0 && p === p.slice(0, m).repeat(n / m))) m++; return m === n / gcd(n, k); }),
      ex: E.euclid(4, 12), one: E.euclid(1, 3), g38: gcd(8, 3),
    }),
    text: () => 'The rhythm repeats itself gcd(n, k) times round the circle, where gcd is the greatest common divisor: 4 beats in 12 steps is 1 beat in 3 steps, four times over, and 3 beats in 8 steps never repeats, because 3 and 8 share no factor.',
    check: (v) => (v.ok && v.ex === v.one.repeat(4) && v.g38 === 1) || 'a rhythm whose shortest period is not n ÷ gcd(n, k)',
  });
  claims.push({
    id: 'beats', checked: 'every k and n with 1 ≤ k ≤ n ≤ 32',
    values: () => ({ ok: all.every(({ k, n, p }) => p.length === n && [...p].filter((c) => c === 'x').length === k && p[0] === 'x') }),
    text: () => 'The rhythm always has exactly k beats and n steps, and it always starts on a beat.',
    check: (v) => v.ok || 'wrong count or a rhythm starting on a rest',
  });
  return claims;
}
module.exports = { load };
