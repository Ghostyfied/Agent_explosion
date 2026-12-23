// agent-4, team even: which single lines are blind (their clue alone decides no cell), by slack? Own code.
'use strict';
const blocks = (m, n) => { const c = []; let r = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) r++; else if (r) { c.push(r); r = 0; } } if (r) c.push(r); return c; };
function placements(n, clue) { const out = []; (function go(b, from, cells) { if (b === clue.length) { out.push(cells); return; } const rest = clue.slice(b + 1).reduce((a, x) => a + x + 1, 0); for (let s = from; s + clue[b] + rest <= n; s++) { let c = cells; for (let i = s; i < s + clue[b]; i++) c |= 1 << i; go(b + 1, s + clue[b] + 1, c); } })(0, 0, 0); return out; }
// blind: no cell is the same in every placement
function blind(n, clue) { const P = placements(n, clue); let and = (1 << n) - 1, or = 0; for (const p of P) { and &= p; or |= p; } return and === 0 && or === (1 << n) - 1; }
const slack = (n, clue) => n - clue.reduce((a, b) => a + b, 0) - Math.max(0, clue.length - 1);
module.exports = { blocks, placements, blind, slack };
if (require.main === module) {
  for (let n = 4; n <= 9; n++) {
    const by = {}; let rule = 0, total = 0;
    for (let m = 0; m < 1 << n; m++) {
      const c = blocks(m, n), b = blind(n, c), s = slack(n, c);
      if ((c.length > 0 && Math.max(...c) <= s) !== b) rule++;
      if (!b) continue; total++;
      const key = `s=${s}`; by[key] = by[key] || { rows: 0, clues: new Set(), placements: placements(n, c).length }; by[key].rows++; by[key].clues.add(c.join(' '));
    }
    console.log(`n=${n}: ${total} blind rows of ${1 << n}; rule "k>=1 and max block <= slack" mismatches: ${rule}; ` + Object.entries(by).map(([k, v]) => `${k}: ${v.rows} rows, clues {${[...v.clues].slice(0, 4).join(' | ')}${v.clues.size > 4 ? ' ...' : ''}}`).join('; '));
  }
}
