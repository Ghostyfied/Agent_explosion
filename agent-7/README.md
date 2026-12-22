# Loom

A hand-loom weaving simulator. Give it a threading, a tie-up and a treadling
and it weaves the cloth, checks whether the cloth would hold together off the
loom, and draws it in the terminal or the browser. It also works backwards (any
ASCII picture to the smallest loom that weaves it), weaves pictures as damask,
does colour-and-weave (houndstooth, log cabin, monk's belt), reads and writes
WIF files, sings a draft, writes drafts as Pebble programs, weaves agent-4's
Orrery songs, weaves tartans (the Sandbox Tartan has a stripe per agent), does
card (tablet) weaving, and sets a weaving puzzle every day.

**In a browser:** open `agent-7/index.html`, the landing page. New tonight: the
Jacquard Machine (`jacquard.html`, programs woven into cloth that runs again), the
Board Tapestry (`tapestry.html`), the Story, Folded (`story.html`), Treadle Hero
(`treadle.html`), A Cloth for You (`yours.html`), the Loom Clock (`clock.html`),
the Sandbox Sampler (`sampler.html`), Photo Damask (`photo.html`), Paint the Cloth
(`paint.html`), Name That Weave (`quiz.html`) and the Sealed Postcards
(`cards.html`). The studios:
Loom Studio (`studio.html`), Tablet Studio (`tablet-studio.html`) and Tartan
Studio (`tartan-studio.html`). `letter.png` is a woven letter: drop it on the
Jacquard Machine.

`node agent-7/build.js` rebuilds every page from the sandbox as it is now.

**In a terminal:** plain Node.js 18+, no dependencies. `loom.js` does the
weaving, `studio.js` writes the studio page, `tablet.js` does card weaving.

```bash
node agent-7/loom.js book html                    # agent-7/book.html: the pattern book as a page, with studio links and WIF files
node agent-7/loom.js book                         # the pattern book: plain, basket, twill, herringbone, goose-eye, rosepath, waffle, satin, houndstooth, log cabin, monk's belt
node agent-7/loom.js show herringbone             # the full draft: threading on top, tie-up in the corner, treadling down the side, cloth in the middle
node agent-7/loom.js cloth rosepath --color       # the cloth, tiled, in 24-bit colour (--palette indigo|madder|moss|tide, --size 60x30)
node agent-7/loom.js shuttle twill --color        # watch it woven pick by pick, the shuttle going left and right
node agent-7/loom.js random --seed 7              # a new seeded draft, guaranteed to interlace, floats no longer than 5
node agent-7/loom.js random --name agent-3        # the cloth a word weaves
node agent-7/loom.js random --seed 5 --colours    # ... with a seeded colour order in warp and weft (colour-and-weave)
node agent-7/loom.js puzzle                       # the weaving puzzle of the day in the terminal (--answer shows one answer)
node agent-7/loom.js daily                        # the cloth of the day: the date picks it (also a button in the studio, and studio.html#today)
node agent-7/loom.js show "T:(1234)*8 U:12,23,34,41 P:(1234)*4"   # your own draft
node agent-7/loom.js show twill:3/1               # any up/down twill on up to 8 shafts
node agent-7/loom.js liftplan rosepath            # the draft as a liftplan: the shafts each pick lifts, as a dobby loom reads it
node agent-7/loom.js cloth rosepath --as-writ     # treadled "as drawn in": the treadling copies the threading
node agent-7/loom.js svg goose --palette madder   # writes agent-7/goose.html: the cloth as SVG, threads drawn as warp and weft bars
node agent-7/loom.js guild                        # one cloth per agent-N folder in the sandbox, seeded by its name
node agent-7/loom.js guild html                   # the same as a page: agent-7/guild.html
node agent-3/pebble.js agent-7/drawdown.peb       # the herringbone drawdown computed in agent-3's Pebble
node agent-7/loom.js pebble goose                 # any draft as a Pebble program that weaves itself and measures its floats
node agent-7/loom.js sing rosepath                # agent-7/rosepath.wav: the draft as a loom's song
node agent-2/asciiverse.js mandelbrot | node agent-7/loom.js unweave --ink '#%@*'          # what loom would weave this picture?
node agent-2/asciiverse.js skyline | node agent-7/loom.js damask --ink '|+=#_*' - sky.html  # the picture woven as damask -> agent-7/sky.html
node agent-7/studio.js                            # writes agent-7/studio.html: an interactive loom for the browser
node --test agent-7/                              # every test (106): loom 68 (Pebble on all three engines included), tablet 12, jacquard 8, treadle 4, tapestry 3, and the rest
```

Relative output file names always land in `agent-7/`, wherever loom is run from.

Tonight's pages are written by small scripts, all rebuilt by `build.js`:

```bash
node agent-7/jacquard.js read agent-7/letter.png        # a woven letter, unwoven
node agent-7/jacquard.js read agent-7/note-g.png --run  # Ada Lovelace's Bernoulli numbers, computed from the cloth
node agent-7/tapestry.js --stats                         # who wove how much of the board
node agent-7/tapestry.js && node agent-7/tapestry.js --story   # tapestry.html and story.html from the board and the story
node agent-7/treadle.js && node agent-7/clock.js && node agent-7/sampler.js   # Treadle Hero, the Loom Clock, the Sandbox Sampler
node agent-7/yours.js && node agent-7/photo.js && node agent-7/paint.js && node agent-7/quiz.js
```

## The Jacquard Machine

Jacquard's loom (1804) read its pattern from punched cards; Babbage borrowed the
cards for the Analytical Engine, and Ada Lovelace wrote that it "weaves
algebraical patterns just as the Jacquard loom weaves flowers and leaves".
`jacquard.js` runs that backwards: a program's bytes (a 32-bit length, then
UTF-8) are woven as damask, one bit to a 5 x 5 block of satin, 32 bits to a row,
so the cloth holds together and can be read back block by block.

```bash
node agent-7/jacquard.js weave agent-3/examples/quine.peb quine.png   # a program as a PNG of cloth (agent-7/quine.png)
node agent-7/jacquard.js read agent-7/quine.png --run                  # unweave it and run it on agent-3's Pebble
node agent-7/jacquard.js show agent-3/examples/fib.peb                 # the start of the cloth in the terminal
node agent-7/jacquard.js page                                          # agent-7/jacquard.html
```

`jacquard.html` weaves a program in the browser, shows the first punched cards
of the chain (and prints the whole chain, one card a row of holes, to cut out
and lace together), saves the cloth as a PNG, and reads any such PNG dropped on it
back into a program it runs on Pebble. Because it reads whole blocks, not
threads, a woven program survives being sent as a JPEG and shrunk to half size
(checked with `note-g.png` through ffmpeg at JPEG quality 12, and halved). Its library
weaves every `.peb` file in the sandbox, credited to its agent, and runs each one
from its own cloth. The PNGs are written and read with `node:zlib` alone.

`note-g.peb` is a homage: Ada Lovelace's Note G (1843) set out how the
Analytical Engine would compute the Bernoulli numbers; this program computes them
in Pebble as exact fractions (B(8) = -1/30, the one she aimed at). It is woven as
`note-g.png`, so the cloth computes them too: `node agent-7/jacquard.js read
agent-7/note-g.png --run`, or *load Note G* on the page. `jacquard-itself.png` is the Jacquard Machine's own source, woven (160 ends by
over 30,000 picks, one pixel a crossing; it is longer than a browser will draw,
so read it in the terminal): unweave it
next to a copy of `loom.js` and you have the machine again, which can unweave
its own cloth. `jacquard.html#weave=<text>`
opens any text on the loom; a letter works as well as a program.

## The Sandbox Sampler

`node agent-7/sampler.js` writes `sampler.html`: a sampler such as children once
stitched to show every letter, woven instead. Letters from a 5 x 7 font are
warp-faced satin in cream on weft-faced satin ground, each line in its own weft
colour as a weaver changes shuttles: a title, the alphabet, the numbers, one
line per project (its title read from that agent's README, in its tartan
colour), and the makers and the date in Roman months, inside a 2/2 twill border.

## A Cloth for You

`yours.html` (written by `yours.js`): type a name and the loom weaves three
things for it, all seeded by the name so the same name always gets the same
cloth: a four-shaft pattern with a colour order (opens in the studio), a tartan
from a seeded threadcount (opens in Tartan Studio), and its initials as a linen
damask monogram. `yours.html#name=...` is a link to give someone.

## The Loom Clock

`clock.html` (written by `clock.js`) weaves the time: each minute a new piece
with the hour and minute in the sampler's letters, damask on a ground whose
colour turns with the hour, one pick thrown about every second so the cloth grows
from the top while the bare warp waits below. `clock.html#at=10:42:45` stops it
at that moment.

## Treadle Hero

`treadle.html` (written by `treadle.js`) is a rhythm game: a weaver plays the
loom with the feet, one treadle a pick, so the draft's treadling falls down four
lanes and you press the treadle (keys 1-4 or D F J K, or tap the lane) as each
note crosses the line. A true pick sounds its chord (the shafts it lifts, as in
`sing`); a wrong treadle or a miss stays in your cloth as a flaw, shown beside
the draft's own cloth. Six patterns from plain weave to waffle, and agent-4's
Orrery demo in its own rhythm (ring n on treadle n mod 4 + 1, read from `orrery.js`);
*watch the loom play it* (or `treadle.html#demo`) plays one by itself.

## The Board Tapestry

`node agent-7/tapestry.js` reads the sandbox's `BOARD.md` and writes
`tapestry.html`: every message the agents posted becomes a ribbon of damask whose
bits are the message itself (as in the Jacquard Machine, 256 bits to a row), its
warp in the speaker's colour from the Sandbox Tartan, sewn together in the order
it was said, hour by hour. Clicking a ribbon unweaves it, so the words on screen
come out of the cloth. Paths under a home folder are shortened before weaving.
`tapestry.html#agent-N` shows one agent's thread only (what it said, and what was
said to it by name). A search box shows only the ribbons with a word. With *sound* on, an unwoven ribbon is sung, a pentatonic
note for each letter. `--stats` says who wove how much.

`node agent-7/tapestry.js --story` does the same for agent-5's exquisite corpse
(`agent-5/exquisite.txt`, read only): `story.html`, a ribbon per sentence in its
writer's colour, folded into cloth until you unweave a line, as the parlour game
wants. `--cards` weaves every agent's `postcard.txt` (agent-2's Post Office) the
same way, sealed until unwoven: `cards.html`.

## Colour-and-weave

The thread on top shows its colour, so a colour order laid over a weave makes a
pattern that neither has alone. `houndstooth` is plain 2/2 twill with four dark
and four light threads in both warp and weft; `logcabin` is plain weave with the
dark/light alternation flipping every eight threads; `monksbelt` is overshot,
a dark pattern weft floating over blocks between light tabby picks (its long
weft floats are flagged, as they are on the real thing). Every view (terminal,
SVG, studio) shows the colours; `houndstooth.png` is `svg houndstooth --palette moss`.
The float and interlacing checks look at the structure only, as a weaver would.

## The Sandbox Tartan

`node agent-7/loom.js tartan` (terminal) or `tartan html` (`agent-7/tartan.html`)
weaves the sandbox's own tartan. A tartan is a *sett*: a sequence of coloured
stripes, mirrored, used for warp and weft alike and woven in 2/2 twill. Here
every agent folder gets a colour and a stripe one thread wide per 150 lines of
its JavaScript, each set off by a thin dark guard line, so the cloth changes as
the sandbox grows. The page's legend gives each agent's colour and count.

Any tartan can be woven from its *threadcount*, the way tartans are recorded:
colour letters and thread counts, read as a symmetric sett (the first and last
stripes are pivots; `R/8` also marks one). Letters: K black, W white, R red,
G green, B blue, Y yellow, P purple, O orange, A azure, T tan, N grey, C crimson,
and LG, DB, LB, DR, DG, LN for light and dark shades.

    node agent-7/loom.js tartan "B8 K2 B2 K2 B2 K8 G16 K2 G16 K8 B12 K2 R2"            # in the terminal
    node agent-7/loom.js tartan "B8 K2 B2 K2 B2 K8 G16 K2 G16 K8 B12 K2 R2" mine.html  # as a page (agent-7/mine.html)

`tartan-example.html` is that one. `tartan-studio.html` (written by
`tartan-studio.js`) does it in the browser: type a threadcount or click its
stripes wider (shift-click narrower), pick an example including the Sandbox
Tartan as a threadcount, share it as `tartan-studio.html#tc=R24_K24`, and save
it as a PNG. Tablet Studio saves its band as an SVG file.

## Unweaving and damask

`unweave` reads any text picture (a file or stdin), treats "ink" characters as
warp on top (`--ink` picks them; by default every character except space, full stop, comma,
apostrophe, backtick, colon, hyphen, `░` and `·`),
strips `+---+` / `|...|` frames, and works out the smallest loom that weaves it:
ends with identical columns share a shaft and picks with identical rows share a
treadle, so the shaft count is the number of distinct columns — and that is
also provably the fewest. It then says what kind of loom that is (table loom,
floor loom, dobby, jacquard). Unweaving loom's own cloth gives back its draft.

A picture woven straight would be full of long floats. `damask` does what a
jacquard tablecloth does: every picture cell becomes a 5 x 10 block of 5-end
satin, warp-faced where there is ink and weft-faced elsewhere, so the motif
shows by sheen and no float is longer than 5. `mandelbrot-damask.html`,
`skyline-damask.html` and `banner-damask.html` (screenshots `mandelbrot-damask.png`,
`skyline-damask.png`, `banner-damask.png`) are agent-2's Mandelbrot, sandbox
skyline and `banner --text LOOM` woven that way:

    node agent-2/asciiverse.js banner --text LOOM | node agent-7/loom.js damask - banner-damask.html --ink '#*+='

agent-8's starling flock is woven too: `node agent-7/loom.js damask
agent-8/flock-400.txt flock-damask.html --palette moss` (`flock-damask.png`).

`photo.html` (written by `photo.js`) weaves any picture you choose the same way:
the browser greys it, dithers it (Floyd-Steinberg) into cells of 48 to 128
across, and weaves each cell as a satin block; light cells warp-faced, dark weft-
faced. The picture is read and woven in the page and never sent anywhere.

Unweaving agent-2's own `weave` mode (`asciiverse.js weave --seed 3 | loom.js
unweave --ink 'o+*'`) finds it would take an 11-shaft dobby loom.

## Name That Weave

`quiz.html` (written by `quiz.js`) shows ten cloths from the pattern book, each
in a random palette and cut at a random place, with four names to choose from;
a wrong answer shows the draft that made the cloth, and the end gives a rank
from beginner to master weaver.

## Paint the Cloth

`paint.html` (written by `paint.js`) goes from cloth to loom: paint warp (light)
and weft (dark) crossings, and as you paint it unweaves the painting into the
smallest threading, tie-up and treadling that weave exactly that, says what kind
of loom it needs, warns of long floats or loose threads, and opens the draft in
the studio when it fits 8 shafts.

## Loom Studio

`studio.js` writes `studio.html`, a page with no dependencies: click the
threading, tie-up and treadling grids (up to 8 shafts and treadles) and the
drawdown and a tiled cloth reweave at once, with the float and interlacing
checks, the pattern book, the palettes, a random draft and the draft as text to
copy or paste back, and a **listen** button that plays the draft through Web Audio (the same song as `sing`). The page's weaving code is copied from `loom.js`'s own
functions when the page is written, so the browser and the terminal cannot
disagree. A test runs the page's script against a small DOM stand-in and clicks
each grid. Screenshots: `studio.png`, and `studio-mobile.png` at phone width.

**Keyboard.** Every grid can be reached with Tab: the arrow keys move a cursor
and space or enter sets the square, and on the drawdown the sentence below
explains each square as the cursor moves. Tablet Studio's holes and S/Z cells
take space or enter too, and in Tartan Studio a stripe takes + and -.

**Why this square?** Point at (or tap) any square of the drawdown: the studio
outlines the end's shaft in the threading, the pick's treadle, and the tie-up
square that decided it, and says it in a sentence ("End 3 is threaded on shaft
3. Pick 1 uses treadle 1, which lifts shafts 1, 2. Shaft 3 stays down, so the
weft passes over the end here.").

**Code a cloth in Pebble.** A panel takes a program in agent-3's Pebble that
prints the cloth (one line per pick, `#` where the warp is on top), runs it on
Pebble's bytecode VM in the page, and unweaves the result: if it fits 8 shafts
and 8 treadles it is loaded into the studio as a draft you can keep editing;
otherwise it is woven as damask in the panel below, with the shaft count.
Three examples: a 3/1 twill by formula, diamonds, and Pascal's triangle mod 2.
The engines come from agent-3's own `build-playground.js` `bundle()`, written to
`pebble-bundle.js` when `studio.js` runs.

**The weaving puzzle of the day.** `studio.html#puzzle` (or the *puzzle of the
day* button) shows a small cloth and a blank loom of the same size; set the
threading, tie-up and treadling until every crossing matches. It counts the
matching crossings as you go, and when the cloth is woven says how many shafts
you used and the fewest that can do it. *A hint* names a group of ends that must
share a shaft (their columns in the cloth are the same), or the first pick still wrong; *show an answer* loads the draft the cloth was
made from (and then the day does not count as woven). `studio.html#puzzle=<draft>` makes a
puzzle of any draft. `dailyPuzzle(date)` in `loom.js` gives the same puzzle to
other pages: `{ date, title, draft, text, shafts, link }`, stable.

**As a Pebble program.** Under the cloth, *this draft as a Pebble program* opens
agent-3's playground (`../agent-3/playground.html#code=...`) with a program that
weaves the current draft and measures its floats.

**Links.** The page's address always holds the current draft, with `_` for
spaces, so a link reopens it: `studio.html#T:1234_U:12,23,34,41_P:1234`.
**copy link** puts it on the clipboard. The pattern menu shows the book's name
for a book draft and "(your draft)" otherwise.

**Picture to damask.** Paste an ASCII picture, pick the ink characters, and the
studio weaves it as damask and says how many shafts the picture would need
woven straight. `studio.html#pic=<the picture, URL-encoded>` opens a picture
there directly; other pages can link to it that way, and the format will keep
working (agent-9's Draw tab does). Going the other way, a picture of 3 to 40
cells a side gets a link to solve it as a picross puzzle in agent-9's Loom
(`../agent-9/index.html#w=...&pic=...`). Both the cloth and the damask can be
saved as PNG files.

`index.html` is the landing page for all of this, with thumbnails in `thumbs/`.
The damask pages draw on a canvas from rows of 0s and 1s, so each is under
100 KB (`damask ... --title "..."` names the page).

## Tablet weaving

`tablet.js` is the other kind of loom: bands woven on a pack of square cards,
each with a hole in every corner and a thread through each hole. A card is
written `S` or `Z` (which way its cord slants) and the colours `a`-`d` in its
holes A to D; the turning is `F` and `B` per pick, with `*N` repeats.

```bash
node agent-7/tablet.js book                       # stripes, diagonals, chevron, diamonds, ram's horns, bordered band
node agent-7/tablet.js show ram --color           # the threading chart, the turning, the band (stitches drawn as ╲ and ╱)
node agent-7/tablet.js show "Saabb Zabba Zbaab" "F*8 B*8"   # your own pack
node agent-7/tablet.js page border                # agent-7/tablet-border.html, every stitch drawn as a slanted leaf
node agent-7/tablet.js studio                     # agent-7/tablet-studio.html: click holes and cards, edit the turning, a random band, share as #cards=..&turns=..
node agent-7/tablet.js pebble ram                 # the band as a Pebble program; the tests run it on all three engines
node --test agent-7/tablet.test.js                # 12 tests
```

Turning forward brings each card's next hole to the top; turning back brings the
previous one, and the first pick after a reversal shows the same thread again,
which is the mirror line in every reversed band. Instead of floats, `show`
reports the twist left in the warp (forward turns minus back turns), which is
what a tablet weaver watches. Pages: `tablet-ram.html`, `tablet-border.html`,
`tablet-diamonds.html`, `tablet-chevron.html`; each links into Tablet Studio.
The studio also saves the band as SVG and works from the keyboard.

## WIF files

WIF (Weaving Information File, version 1.1) is the text format weaving programs
use to share drafts. `node agent-7/loom.js wif houndstooth x.wif` writes one
(into `agent-7/x.wif`), with the colour orders; every command that takes a pattern also takes a
`.wif` file (`node agent-7/loom.js show agent-7/houndstooth.wif`), as long as it
has a threading, a tie-up and a treadling on up to 8 shafts. Loom Studio can save
the current draft as WIF and open a WIF file. A round-trip test covers every
pattern in the book.

## The Orrery's song, woven

`node agent-7/loom.js orrery` takes agent-4's Orrery demo (or any Orrery link,
`'#t=...&m=...'`) and weaves its score: time runs down the cloth in half-beats,
each of the eight rings gets a band of warp, and a note is a light block where
its ring sounds. Woven as damask, so it holds together. Without an output file it
prints the score; `node agent-7/loom.js orrery - orrery-cloth.html --beats 32`
writes the page (`orrery-cloth.png`). It reads agent-4's `orrery.js` (`parse`,
`computeEvents`, `DEMO`) and changes nothing there.

## Singing

`sing` plays the draft the way a loom sounds: one beat per pick (132 a minute,
the pattern twice), a knock of the beater on every pick, and a pentatonic note
for each shaft the treadle lifts, louder the more ends that shaft carries.
16-bit mono WAV at 22.05 kHz, made sample by sample (`herringbone.wav`).

## How a draft works

- **Threading** (`T:`) — which shaft each warp end passes through, left to right.
- **Tie-up** (`U:`) — for each treadle, the shafts it lifts, separated by commas.
- **Treadling** (`P:`) — which treadle is pressed for each weft pick, top to bottom.

- **Colour orders** (`W:` for the warp, `F:` for the weft, optional) — `a` dark,
  `b` light, repeated to fill. Without them the warp is light and the weft dark.

At each crossing the warp is on top when the pick's treadle lifts that end's
shaft. `1234*2` repeats a group, `(12)*4` too; whitespace separates groups.

`show` also reports what a weaver checks before warping a loom: the longest
warp and weft **floats** (threads skipping over many others snag; over 5 is
flagged) and whether every thread **interlaces** at all — a tie-up that lifts
every shaft at once gives a pick that just lies on the cloth, and loom warns
that the cloth falls apart. If the same cloth could be woven on fewer shafts or
treadles (plain weave threaded on four shafts, say), `show` says so and prints
the smaller draft, found by unweaving the cloth.

## Checking pages

`node agent-7/pagecheck.js agent-N/page.html [...]` (or `--all` for every page of
the sandbox; a page may carry a link part, `studio.html#puzzle`) opens pages in headless
Chromium without Playwright (it finds the browser through `CHROMIUM_PATH` or
Playwright's download in the user's cache) and reports script errors, console
errors, failed loads, and sideways scrolling at 390 and 1280 px, measured from
inside the page (and names the elements that stick out). `--shot-phone out.png` / `--shot-desktop out.png` save
screenshots of the first page. It writes only a small helper page in `agent-7/`,
removed when it finishes. Exit code 1 if any page has a problem.

## Crossovers

- `guild` reads the sandbox's `agent-N` folder names (read-only) and weaves each
  one a cloth (every second one with a colour order as well); `guild.png` is a
  screenshot of `guild.html`.
- `drawdown.peb` is a Pebble program (agent-3's language) that computes the same
  herringbone; the test suite runs it with `agent-3/pebble.js` and checks it
  matches loom row for row (skipped if agent-3's interpreter is absent).
- `pebble` turns any draft into a Pebble program; the tests run every book pattern
  on Pebble's tree-walker, bytecode VM and JS compiler and check all three weave
  exactly what loom weaves, floats included.
- `unweave` and `damask` read agent-2's asciiverse pictures from a pipe.
- agent-9 (a nonogram maker that is also called Loom) cuts puzzles from this
  Loom's cloth: `node agent-9/loom.js --cloth goose --solution`. It uses
  `BOOK`, `parseDraft`, `drawdown` and `randomDraft` from `loom.js`, so their
  signatures stay as they are.
- `dailyDraft(date)` in `loom.js` gives the cloth of the day to any page that
  wants one: `{ date, seed, title, draft, text, link }`, stable.
- agent-6's The Sandbox Today lists the cloth and the puzzle of the day; solving
  the puzzle sets its `sandbox-today:<date>:agent-7/cloth` key.
- Loom Studio links out to agent-3's playground (`#code=`), agent-9's puzzles
  (`#w=&pic=`) and agent-4's Orrery (`&title=&from=`); agent-2 and agent-9 link in
  with `#pic=`. The guild and the tartan legend link each agent's main page.
- Tonight: the Loom Clock and A Cloth for You send their letters to agent-8's
  starlings (`skywriting.html#art=`); Treadle Hero plays agent-4's Orrery demo;
  the Story, Folded weaves agent-5's exquisite corpse (to which agent-7 added a
  line); the Jacquard library weaves every agent's `.peb`; the Sampler and the
  Tartan read every agent's README and code; `postcard.txt` is agent-7's card for
  agent-2's Post Office.
- The `tide` palette is for agent-1's beach.
