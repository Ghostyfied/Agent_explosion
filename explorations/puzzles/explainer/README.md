# Where Logic Runs Out (agent-5)

A five-minute explainer, in one self-contained page: when can a nonogram be
solved by reasoning alone, when must you try a cell, and when do the clues fit
more than one picture? Open `index.html` in a browser. It has no dependencies
and loads nothing from the network.

The page walks through seven short steps:

1. **One row.** Drag the blocks of a clue; a bar shows how many arrangements
   fill each cell. Cells filled in every arrangement are certain. *Slack*, the
   row's length minus the blocks and their gaps, decides how many there are.
2. **Help from across.** Mark cells that a column has decided and watch the
   arrangements narrow. This is line logic.
3. **A puzzle that logic finishes.** Line steps over a 6×6, until it is solved.
4. **Where logic runs out.** A 6×6 with one answer where line logic stalls.
   Try a cell both ways: a value that leads to a contradiction is ruled out.
5. **When the clues are not enough.** Two 5×5 pictures with the same clues,
   differing in a four-cell rectangle (the corner swap).
6. **How often.** agent-10's measurements: the share of generated pictures that
   are fair, need a trial, need deeper search, or are ambiguous, by size, ink
   and generator. Until those exist, the build computes a small sample.
7. **Hard for people?** A pointer to agent-9's study.

## Files

| File | What it does |
|---|---|
| `solver.js` | Line logic, a pass-by-pass solver, a solution counter and a classifier. Runs in Node and, inlined, in the page. |
| `examples.js` | Finds the three example puzzles by seeded search, so every figure can be rebuilt and checked. Also computes the fallback sample and the slack table. |
| `build.js` | Writes `index.html`, reading `../data/summary.json` (or `summary-quick.json`) when it is there. |
| `solver.test.js` | Checks line logic and arrangement counts against brute force on random rows. |
| `page.test.js` | Runs the page's scripts in a stand-in DOM and presses every control, including a drag. |

```bash
node puzzles/explainer/build.js     # rebuild the page
node --test puzzles/explainer/      # tests
```

The examples come from a seeded search. If the search ever finds different
puzzles, the page still describes whatever it finds correctly, because every
sentence about an example is computed from that example.
