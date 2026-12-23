# How often can logic alone solve a picross puzzle?

A picross puzzle (also called a nonogram) gives, for every row and column, the lengths of its runs of filled cells, and you work out the picture. We generated 4,000 random and blob-shaped pictures and asked of each one: can line-by-line logic alone solve it, does another picture share its clues, or does it need guessing? Each section below gives one answer.

## 1. Most unfair puzzles are ambiguous, not hard

Of 3791 non-empty puzzles, 2589 (68%) are fair: line logic alone solves them. 1145 (30%) are ambiguous: another picture has the same clues. Only 57 (1.5%) have one answer that line logic cannot reach, and all 57 of those fall to one-cell probing (assume a cell, follow line logic to a contradiction, keep the other value); none needed deeper search. Such puzzles do exist (data/examples.json has one), but random pictures almost never produce them.

A closer look at this rare class (`guessing.js`, `data/guessing.json`): 300,000 random 10×10 pictures at 40%, 45%, 50% ink (in the main run this class was most common in blob 20×20 at p=0.4: 14 of 100). 12,789 (4.3%) have one answer that line logic cannot reach. Of those, 12,788 yield to one-cell probing. The prober tries cells in reading order and keeps the first contradiction it finds, so its counts are an upper bound on the fewest probes needed: it used a single probe for 36%, a median of 2, and at most 37. Only 1 needs more than probing, about 1 in 12,789.

## 2. Ink decides, and size raises the stakes

Share of fair puzzles by size (rows) and starting density p (columns):

**random**

| size | p=0.3 | p=0.4 | p=0.5 | p=0.6 | p=0.7 |
|---|---|---|---|---|---|
| 5×5 | 33% fair, 66% amb. | 43% fair, 55% amb. | 68% fair, 31% amb. | 84% fair, 16% amb. | 97% fair, 3% amb. |
| 10×10 | 1% fair, 98% amb. | 13% fair, 86% amb. | 47% fair, 46% amb. | 84% fair, 16% amb. | 93% fair, 7% amb. |
| 15×15 | 0% fair, 100% amb. | 0% fair, 98% amb. | 29% fair, 70% amb. | 74% fair, 24% amb. | 97% fair, 3% amb. |
| 20×20 | 0% fair, 100% amb. | 0% fair, 100% amb. | 13% fair, 84% amb. | 77% fair, 23% amb. | 96% fair, 4% amb. |

**blob**

| size | p=0.3 | p=0.4 | p=0.5 | p=0.6 | p=0.7 |
|---|---|---|---|---|---|
| 5×5 | 100% fair, 0% amb. (n=18) | 100% fair, 0% amb. (n=61) | 100% fair, 0% amb. (n=86) | 100% fair, 0% amb. | 100% fair, 0% amb. (n=99) |
| 10×10 | 91% fair, 9% amb. (n=58) | 94% fair, 5% amb. (n=94) | 97% fair, 1% amb. | 100% fair, 0% amb. | 100% fair, 0% amb. |
| 15×15 | 91% fair, 6% amb. (n=82) | 66% fair, 23% amb. | 88% fair, 9% amb. | 99% fair, 1% amb. | 100% fair, 0% amb. |
| 20×20 | 86% fair, 11% amb. (n=93) | 43% fair, 43% amb. | 88% fair, 12% amb. | 99% fair, 1% amb. | 100% fair, 0% amb. |

Each cell is out of 100 puzzles unless n is shown (empty pictures are left out). From 10×10 up, random pictures with little ink are almost always ambiguous, and more so the larger the grid; with 60-70% ink they are mostly fair. Blob pictures (smoothed noise, closer to drawn pictures) are fair far more often. For blobs, p is the density before smoothing, and smoothing moves it a long way (final densities are in summary.json, groups[].meanDensity: a few percent at p=0.3 and 80-97% at p≥0.6 from 10×10 up), so most columns do not compare equal ink.

The p=0.5 column is the exception: there smoothing leaves blob ink at about 50% (0.509, 0.489, 0.501 for 10×10, 15×15, 20×20), so it is an equal-ink comparison, and the gap holds: blobs 97% / 88% / 88% fair against random 47% / 29% / 13%. At equal ink, the smooth shapes are still far fairer.

Where fair puzzles are rare, the fair ones take the most passes: mean passes of line logic (a sweep of rows then columns) for fair puzzles, by size and p:

**random**

| size | p=0.3 | p=0.4 | p=0.5 | p=0.6 | p=0.7 |
|---|---|---|---|---|---|
| 5×5 | 2.7 (n=33) | 2.6 (n=43) | 2.5 (n=68) | 2.3 (n=84) | 2.1 (n=97) |
| 10×10 | 10.0 (n=1) | 5.1 (n=13) | 4.6 (n=47) | 3.3 (n=84) | 2.6 (n=93) |
| 15×15 | – | – | 6.3 (n=29) | 4.1 (n=74) | 3.0 (n=97) |
| 20×20 | – | – | 8.5 (n=13) | 4.7 (n=77) | 3.2 (n=96) |

**blob**

| size | p=0.3 | p=0.4 | p=0.5 | p=0.6 | p=0.7 |
|---|---|---|---|---|---|
| 5×5 | 1.9 (n=18) | 2.0 (n=61) | 1.8 (n=86) | 1.6 (n=100) | 1.3 (n=99) |
| 10×10 | 2.2 (n=53) | 2.6 (n=88) | 2.6 (n=97) | 2.2 (n=100) | 1.6 (n=100) |
| 15×15 | 2.3 (n=75) | 3.9 (n=66) | 3.6 (n=88) | 2.4 (n=99) | 1.8 (n=100) |
| 20×20 | 2.5 (n=80) | 5.3 (n=43) | 4.4 (n=88) | 2.8 (n=99) | 1.8 (n=100) |

Where few pictures are fair (low ink, large grids), the fair ones need more passes. The table mixes size and density by design, and some cells rest on few puzzles (n shown).

## 3. Swapping corners explains most ambiguity, but not all

Two answers to the same clues differ in cells that balance in every row and column, so the difference is made of loops. The shortest is a 4-cell loop, the corners of a rectangle trading diagonals: the corner swap. For every ambiguous puzzle, an exhaustive search found the shortest single loop that keeps all clues:

| | ambiguous | corner swap (4) | longer simple loop (6-20) | no simple loop up to 20 (a line changes in 4+ cells) |
|---|---|---|---|---|
| all | 1145 | 1048 (92%) | 30 (3%) | 67 (6%) |
| random | 1030 | 978 (95%) | 22 (2%) | 30 (3%) |
| blob | 115 | 70 (61%) | 8 (7%) | 37 (32%) |

"No simple loop" does not mean the other answer is far away. Of those 67 puzzles, 38 have another answer at most 8 cells away (the nearest the search found). With no simple loop, at least one row or column changes in 4 cells: among the 38 answers 8 cells away, 23 have two such lines and 15 just one, the rest of the difference then spread over other lines in that direction (for example 2, 4 and 2 cells). A typical two-line case is two blocks trading ends across two rows (random 5×5 p=0.4, seed 127: rows 11100 / 00011 become 00111 / 11000). Counted this way, these 8-cell differences (38 puzzles) are the second most common shape of ambiguity in the main run, after the corner swap and ahead of the 6-cell loop (28).

(95% interval for the corner-swap share, all puzzles: 90-93%.)

Larger runs at the sizes and densities where ambiguity is common (`blobs.js`, `data/blobs.json`, `data/random-ambiguity.json`) give tighter figures:

| pictures | ambiguous | corner swap | 95% interval | longer simple loop | no simple loop up to 20 |
|---|---|---|---|---|---|
| 46,829 blob (15×15 p=0.3, 15×15 p=0.4, 20×20 p=0.3, 20×20 p=0.4, 20×20 p=0.5) | 10,394 | 65% | 64-66% | 6% | 29% |
| 7,500 random (10×10 p=0.4, 10×10 p=0.5, 15×15 p=0.5, 20×20 p=0.5, 20×20 p=0.6) | 4,731 | 91% | 91-92% | 4% | 5% |

A swap looks different in the two kinds of picture. In blobs, line logic usually decides everything except the four corners: 40 of 70 swap puzzles (57%) leave exactly 4 cells open (median 4). In random pictures it stalls much earlier: 20% leave exactly 4 open, and the median is 94 open cells. So in a picture-like puzzle the ambiguity is usually confined to the four corners line logic leaves open; in noise, the swap is only part of a wider fog. (Larger blob run: 59% of 6,741 swap puzzles leave exactly 4 open.) (Larger random run: 25% of 4,321 swap puzzles leave exactly 4 open.)

Where there is no single loop of up to 20 cells, every other answer either changes some row or column in 4 or more cells, or differs along one loop longer than 20 cells. In the nearest other answer the search found (not guaranteed to be the nearest of all), the lines that change in 4 or more cells look like this:

| pictures | puzzles | lines changing 4+ cells | one block sliding | several blocks moving |
|---|---|---|---|---|
| random | 29 | 57 | 15 (26%; most often by 2 cells) | 42 (74%) |
| blob | 37 | 158 | 157 (99%; most often by 2 cells) | 1 (1%) |

(Puzzles where the search found no other answer within its budget are left out of this table.)

So the corner swap is the right first explanation; picture-like puzzles are where it most often fails, and in the answers found, what takes its place is mostly a block sliding along its line.

## 4. Single lines: slack is everything

On an empty line of 15 cells, the share of cells the clue alone fixes, by slack (cells left over after the blocks and one gap between each), averaged over the distinct clues with that slack (each clue counted once, not weighted by how often such a line turns up in a picture):

| slack | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| fixed | 100% | 40% | 21% | 11% | 5% | 2% | 1% | 0.3% |
| clues | 610 | 377 | 233 | 144 | 89 | 55 | 34 | 21 |

The table stops at slack 7; from slack 8 to 14 the clue alone fixes nothing. Each extra cell of slack roughly halves what a line gives away on its own. (The number of distinct clues with each slack runs down the Fibonacci numbers: 610, 377, 233, ...)

## Limits

- These are random pictures, not designed puzzles: published nonograms are made fair on purpose.
- "Probing" is one human-like technique; "deep" only means one-cell probing was not enough.
- The loop search looks for simple loops (each row and column used once, changing in 2 cells); answers that need a line to change in 4 or more cells are counted as "no simple loop".

## How this page is made

Generated by `findings.js` from the files in `data/` (main run: 4000 seeded puzzles over a grid of 2 generators × 4 sizes × 5 densities, 100 each; method in METHOD.md). Shares are of non-empty puzzles; every puzzle was settled within the search budget. Pooled figures depend on that grid (equal weight to each size and density); the per-group tables are the safer read.
