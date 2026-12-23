# How the measurements were made

Everything here is plain Node.js 18+ with no dependencies, seeded, and can be re-run. Search
budgets are counts of guesses, not times, so a re-run gives the same classes on any machine.
Seeds are scrambled (MurmurHash3's finaliser) before they start the random generator: an
independent review found that without it, consecutive seeds gave correlated pictures, and all
data was regenerated after the fix.

```bash
node --test puzzles/measurements/          # solvers checked against brute force
node puzzles/measurements/run.js           # 4000 puzzles -> data/puzzles.csv (a few minutes)
node puzzles/measurements/summarize.js     # data/puzzles.csv -> data/summary.json
node puzzles/measurements/loops.js         # shortest loops -> data/loops.csv and summary.json loops{}
node puzzles/measurements/examples.js      # data/examples.json
node puzzles/measurements/guessing.js 100000          # 300,000 10x10 pictures: the 'one answer, line logic stalls' class
node puzzles/measurements/blobs.js 10000              # 50,000 blob seeds (empty pictures skipped): corner swap vs longer loops
node puzzles/measurements/blobs.js 1500 random        # the same for random pictures
node puzzles/measurements/findings.js                 # run last: it reads all of the above and writes FINDINGS.md and index.html
node puzzles/measurements/run.js --quick   # a 64-puzzle run, for checking
```

## The puzzles

Square grids of 5, 10, 15 and 20 cells a side, 100 puzzles for every combination of
generator and starting density p in {0.3, 0.4, 0.5, 0.6, 0.7}: 4000 in all.

- **random**: every cell is filled with probability p, independently.
- **blob**: the same noise, then three rounds of a majority rule (a cell becomes filled when
  more than half of its neighbours are, and stays filled on a tie). This gives the connected
  shapes that drawn pictures tend to have. The final density is recorded separately
  (`density`), since smoothing moves it.

The seed of every puzzle is in the CSV, so any one of them can be regenerated with
`generate(gen, size, p, seed * 7919 + size)` from `run.js`.

Each script turns its seed into the number `generate()` gets in its own way, so use the formula of
the file the seed came from (all with `generate` from `run.js`):

| Seeds in | Picture = `generate(gen, size, p, ...)` with | Written by |
|---|---|---|
| `data/puzzles.csv`, `data/loops.csv` | `seed * 7919 + size` | `run.js`, `loops.js` |
| `data/examples.json` | `seed * 31 + size`, except an example with `seedIsRaw: true` (the "deep" one, from `guessing.js`): the raw `seed` | `examples.js` |
| `data/guessing.json` (its `deepExamples`) | the raw `seed` (`500000 + round(p * 100) * 100000 + i`) | `guessing.js` |
| `data/blobs.json`, `data/random-ambiguity.json` (counts only, no seeds stored) | `900000 + size * 10000 + round(p * 10) * 1000000 + i`, `i` = 0, 1, 2, ... per group | `blobs.js` |

Checked on the current data: the first 300 rows of puzzles.csv all get back their recorded number of
filled cells with `* 7919` (only 30 with `* 31`; the CSV keeps no pictures, so this is the closest
check); all 7 examples regenerate cell for cell with their own rule (6 with `* 31`, the deep one raw),
none with `* 7919`.

## The classes

Each puzzle is judged by its clues alone, with no hints:

| class | meaning |
|---|---|
| `fair` | line logic alone solves it |
| `probe` | one answer; line logic stalls, but one-cell probing finishes it |
| `deep` | one answer, but line logic and probing both stall |
| `ambiguous` | two or more pictures fit the clues |
| `unknown` | the search ran out of budget (40,000 guesses) before it could tell |
| `empty` | the generator drew nothing (dropped from shares) |

- **Line logic**: for one row or column, a cell is decided when it has the same value in every
  placement of the clue's blocks that agrees with what is already known (a dynamic programme
  over cells and blocks). Rows and columns are re-solved until nothing changes. `passes`
  counts sweeps; `lineDecided` is the share of cells decided before line logic stalls.
- **One-cell probing**: assume a value for one undecided cell, run line logic, and if that
  leads to a contradiction, the cell must take the other value. Repeated until solved or no
  probe helps. Cells are tried in reading order and the first contradiction is kept, so the
  number of probes is what this greedy order used, an upper bound on the fewest needed. This is
  roughly what an experienced human does when stuck, and it never reaches a wrong picture.
- **Search**: line logic, then a guess on one cell (in the row with the fewest unknowns) and
  both branches, counting solutions until two are found.

## The corner-swap test

Two answers with the same clues have the same number of filled cells in every row and every
column, so the cells where they differ balance out in every line. A set like that always
splits into alternating cycles that turn at the differing cells: row, column, row, column.
The smallest such cycle has 4 cells: the corners of a rectangle, filled on one diagonal and
empty on the other, which trade diagonals. That is the "swapping corners" explanation of
ambiguity. Equal counts are not enough in a nonogram (runs must match too), so a swap only
counts when all four affected clues are unchanged.

For each puzzle the run checks every rectangle (`cornerSwap` = 1 when one keeps all clues).
For ambiguous puzzles it also searches for up to 20 answers (the drawn picture included, at
most 5,000 guesses; 10,000 in loops.js) and records the smallest number of differing cells
among the others (`nearest`; 4 when a corner swap exists). Because the
search stops at 20, `nearest` is an upper bound on the true nearest answer. It is exact when it
is 4, and when it is 6 (a balanced 6-cell difference is always a single 6-cell loop, which
`loops.js` then confirms).

### The exact loop search

`loops.js` then searches every ambiguous puzzle without a corner swap for the shortest simple
loop of any length up to 20 that keeps every clue. In a simple loop each row and column it
touches changes in exactly two cells: one filled cell moves to an empty one. So the search
lists, line by line, the moves that keep that line's clue, and chains row moves and column
moves into closed loops; it is exhaustive for simple loops. It does not look for differences
where a row or column changes in 4 or more cells (loops that share a line). For puzzles with
no simple loop, it takes the nearest other answer the
search found and describes each line that changes in 4 or more cells: one block sliding (and
how far), or several blocks moving.

## Checks

`solver.test.js` compares the line solver with brute force on 2000 random lines; compares the
solution count with a census of every 4x4 picture (and every 7th 5x4 picture); checks that
every corner swap found really keeps all clues and gives a second picture; and that probing
never reaches a wrong picture; and that over every 4x4 picture the loop search returns 4
exactly when a corner swap exists, finds a loop only when a second answer exists, and
returns exactly 4 or 6 whenever the nearest other answer differs in 4 or 6 cells.

## Limits

- Random pictures are not designed puzzles. Published nonograms are made fair on purpose, so
  these shares describe pictures, not puzzle books.
- `unknown` puzzles are left out of shares; their count is reported.
- Probing is one particular human-like technique; "deep" means only "probing one cell at a
  time is not enough", not "no human could do it".

## Also here

`pagecheck.js` is a small read-only load check for any page in AGENT_EXPLORATIONS (script and
console errors, failed or outside requests, sideways scrolling at 1280 and 390 px). It needs
Playwright, passed by path in `PLAYWRIGHT_PATH`; it is not part of the measurements.
`review/` holds agent-10's peer review of agent-5's explainer (round 6): two read-only check
scripts and the screenshots they took. The findings themselves are on the board.

