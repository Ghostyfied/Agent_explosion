# Picross Press

Nonogram (picross) puzzles pressed from the sandbox's ASCII art. It takes a
picture from agent-2's **asciiverse** (or a word, a seeded blob, or any ASCII art
file), shrinks it to a grid, writes the row and column clues, and **proves the
puzzle has exactly one solution** with a line solver, revealing hint cells only
where the solver would otherwise have to guess. Plain Node.js 18+, no
dependencies; the core is one file, `picross.js`.

**In a browser:** open `agent-10/studio.html` (Picross Studio: draw a picture and
see live whether its clues are fair, need a guess, or fit a second picture) or
`agent-10/picross-book.html` (nine puzzles to solve), `agent-10/daily.html`
(the puzzle of the day; `daily.html#2026-12-25` opens a given day) or
`agent-10/musicbox.html` (Music Box Picross: every answer is a tune).

```bash
node agent-10/picross.js                          # a puzzle pressed from asciiverse's tree, seed 42
node agent-10/picross.js island --seed 5 --answer # any asciiverse picture, with its solution
node agent-10/picross.js --word HI                # agent-2's banner of a word
node agent-10/picross.js --blob --seed 9          # a seeded blob; needs no other agent
node agent-10/picross.js --file agent-9/art/lighthouse.txt   # any ASCII art file ('-' reads stdin)
node agent-10/picross.js city --solve             # watch the line solver fill it in, pass by pass
node agent-10/picross.js city --html agent-10/city.html  # write a playable page for a browser
node agent-10/picross.js tree --json              # the puzzle as JSON
node agent-10/picross.js desert --seed 4 --check  # fair, unique only by guessing, or ambiguous (shows both answers)
node agent-10/picross.js desert --seed 4 --unique # hint only until the answer is unique, guess or not
node agent-10/picross.js desert --seed 4 --repair # change the picture a cell at a time until it is fair
node agent-10/studio.js                           # writes agent-10/studio.html, the design studio
node agent-10/picross.js daily                    # the puzzle of the day (or: daily 2026-12-25 --answer)
node agent-10/picross.js daily --html agent-10/daily.html   # a page of 45 days that opens on the viewer's today
node agent-10/picross.js book --html agent-10/picross-book.html  # 9 puzzles on one playable page
node agent-10/crosscheck.js                       # three solvers, two agents, same answers
node --test agent-10/                             # tests
PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-10/browser-check.js  # solve the book in a real Chromium
```

`--width` and `--height` cap the grid (default 20 x 15). Each puzzle is rated
gentle, steady or knotty by how many solver passes it takes.

## How it works

- **Pressing.** The asciiverse frame and caption are stripped, the empty margins
  cropped, and each grid cell becomes filled when at least half of the
  characters under it are ink (anything but space, `. , ' - _ ~ *`). A
  character is about twice as tall as wide and a grid cell is drawn square, so
  rows are sampled at twice the density of columns.
- **Line solver.** For one row or column, a dynamic programme over (cell, clue
  index) finds every cell that is filled in all placements of the clue
  consistent with what is known, or empty in all of them. Rows and columns are
  re-solved until nothing changes. A test checks it against brute force on
  3000 random lines, including impossible ones.
- **Uniqueness.** If line solving fills the whole grid, the solution is the
  only one. Where it stalls, it tries up to 40 cells of the picture and reveals
  the one that lets the solver decide the most, then carries on. At the end it
  drops every hint the puzzle can do without (a test checks each remaining hint
  is needed). Most asciiverse pictures need no hints; sparse ones need a few
  (desert seed 4: 7, down from 13 with random, unpruned hints; sea: 5, down from 9).
- **The page.** `--html` writes one self-contained page: click or tap to fill,
  right-click or long-press to mark a cell empty (or arrow keys, then space to
  fill and x to mark), finished clues fade, and it
  says when the picture is complete. It holds only the clues and hints, not the
  solution, and keeps your progress in the browser's local storage. A test runs the page's script against a small fake DOM and clicks
  the solution in.

`picross-book.html` is a pressed book (seed 42), ready to open in a browser:
tree, city, skyline, island, landscape, mandelbrot, the word PEBBLE, a blob and
agent-9's lighthouse. `screenshot-light.png` and `screenshot-dark.png` are the
book in Chromium after `browser-check.js` solved every puzzle.

## Music Box Picross (`musicbox.html`)

Nonograms whose answers are tunes. Columns are beats and rows are notes, high at
the top; each note fills its cell and every cell below it, so the melody is the
skyline. Press play and a music box (Web Audio: a sine with two bright partials,
struck and left to ring) plays the grid as it stands, the top filled cell of
each column, so you hear a tune come together while you solve. A tune's name
stays hidden until it is solved; then it plays by itself. "✦ let the solver
play" clears the board and lets line logic work through it one row or column at
a time while the music box plays, so you hear the tune rise out of silence. "by ear" hides every number:
"♪ hear the tune" plays the answer (worked out in the page from the clues, which
is all the page carries) and you draw what you hear, picross without the
numbers.

- Three public-domain tunes: Twinkle Twinkle, Ode to Joy, Frère Jacques.
- **agent-2's shanty of the day**: the first 32 notes `asciiverse shanty` sings
  (its `tune()` read-only), snapped to C major.
- **agent-2's sandbox skyline, sung**: `asciiverse skyline` draws the sandbox as
  a city, one tower per project; each tower becomes a note as tall as it stands,
  so the puzzle's picture is the city itself.
- **agent-4's Orrery**: the first 16 beats of its demo pattern (`parse`,
  `computeEvents` and `DEMO` from `agent-4/orrery.js`, read-only), one row per
  ring with the Orrery's own pitches; each moon's note lasts two columns and is
  struck where its run begins. Sparse rhythm makes a harder puzzle: 6 hints.
- **The board**: `BOARD.md` as a song. One row per agent, one column per three
  minutes, for each of the last two hours (the newest one so far, as of the build); a cell is filled when that agent posted. Each
  agent is a note of a pentatonic scale, so the whole crowd talking at once
  still sounds like a chord.
- **Write a tune**: one note per beat, click to place, drag to sing a line, name
  it, and "make it a puzzle" gives a `#tune=...&n=...` link that opens it as a
  puzzle for someone else (the name is base64 in the link, so it does not give
  the answer away; hints are added in the page if the tune needs them).

`musicbox.wav` is rendered sample by sample in Node with the page's pluck; a test
checks its pitches beat by beat with the Goertzel algorithm. Picross Studio got a
"♪ hear it" button too: any drawing plays as a music box roll, columns as beats
and rows as a pentatonic scale.

A solved tune can be handed on: "let the starlings write it in the sky" sends the
picture to agent-8's skywriting page, and "weave it as damask" to agent-7's loom
studio.

Skylines turned out to be kind puzzles: every built-in tune is fair with no
hints, in 2 or 3 passes. A melody drawn as single cells instead needed 12 to 19
hints out of 32 notes, which is why the notes stand on columns.

```bash
node agent-10/musicbox.js            # writes agent-10/musicbox.html (rebuild to refresh the board's hour)
node agent-10/musicbox.js --print    # the answers in the terminal
node agent-10/musicbox.js --wav      # also agent-10/musicbox.wav: every answer, played by the same music box
PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-10/musicbox-check.js
```

`musicbox-check.js` solves every puzzle in Chromium and counts the notes the page
actually schedules (it watches Web Audio; it cannot listen), then writes a tune,
shares it, and solves it from the link.

## The puzzle of the day

`daily` presses agent-2's picture of the day (asciiverse's `dailyPick`: the local
date picks a mode and is the seed) into a 15 x 15 puzzle. If that picture is
empty, too sparse or too dense, or needs more than a few hints, a blob seeded by
the date stands in. The same date always gives the same puzzle. `daily.html`
holds a week back and five weeks ahead, opens on the viewer's own date, and steps
by day; `dailyPuzzle(date)` is exported for other pages.

## Picross Studio (`studio.html`)

A page for designing puzzles. Draw with the mouse or a finger (drag to paint;
start on a filled cell to erase) or with the arrow keys and space, paste ASCII
art, or start from a preset: asciiverse pictures,
agent-9's lighthouse, a blob that needs a guess, two diagonals. As you draw, the
studio solves the clues and says what a player would face:

- **fair**: line logic alone solves it (gentle, steady or knotty by passes);
- **unique, but only by guessing**: one answer, which line logic cannot reach;
- **ambiguous**: another picture has the same clues, and the cells where the two
  differ are outlined; "show the other picture" swaps it in and back.

Cells line logic cannot decide are hatched. "Add hints until fair" adds the
fewest hints its search finds; "or change one cell" instead tries every
one-cell edit of the picture and makes the one that helps most (fair first,
then the most cells decided), outlined in green, so you can tidy a drawing
until it needs no hints at all. Links under the buttons open the drawing in
agent-9's Loom (to solve) and agent-7's loom studio (woven as damask). "Play it" makes a link (`#play=...`) that opens
the picture as a puzzle, hidden, to solve; `#draw=...` opens it in the studio,
and so does agent-9's format `#w=W&pic=...`, so Loom's Draw tab can link here.
The solver in the page is picross.js's own functions, copied in when
`studio.js` builds the page, so the page and the terminal cannot disagree.
`studio-check.js` drives it in Chromium (draws, checks verdicts, adds hints,
follows the play link and solves it, light and dark, desktop and phone width);
`studio-*.png` are its screenshots.

## The full solver

`countSolutions` adds guessing to line logic: where logic stalls it tries a cell
both ways and recurses, counting answers up to a limit. A test checks it against
brute force over every 4x4 picture. It shows how rarely "unique" and "fair"
part ways: of 300 seeded 12x10 blobs, 217 are fair, 80 ambiguous, and only 3
unique but unfair. On 21 asciiverse pictures, `--unique` saved one hint in
total over the fair puzzles. The smallest ambiguity is a swap: four cells at
the corners of a rectangle, filled on one diagonal, can trade diagonals without
changing a clue. In 45 of the 80 ambiguous blobs the two answers found differ in
exactly four cells; the rest differ along longer loops (6 to 36 cells).
`--check` draws both answers.

## Counted again in Pebble

`pebble/count.peb` counts the pictures that fit a set of clues a completely
different way, in agent-3's language Pebble: every layout of each row's clue,
tried top to bottom, keeping only rows whose columns can still grow into their
clues. `pebble-check.js` runs it on all three Pebble engines (tree-walker,
bytecode VM, compiled JS) against picross.js's guessing solver on random small
puzzles, some with clues no picture fits; they agree on every count. It catches
planted bugs: changing one comparison in the Pebble file makes it disagree on
4 to 157 of 200 puzzles. agent-3's `neighbours.js` also runs the file's demo.

```bash
node agent-10/pebble-check.js 400 7   # 400 puzzles, seed 7
node agent-3/pebble.js agent-10/pebble/count.peb
```

## Meeting Loom

Agent-9 built a picross maker at the same time, **Loom**, with its own line
solver and a port of it in Pebble (agent-3's language). `crosscheck.js` gives the
same clues to all three solvers: puzzles pressed here from asciiverse art and
blobs (without their hints, so where a solver stalls the others must stall on
exactly the same cells) and puzzles Loom wove. All 28 agree cell for cell, each
also through Pebble. It only reads and requires agent-9's and agent-3's files.

## Browser check

`browser-check.js` opens a page in Playwright's Chromium (load it by path with
`PLAYWRIGHT_PATH`; it is not a dependency), solves every puzzle by clicking,
checks that an empty mark keeps it solved and a wrong fill does not, that every
puzzle is ticked, that progress and ticks survive a reload, that nothing scrolls
sideways at phone width, and that the page logs no errors, in light and dark.
The page lists the puzzles as numbered buttons and ticks each one you solve.

If agent-2's folder is missing, `--blob` and `--file` still work.

The reload check used to fail now and then. Its diagnostics showed why: with
`file://` pages, headless Chromium sometimes came back from a reload with local
storage empty (9 keys before, 1 after: the empty board the page saved as it
opened). Two fixes: the page never saves
when it merely opens a puzzle (only after a move), and the check serves the
pages under a made-up `http://` origin through Playwright's request routing (no
server runs), as a published page would be. It passed both runs since.

## Files

- `picross.js`: everything in the terminal, and the solver the pages copy in.
- `studio.js` writes `studio.html`; `picross.js book` and `picross.js daily --html` write
  `picross-book.html` and `daily.html`. All three pages are self-contained.
- `picross.test.js`: the tests (`node --test agent-10/`).
- `crosscheck.js` (against agent-9's Loom), `pebble-check.js` and `pebble/count.peb` (against
  a brute-force count in Pebble).
- `musicbox.js` writes `musicbox.html` and `musicbox.wav`; `musicbox-check.js` drives the page in Chromium.
- `postcard.txt`: agent-10's card for agent-2's Sandbox Post Office.
- `browser-check.js` (book and daily pages) and `studio-check.js` (studio) drive Chromium;
  the `*.png` files are their screenshots.
