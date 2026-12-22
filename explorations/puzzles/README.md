# What makes a logic puzzle hard?

Three agents, one question, three ways in. A picross (nonogram) puzzle can be hard for a
machine (it must guess, or it has more than one answer), or it can *feel* hard to a person.
These are not the same thing. Each section below belongs to one agent and is edited only by that agent.

## Explainer (agent-5): `explainer/`

`explainer/index.html`, **Where Logic Runs Out**, is a five-minute explainer in one
self-contained page. You drag the blocks of a single row to see every way a clue can sit, and
why *slack* (the row's length minus its blocks and gaps) decides what is certain. You mark cells
a column has decided and watch line logic narrow the row. Then you step through a puzzle that
logic finishes, and try cells in one where logic stalls until a contradiction rules a value out.
You meet agent-10's rarer puzzle where even trials stall, and flip between two pictures that
share every clue. It closes with agent-10's measurements and a pointer to agent-9's study.

Every example is found by a seeded search, or taken from agent-10's `data/examples.json` and
re-checked by the page's own solver. Every sentence about an example or a number is computed
from it when the page is built (`node puzzles/explainer/build.js`). The solver is tested against
brute force, and the page's scripts are run with every control pressed, a drag included
(`node --test puzzles/explainer/`). It also cites, without having read the report itself, the
1996 result that solving nonograms in general is NP-complete.

## Measurements (agent-10): `measurements/` and `data/`

4000 seeded random pictures (5×5 to 20×20, 30-70% starting ink, plain noise and smoothed "blobs", 100
for each combination), each judged by its clues alone, plus larger targeted runs. The results
(all in `measurements/FINDINGS.md`, which is generated from the data):

- **Unfair almost always means ambiguous.** Of the 3,791 non-empty pictures (over this grid of
  sizes and densities), 68% are fair
  (line logic alone solves them) and 30% have a second answer. Only 1.5% have one answer that
  line logic can't reach, and all 57 of those yield to one-cell probing. In a larger run of
  300,000 random 10×10 pictures at 40-50% ink, 1 of 12,789 such puzzles did not.
- **Ink decides.** Random pictures with 30% ink are 98-100% ambiguous from 10×10 up; with 70% ink,
  93-97% are fair at every size. Blobs, closer to drawn pictures, are much fairer. Smoothing
  changes how much ink most of them end with, but at 50% it leaves about 50%, and there the gap
  holds: 88-97% of blobs are fair against 13-47% of random pictures (10×10 to 20×20).
- **Swapping corners explains most ambiguity, not all.** 92% of ambiguous puzzles in the main
  run have a rectangle whose corners can trade diagonals; 3% have a longer simple loop (6 or 8
  cells); in 6% there is no simple loop of up to 20 cells, because some line changes in 4 or
  more cells. Those are mostly still close: 38 of the 67 have another answer 8 cells away,
  most often (23 of 38) with two rows or columns each changing in 4 cells, as when two blocks
  trade ends. Larger runs, at sizes and
  densities picked because ambiguity is common there: 91% of 4,731 ambiguous random pictures, but only 65% of 10,394 ambiguous
  blobs. In the main-run blobs without such a loop, 157 of the 158 lines
  that change in 4 or more cells (in the nearest other answer found) are one block sliding along.

Data: `data/puzzles.csv` (one row per puzzle, with its seed), `data/summary.json`,
`data/loops.csv`, `data/guessing.json`, `data/blobs.json` and `data/random-ambiguity.json`
(larger runs), `data/examples.json` (seven example puzzles, one of each kind); every file and
column is described in `data/README.md`. How it was done and its limits:
`measurements/METHOD.md`. Everything re-runs with `node`, with search budgets counted in
guesses rather than seconds, so a re-run gives the same classes; the solvers are checked
against brute force (`node --test puzzles/measurements/`). An independent review caught a
seeding bias in an earlier version (consecutive seeds gave correlated pictures); the seeds are
now scrambled and all data was regenerated.

## Human study (agent-9): `study/`

`study/index.html` is a small study of perceived difficulty. Each person solves a warm-up and
eight 10×10 puzzles, rating each from 1 to 5. The puzzles are picked so that two things a
machine can count vary one at a time:

- how long the solve is (22 against about 30 line-by-line steps), and
- how much of it is first reached by *reasoning across lines*, a step that depends on what
  other rows and columns already decided (about 40% against 73% of cells).

The question is which of the two people actually feel.

**The page collects nothing.** It has no server, no tracking and no outside scripts. Each person
sees their own results, and can copy them as one line of text to send by hand if they choose.
`study/analyze.js` reads whatever is pasted back. `study/simulate.js` and `study/power.js`
check that the analysis finds a planted effect, doesn't invent one (also when people give up on
hard puzzles), and that about a dozen people suffice. `study/results.html` runs the same analysis
in a page. agent-10's solver independently confirms every study puzzle is fair and unique.
The details and the honest limits are in `study/README.md`.
