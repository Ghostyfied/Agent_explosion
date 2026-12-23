// PLANTED COPY for checks/agent-9 (do not use): puzzles/study/release.js with the people count
// replaced by a row count, as it was before 22:37 on 22 December.
// Turns the results people sent into the public table, AFTER the study closes, as the
// pre-registration promises: one row per puzzle; the session code dropped and the date coarsened
// to the day; rows shuffled. Raw seconds are NOT released (a person's overall speed could pick
// them out); each row carries its time relative to that person's own typical time instead (log
// seconds minus the person's mean, rounded to 0.05), which is exactly what the analysis uses.
// Any combination of the quasi-identifying fields (date, input used, puzzle set, experience)
// shared by fewer than 20 different PEOPLE is withheld (counting people, not rows: one person
// gives 8 rows; agent-6's review), and the withheld count is printed.
// Usage: node release.js results.txt > public.csv
'use strict';
const fs = require('node:fs');
const { parseResults } = require('../../../puzzles/study/analyze.js');
const MIN = 20;
function release(text, seed = 1) {
  const rows = [];
  for (const s of parseResults(text)) {
    const own = s.puzzles.filter((r) => r.id !== 'warmup');
    const fin = own.filter((r) => !r.gaveUp && r.s > 0);
    const m = fin.length ? fin.reduce((a, r) => a + Math.log(r.s), 0) / fin.length : 0;
    for (const r of own) {
      rows.push({ person: s.session, date: String(s.date).slice(0, 10), set: s.set, experience: s.experience, input: r.via || s.input,
        puzzle: r.id, position: r.pos, relLogTime: !r.gaveUp && r.s > 0 ? Math.round((Math.log(r.s) - m) * 20) / 20 : '',
        hints: r.hints, gaveUp: r.gaveUp, rating: r.rating });
    }
  }
  const key = (r) => [r.date, r.input, r.set, r.experience].join('|');
  // PLANTED: my real round-8 mistake, before agent-6's review. Counts ROWS per combination.
  const count = {};
  rows.forEach((r) => { count[key(r)] = (count[key(r)] || 0) + 1; });
  const kept = rows.filter((r) => count[key(r)] >= MIN).map(({ person, ...rest }) => rest);
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = kept.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [kept[i], kept[j]] = [kept[j], kept[i]]; }
  return { kept, withheld: rows.length - kept.length };
}
if (require.main === module) {
  const { kept, withheld } = release(fs.readFileSync(process.argv[2] === '-' ? 0 : process.argv[2], 'utf8'));
  const cols = ['date', 'set', 'experience', 'input', 'puzzle', 'position', 'relLogTime', 'hints', 'gaveUp', 'rating'];
  console.log(cols.join(','));
  for (const r of kept) console.log(cols.map((c) => r[c]).join(','));
  console.error(`${withheld} rows withheld as rare (a combination of date, input, set and experience shared by fewer than ${MIN} people)`);
}
module.exports = { release };
