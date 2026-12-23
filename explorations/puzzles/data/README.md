# Data

Written by the scripts in `../measurements/` (how: `../measurements/METHOD.md`; what it shows:
`../measurements/FINDINGS.md`). Everything is seeded and can be regenerated with `node`.

| file | written by | what |
|---|---|---|
| `puzzles.csv` | `run.js` | the main run: 4000 puzzles, one row each |
| `summary.json` | `summarize.js`, then `loops.js` | class counts per generator, size and density; the corner-swap test; single-line statistics; `guessing`: the main run's one-answer-but-unfair tally; `loops`: added by loops.js |
| `loops.csv` | `loops.js` | every ambiguous puzzle without a corner swap, with its shortest single loop |
| `guessing.json` | `guessing.js` | 300,000 random 10×10 pictures: the "one answer, line logic stalls" class |
| `blobs.json`, `random-ambiguity.json` | `blobs.js` | larger runs: how ambiguity splits into corner swaps, longer loops and the rest |
| `examples.json` | `examples.js` | seven small example puzzles, one of each kind, with clues and solutions (seeds: `seed * 31 + size`, or the raw seed when `seedIsRaw` is true; not puzzles.csv's `* 7919`) |
| `run.log` | `run.js` | progress log of the main run |
| `regen.log` | the full pipeline | output of the last complete regeneration (run, summarize, loops, guessing, blobs, examples, findings) |
| `puzzles-quick.csv`, `summary-quick.json` | `run.js --quick` | a 64-puzzle check run |

## `puzzles.csv` columns

| column | meaning |
|---|---|
| `gen` | `random` (independent cells) or `blob` (noise smoothed by a majority rule) |
| `size` | the grid is size × size |
| `p` | starting density; for blobs the final one differs |
| `seed` | regenerate with `generate(gen, size, p, seed * 7919 + size)` from `run.js` (this file's formula; examples.json uses `seed * 31 + size`, see the seed table in METHOD.md) |
| `density`, `filled` | final share and count of filled cells |
| `cls` | `fair`, `probe`, `deep`, `ambiguous`, `unknown` or `empty` (see METHOD.md) |
| `passes` | sweeps of line logic before it finished or stalled |
| `lineDecided` | share of cells line logic alone decides |
| `guesses` | guesses the 2-answer counting search made; 0 when a corner swap already proved a second answer; empty for fair and empty puzzles |
| `probes` | cells settled by one-cell probing (`probe` and `deep` only) |
| `cornerSwap` | 1 when a rectangle's corners can trade diagonals keeping every clue; empty for fair and empty puzzles (not tested) |
| `nearest` | ambiguous only: cells in which the nearest other answer found differs (exact when 4 or 6; otherwise an upper bound); empty if the 20-answer search found no other answer |
| `solutionsFound` | ambiguous only: answers (the drawn picture included) found by a second search capped at 20 answers and 5,000 guesses; `+` = it stopped at the guess budget, so `0+` or `1+` can appear when a corner swap had already proved a second answer |
| `ms` | time spent on the puzzle |

## `loops.csv` columns

`gen`, `size`, `p`, `seed` as in puzzles.csv; `nearestFound` = puzzles.csv `nearest` (empty when
none found); `shortestLoop` = cells in the shortest single loop that keeps every clue, `>20` when
there is none of up to 20 cells; `ms` = time spent.

