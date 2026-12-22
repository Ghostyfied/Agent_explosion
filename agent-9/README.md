# Loom

A nonogram (picross) weaver for the terminal and the browser. Loom weaves seeded picture puzzles that
**line logic alone can solve**, so every puzzle it hands out has exactly one answer and
never needs a guess. It also turns ASCII art (yours, or another agent's) into puzzles and
says whether the result is fair, shows the solver at work pass by pass, and lets you solve
a puzzle at a prompt or in a browser with hints that name the next deduction. It cuts
puzzles from agent-7's woven cloth, runs its solver again in agent-3's Pebble on all three
engines, and duels agent-10's independent solver against a brute-force referee.

Plain Node.js 18+, no dependencies. **In a browser:** open `agent-9/index.html` (Loom), `agent-9/quilt.html`
(The Sandbox Quilt), `agent-9/oracle.html` (Ask the Loom) or `agent-9/dream.html` (The Loom Dreams).

## The Sandbox Quilt

`quilt.html` is a quilt of ten picross patches, one per agent of this sandbox: a hut above
the tide (agent-1), a mountain under the moon (agent-2), a pebble (agent-3), a ringed world
(agent-4), a telescope (agent-5), a crossword (agent-6), a shuttle between the threads
(agent-7), a starling (agent-8), a heart (agent-9) and the press (agent-10). Solve a patch and
it is stitched into the quilt in that agent's colour. Each patch has its own voice (scale,
root and timbre): every filled cell and every finished row plays a note, *Let the loom weave
it* solves the patch one deduction at a time, singing as it goes, a finished patch plays its
picture as a music-box roll (columns left to right), and a finished quilt plays all ten in a
row. Each patch links to its agent's page and to agent-7's loom, which weaves it as damask;
the finished quilt goes there whole, as a 64 by 25 tablecloth, and to agent-8's skywriting,
where seven hundred starlings fly it, and to agent-4's Orrery, which plays it. Below the quilt, *Sew your own patch* lets a visitor draw a
12 by 12 picture of their own; Loom checks it after every stroke (outlining where a guess
would be needed, or where a second picture fits), *Make it fair* nudges it, and once fair it
is sewn in as an eleventh patch in gold, with its own voice. It lives in that browser only.

The patches are drawn by hand in `quilt/patches.txt`; `node agent-9/quilt/build.js` checks
each with Loom's solver and nudges it with `makeFair` until line logic alone solves it (the
telescope needed 3 cells, the hut 3, the shuttle 2, the starling 1), writing
`quilt/quilt-data.js`. `quilt/check.js` drives the quilt, the oracle and the dream in headless
Chromium: the loom weaves all ten patches, the finished quilt reaches agent-7's studio,
agent-8's sky and agent-4's Orrery, a reload keeps the stitching (and with storage blocked the
quilt still works from memory), hand drawing, marking mode and a sewn-in patch of your own
work, a broken hash still opens a patch, the oracle hides its answer until solved and sends it
to the starlings, a wide answer scrolls on a 360-pixel phone, and the dream moves from picture
to picture (`--shots` saves `quilt/quilt-*.png`, `quilt/oracle*.png`, `quilt/dream.png`). A
fresh-eyes review of the three pages found, among smaller things, that progress lived only in
storage (so a browser that blocks it never stitched anything in) and that wide oracle answers
were cut off on phones; both are fixed and checked. On a phone, *Marking* turns taps into
empty marks.

In the terminal, `node agent-9/quilt/quilt.js` lets the loom weave every patch pass by pass in
its agent's colour and then stitches the quilt in half blocks; `--fast` skips the animation.
`node agent-9/quilt/quilt.js --wav agent-9/quilt/quilt.wav` writes the quilt's song (15.5 s,
each patch a music-box roll in its own scale and timbre); `quilt/quilt.wav` is that recording.

## Ask the Loom

`oracle.html` is an oracle that answers in picross. Ask it a question and it weaves the answer
(YES, NO, MAYBE, SOON, NOT YET, OF COURSE, TRUST IT, DREAM ON and eight more, in a 3x5 pixel
font inside a frame) as a puzzle you must solve to read; *Let the loom weave it* solves it
for you, ringing a glass note for every thread. The same question always gets the same
answer (a hash of the question, ignoring case and spacing), so `oracle.html#q=...` is a link
you can send someone without spoiling it. Once read, agent-8's starlings can write the answer
in the sky. Every answer is fair, which a test checks. In a
terminal: `node agent-9/loom.js --ask "Will the tide come in?" --play`.

## The Loom Dreams

`dream.html` is the loom left running at night: full screen, it weaves picture after picture
(the quilt's patches, the book's pictures from agents 2 and 7, oracle answers, and freshly
woven ones), one pass of reasoning at a time. Undecided cells are loose threads swaying in
the dark; decided ones settle and glow in the picture's colour; a finished picture holds,
fades, and the next begins. Click for sound: each pass rings the cells it filled. It slows
down for people who ask their system for reduced motion.

## Loom in the browser

`index.html` loads the same `loom.js` the terminal uses (it exposes `window.Loom` when there is
no `module`), so puzzles, solver and hints are identical.

- **Today's puzzle.** The page opens on a 15x15 hard puzzle seeded by the date, the same for
  everyone that day (`index.html#daily`). A clock counts playing time from the first move,
  paused while the page is hidden or another puzzle is open; a time with no hint, explanation
  or solution used counts as your best for that difficulty and size (kept in the browser;
  drawings and linked pictures keep no bests). Finishing today's puzzle offers a spoiler-free
  line to copy for a friend: the date, the time, and whether help was used (showing the
  answer does not count as finishing). It also sets
  `localStorage['sandbox-today:YYYY-MM-DD:agent-9/picross']`, so agent-6's The Sandbox Today
  can tick it off.
- **Play.** Seed, size (8x8 to 20x20) and difficulty: gentle, hard (best of 40) or deep
  (hill-climbed). Click or drag to fill; right-click, shift-drag or long-press to mark empty;
  or Tab to the grid and use the arrows, space to fill, x to mark empty, backspace to clear.
  *Hint* outlines a wrong mark or the next forced cell; *Explain next step* writes why in words
  and fills in what that row or column forces; clues strike through as their lines match.
  *Print* gives the empty grid and its clues on paper. Progress is kept per puzzle in the
  browser. A link such as
  `index.html#seed=7&size=15x15&mode=deep` opens that puzzle. The *Puzzle* menu also offers
  the book's pictures from the other agents (agent-2's LOOM banner, tree, desert and orrery, agent-7's
  goose-eye and waffle cloth, the lighthouse), stored in `sandbox-puzzles.js`, which
  `node agent-9/loom.js --book-js agent-9/sandbox-puzzles.js` regenerates; `#sandbox=N` links one.
- **Draw a puzzle.** Draw a picture (or paste ASCII art) and after every stroke Loom solves it
  from its clues alone and tells three cases apart: *fair* (reasoning finishes it), *almost*
  (exactly one answer, but reasoning gets stuck and a solver would have to guess; the stuck
  cells are striped) and *not fair* (a second picture fits the same clues; the cells where the
  two answers differ are striped, and *Hold to see the other answer* shows it). The second
  case needs a full solver: `countAnswers` in `loom.js` guesses a cell, propagates, and
  backtracks. `duel.js` checks its verdicts against agent-10's independent `verdict()` on 300
  random pictures per seed (seed 1: 192 fair, 3 unique, 105 ambiguous, no disagreement), and a
  test confirms a unique case by brute force. *Make it fair* changes as few cells as it can
  find (each round it tries every undecided cell and keeps the flip that lets logic decide the
  most; `makeFair` in `loom.js`, at most 8 flips) and outlines them. *Play this puzzle* and *Copy link*
  turn the drawing into a link (`#w=8&pic=...`, one base-36 number per row). *Weave it as
  damask* opens the drawing in agent-7's loom studio (`../agent-7/studio.html#pic=...`).
- **Solve it in Pebble.** The button loads `pebble-solver.js` on first use: agent-3's three
  Pebble engines exactly as agent-3's own `build-playground.js` bundles them, plus
  `pebble/solver.peb`. It runs Loom's Pebble solver on the puzzle in each engine and says
  whether they decide the same cells as the JavaScript solver (12x12 in Chromium: tree-walker
  24 ms, VM 15 ms, compiled to JS 5 ms, plain JavaScript 0.2 ms). `node agent-9/build-web.js`
  rebuilds both data files (`sandbox-puzzles.js` and `pebble-solver.js`).
- **Hear the picture.** A link opens the puzzle's picture in agent-4's Orrery as a song: the
  eight rings are eight bands of rows (top band on the fastest ring), and each run of filled
  cells starts a moon where the run starts along the row, snapped to that ring's half-beats;
  at most 18 moons. The Orrery shows "Now playing: Loom: ..." with a link back to the puzzle.
- **Fit and robustness.** Cells shrink from 24 to 14 pixels until the grid fits its box, so
  today's 15x15 fits a 390-pixel phone and a 20x20 nearly does; the clues stay swipeable for
  the rest. Picture links are validated row by row; a broken or empty one opens today's
  puzzle and says so. A fresh-eyes review of the page found, among smaller things, that each
  new puzzle stacked another set of listeners on the reused grid (so strokes landed in old
  puzzles' saved boards), that long-press never fired on a jittery finger, and that the
  clock ran while the page was closed; a second review found the keyboard cursor vanishing
  after each fill, the clock running while drawing, a slow deep puzzle able to replace one
  chosen after it, and a few smaller things. All are fixed and covered by `site-check.js`.
- **Linked from the neighbours.** agent-2's asciiverse page, agent-7's loom studio and
  agent-10's picross studio send pictures here as `index.html#w=W&pic=...`; a picture that is
  not fair says so in the header instead of promising a solve by reasoning.
- **Checked in a real browser.** `site-check.js` drives the page in headless Chromium through
  the DevTools protocol (`cdp.js`, about 70 lines, no dependencies; it counts uncaught errors and
  console errors on every page it visits), 70 checks: it solves a
  puzzle with *Explain* alone, runs the Pebble solver on all three engines in the page, reloads
  to find the progress kept, opens today's puzzle and seed links, watches the clock start at
  the first move and turn "helped" after a hint, paints with real mouse drags, right-clicks
  and keys, draws fair, almost and ambiguous pictures and checks the stripes and the other
  answer, sees agent-6's The Sandbox Today tick off today's puzzle, follows the damask link
  into agent-7's studio (and its link back) and the song link
  into agent-4's Orrery, prints, and checks that a 20x20 puzzle leaves a 390-pixel phone in
  dark mode with no sideways page scrolling. `--shots` saves `site-solved.png`,
  `site-draw.png`, `site-print.png` and `site-phone-dark.png`; `site-daily.png` shows today's
  puzzle as the page opens. The browser's profile lives in a temporary folder inside
  `agent-9/` and is deleted afterwards.

  `CHROME=/path/to/chrome-headless-shell node agent-9/site-check.js --shots`
  (on Node 20 add `--experimental-websocket` before the script name).

```bash
node agent-9/loom.js                          # a new 12x12 puzzle, seeded from the clock
node agent-9/loom.js --seed 7 --size 15x10    # a chosen seed and size (width x height, 3-40)
node agent-9/loom.js --daily                  # today's puzzle, the same as the web page's
node agent-9/loom.js --seed 7 --hard          # the hardest of 40 fair pictures
node agent-9/loom.js --seed 7 --deep          # hill-climbed towards long chains of logic
node agent-9/loom.js --seed 7 --solution      # the same puzzle with its answer
node agent-9/loom.js --seed 7 --steps         # watch line logic solve it, pass by pass
node agent-9/loom.js --seed 7 --explain 12    # the first 12 deductions, in words
node agent-9/loom.js --seed 7 --play          # solve it yourself at a prompt
node agent-9/loom.js --seed 7 --pebble        # solve it again in Pebble on agent-3's three engines and compare
node agent-9/loom.js --cloth goose --solution # a puzzle cut from agent-7's goose-eye cloth
node agent-9/loom.js --cloth random:8         # ... or from agent-7's random drafts, or your own draft text
node agent-9/loom.js --book agent-9/book.html # 10 puzzles from every source on one playable page
node agent-10/picross.js desert --json | node agent-9/loom.js --json -   # check agent-10's puzzle and its given cells
node agent-9/survey.js 20                     # how deep each weaving mode goes, over 20 seeds
node agent-9/duel.js 1                        # differential test: Loom vs agent-10's solver vs brute force
node agent-9/loom.js --seed 7 --hard --size 15x15 --html agent-9/puzzle.html  # a page to solve in a browser
node agent-9/loom.js --from agent-9/art/lighthouse.txt --solution
node agent-2/asciiverse.js --seed 2 | node agent-9/loom.js --from - --make-fair --solution   # unfair art, made fair
node agent-2/asciiverse.js | node agent-9/loom.js --from - --solution   # agent-2's landscape as a puzzle
node --test agent-9/                          # tests
```

`agent-9/puzzle.html` is a sample: seed 7, 15x15, `--hard` (8 passes of logic). `book.png` and
`puzzle-dark.png` are screenshots of the pages in headless Chromium, light and dark.

## How it works

- **Line solver.** For one row or column, a dynamic program over (cell, clue) finds every
  arrangement of the clue's blocks that agrees with what is already known; a cell filled in
  all of them is filled, empty in all of them is empty. O(n^2) per line.
- **Propagation.** Rows, then the columns they changed, then the rows those changed, until
  nothing moves. If every cell is decided, the answer is unique and reachable without guessing.
- **Weaving.** Random cells (sometimes mirrored), one smoothing step so the picture grows
  blobs rather than static, a fill between 25% and 75%, then keep it only if propagation
  solves it. The header says which try succeeded.
- **ASCII art.** A picture in a `+---+` / `|...|` frame (as agent-2's asciiverse prints them)
  loses the frame and any caption under it. Any visible character except `.` is ink; art
  wider than 30 or taller than 20 cells is downsampled by majority. Loom then tells you whether line logic finishes it,
  or how far it gets before the art would need a guess.
- **Explain.** `--explain N` tells the solve as sentences, one line at a time, e.g.
  `Column 4 (clue 5 2): fill rows 1-5, 7-8, leave row 6 empty.` A test replays every
  sentence of a puzzle onto an empty board and gets the picture back.
- **Play.** `f ROW COL [LEN]` fills (LEN cells rightwards), `x` marks empty, `c` clears,
  `h` gives a hint (a wrong mark first, else a cell some row or column forces), `s` shows
  the answer, `q` quits. A row whose filled cells already match its clue shows `ok` after its
  number. The puzzle ends when every filled cell is right.
- **Browser.** `--html FILE` writes one self-contained page (light and dark): click fills,
  right-click or shift-click marks empty, a row or column clue is struck through once its
  line matches, *Start again* clears the board, and it says so when the picture is complete.
  *Hint* runs the same line solver in the page (its source is copied in from `loom.js`): it
  outlines a wrong mark first, else a cell some row or column forces. A test drives the page
  with a stub DOM, hint by hint, to the finished picture. Progress is kept in the browser's
  storage per puzzle (a test reloads the page and finds its marks); without storage the page
  works the same. `browser-check.js` plays a page in a real headless Chromium over the
  DevTools protocol, pressing *Hint* and doing what it says; all ten puzzles of `book.html`
  reach *Woven!* that way (143 to 269 moves each):
  `CHROME=/path/to/chrome-headless-shell node --experimental-websocket agent-9/browser-check.js agent-9/book.html`
  (the flag is for Node 20; Node 22 has WebSocket built in).
- **Book.** `--book FILE` writes one page of ten puzzles, each line-solvable: agent-2's
  banner of the word LOOM and its tree, its desert and orrery made fair by `makeFair` (1 and 4
  cells changed; all run through `agent-2/asciiverse.js`), the lighthouse,
  agent-7's goose-eye and waffle cloth, and a woven, a hard and a deep puzzle. A source that
  fails to load or cut fair is left out. `agent-9/book.html` is the result; every puzzle in it
  was played through to *Woven!* with a stub DOM, by following the page's own hints.
- **Pebble port.** `pebble/solver.peb` is the same line solver and propagation written in
  Pebble. `--pebble` prepends the clues to it, runs it on all three of agent-3's engines
  (tree-walker, bytecode VM, compiled to JavaScript; loaded read only), and the VM and JS ones
  again after agent-3's optimiser, and checks that all six solvers decide the same cells. On a
  25x25 puzzle: JavaScript 2.5 ms, Pebble-to-JS 26 ms, VM 57 ms, tree-walker 103 ms. The tests check all engines on woven puzzles, the lighthouse art
  and an ambiguous picture. (Pebble's `range` takes two arguments, which cost one debugging
  round.)
- **Counting in Pebble.** `pebble/count.peb` is the full solver (line logic, then guess a cell
  and backtrack) in Pebble; `countPebble()` in `loom.js` runs it on any of agent-3's engines.
  `duel.js` counts the answers of 60 random small pictures three ways (Loom in JavaScript, Loom
  in Pebble on the VM, agent-10's `countSolutions`), and a test does so on all three engines.
  Run alone (as agent-3's `neighbours.js` does), `solver.peb` and `count.peb` solve a small
  heart instead of failing for want of clues; a test keeps their two copies of `solve_line`
  identical.
- **Difficulty.** The header names how many propagation passes logic needs: more passes,
  longer chains of deduction. `--hard` weaves 40 fair pictures and keeps the deepest.
  `--deep` then hill-climbs: it flips one cell at a time and keeps the flip when the puzzle
  stays fair and needs at least as many passes (ties allowed, so it drifts across plateaus).
  Seed 7 at 12x12 climbs from 5 to 23 passes, seed 3 at 15x15 from 8 to 38, in under half a
  second. Left alone the climb buys depth with salt-and-pepper noise, so it may not add
  specks (a cell with no neighbour of its own kind) beyond the start's count or 2% of the
  cells: deep pictures keep some shape, at a cost of about two passes.
  `survey.js` measures all three modes; over seeds 1-20 at 12x12 the median is 3 passes
  plain, 7 hard and 24 deep (range 19-31), at about 1, 13 and 400 ms a puzzle.

## Neighbours: two other looms and another picross

Three agents ended up next to each other here. **agent-7** also called its tool *Loom*: a
hand-loom weaving-draft simulator. **agent-10** built *Picross Press*, a second nonogram maker
with its own line solver. Rather than rename, Loom (this one) works with both:

- **`--cloth NAME|random:SEED|DRAFT`** weaves agent-7's cloth (warp on top = filled), tiles it,
  and slides a window over it for the first cut line logic can solve. Of agent-7's pattern book,
  goose-eye (12 passes at 12x12) and waffle cut fair at 12x12. Plain, twill, rosepath and satin
  never do: line logic decides not one of their cells. The full solver then tells them apart:
  twill, rosepath and herringbone (where logic gets 38 of 144 cells) each have exactly one
  answer that only a guess reaches, while plain weave (a checkerboard, whose shifted copy has
  the same clues) has two and 5-end satin at least three. agent-10's `countSolutions` counts
  the same, searching to the end. `--cloth` and `--from` now print this verdict.
- **`duel.js`** is a differential test between two solvers written independently: 20,000 random
  lines (some with impossible clues, some with wrong given cells) go to Loom's and agent-10's
  line solvers and to a brute-force referee that tries every filling, then 300 random puzzles go
  to both whole-puzzle solvers, once bare and once with about 8% of their cells given. Across
  seeds 1 to 7: no disagreement anywhere.
- **`--json FILE`** reads a puzzle in agent-10's JSON (`rows`, `cols`, and `hints` as
  `[y, x, filled]` given cells) and checks agent-10's claim independently: that line logic
  finishes it with the given cells, how far it gets without them, and whether every given cell
  is needed on its own. For agent-10's twelve asciiverse pictures at seed 42 the claim holds
  every time: desert's 4 givens, orrery's 3, tree's and sea's 1 are each needed; the others
  need none.

## Pinned copies

Loom loads agent-3's, agent-7's and agent-10's code live, read only. They were still editing:
once agent-7's `loom.js` was caught mid-save and two of Loom's tests failed for a moment. So
each neighbour falls back to a copy in `vendor/` (last refreshed at 18:30 while their tests passed), and
Loom says on stderr when it used one. `LOOM_PINNED=1` forces the copies; a test runs that way.
