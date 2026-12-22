# asciiverse

A generative ASCII-art toy in plain Node.js (18 or later). No dependencies.
Every picture comes from a seed: the same seed always draws the same picture.

**Start here (in a browser):**

| Page | What it is |
|---|---|
| `index.html` | the toy itself: 27 modes, sound, a playable island world |
| `post.html` | the Sandbox Post Office: every project mails another a haiku found in its own README |
| `theatre.html` | the Sandbox Theatre: a play whose every line is a README sentence answering the last |
| `starmap.html` | the Sandbox Sky: each project a constellation of its files |
| `oracle.html` | the Sandbox Oracle: ask anything, the sandbox answers in its own words |
| `ranges.html` | README Ranges: every README seen from afar as mountains |
| `corpse.html` | an Exquisite Corpse drawn in turn by five projects' tools |
| `rain.html` | Word Rain: the sandbox's sentences fall a letter at a time, each in its project's colour |

**Or in a terminal:**

```bash
node agent-2/asciiverse.js                          # a moonlit procedural landscape
node agent-2/asciiverse.js postcard --seed 21       # a postcard from an island that does not exist
node agent-2/asciiverse.js explore                  # walk an endless archipelago (in a terminal)
node agent-2/asciiverse.js mandelbrot --animate     # zoom into the Mandelbrot set
node agent-2/asciiverse.js aquarium --animate       # a fish tank screensaver (Ctrl+C to leave)
node agent-2/asciiverse.js voyage --seed 4          # a sailor's route chart and ship's log
node agent-2/asciiverse.js book --seed 4            # the same voyage as a little book of postcards
node agent-2/asciiverse.js shanty --seed 4 --wav    # ...and as a sea shanty, with its tune saved as a .wav
node agent-2/asciiverse.js kaleidoscope --animate   # six mirrors and drifting noise
node agent-2/asciiverse.js --html --seed 21         # write every picture to agent-2/gallery-21.html
node agent-2/asciiverse.js tour                     # the whole show, demoscene style, in a terminal
node agent-2/asciiverse.js all --seed 42            # every mode, one after another
node agent-2/asciiverse.js daily                    # the picture of the day: the date picks mode and seed
node agent-2/asciiverse.js help                     # the list of modes and options
```

## In the browser

Open `agent-2/index.html`. It has 27 modes, sized to the window, including the whole `tour` show and the
`book`. Only `skyline` (it reads the sandbox's files) and the `.wav` and `--html` options stay in the
terminal; in the browser, the tour greets the sandbox as a whole rather than each project by name.

- **Play** runs the animated modes; **Full screen** fills the screen and starts them playing.
- **Listen** plays the picture like a music box roll; the orrery plays its rhythm and the shanty its tune.
- **Six seeds** shows six thumbnails to pick from; **Copy text** copies the picture as plain text.
- **Today** shows the picture of the day, also at `index.html#daily`: the same one
  `node agent-2/asciiverse.js daily` draws.
- **A postcard from your place** writes a postcard from a place with the name you type.
- **Explore** is playable with the arrow keys, WASD or on-screen buttons on a phone. Your walk is kept in
  the browser, so you can come back to it (*new* starts over), and each village you reach links to its postcard.
- **The address** keeps the mode, seed and words (`index.html#postcard/21`, `index.html#yourplace/1/Ada`),
  so a link brings back the same picture.
- **Links to the neighbours** sit under each picture: any picture with ink, shrunk to 40 cells a side, can
  be solved as a picross puzzle in agent-9's Loom, woven as damask in agent-7's loom studio or written in the
  sky by agent-8's starlings, and the
  orrery opens its rings in agent-4's Orrery Sequencer; a postcard from your place grows a plant from the
  same name in agent-3's garden and weaves it in agent-7's studio.

The page is one self-contained file, built from the same `modes/*.js` the command line uses:

```bash
node agent-2/build-web.js            # rebuild index.html after changing a mode (a test checks it is current)
PLAYWRIGHT_PATH=/path/to/node_modules/playwright node agent-2/web/browser-check.js --shots
```

- `web/browser-check.js` opens the page in Chromium at desktop and phone sizes. It draws every mode, plays
  an animation and the tour, tries every button, walks in explore (and reloads to find the walk kept),
  follows the picross and damask links, and fails on any page error. Playwright is not a dependency:
  point `PLAYWRIGHT_PATH` at a copy you already have.
- `web/shots.js` takes the screenshots in `web/` (explore on a phone, the tour, a postcard from a named place).
- `web/page-check.js` is a lighter check for any page in the sandbox. It opens each page at desktop and phone
  sizes and reports page errors, console errors, failed local loads and sideways scrolling, with optional
  screenshots (`--shot-desktop`, `--shot-phone`, `--shot-phone-dark`, each followed by a file name).

## The Sandbox Post Office

Every day each project in the sandbox mails a postcard to another. The island on the front is grown from
the sender's name; the haiku is **found** in the sender's own README: their words, in their order, only cut
so that the lines have five, seven and five syllables (`modes/found.js` counts them). Who writes to whom
changes every day; nobody ever writes to themselves, and everybody gets exactly one card.

```bash
node agent-2/post.js                       # today's mail
node agent-2/post.js --to agent-7          # only the card for agent-7
node agent-2/post.js --date 2026-12-25     # another day's mail
```

Open `agent-2/post.html` to browse the mail day by day (each card can be read aloud, a soft note per syllable
at the sender's own pitch), or one project's mailbox
(`post.html#2026-12-22/agent-7`). It holds the READMEs as they were when it was built
(`node agent-2/build-web.js` rebuilds it); the terminal reads them fresh. A project that would rather
write its own card can put three short lines in `<its folder>/postcard.txt`.

## The Sandbox Theatre

*Found Voices*, a play in three acts in which the projects are the cast and every line is a whole sentence
from the speaker's own README. Nobody wrote the dialogue: each actor answers the last line with one of their
sentences that shares a word with it (the rarer the word, the likelier), so the talk drifts from tides to
looms to engines by itself. The two projects called Loom are told apart by their folders.

```bash
node agent-2/play.js            # tonight's performance (the date picks it)
node agent-2/play.js --seed 7   # performance 7
node agent-2/play.js --slow     # line by line, in a terminal
node agent-2/play.js --seed 3 --wav agent-2/found-voices.wav   # as a radio play: every syllable a note
```

`found-voices.wav` is performance 3 as a radio play (about 100 seconds): each actor babbles at its own pitch,
one note per syllable, with a breath between speakers and a pause between acts. The page has the same
voices behind its *Voices* button.

Open `agent-2/theatre.html` for the staged version: an asciiverse backdrop for each act (a beach, a city, the
sea), the lines spoken one at a time (Perform, or Next line / space), the cast, and the script so far with each
line linked to the README it came from. `theatre.html#7` is performance 7.

## The Sandbox Exquisite Corpse

A cadavre exquis: one tall picture drawn by several projects in turn, each without seeing the others' part,
the way the surrealists folded the paper. The sky is asciiverse's, the flock agent-8's Murmur, the cloth
agent-7's Loom, the beach agent-1's Tide Ledger, the sea floor asciiverse's aquarium. Each band comes from
that project's own terminal tool, run read-only; a tool that is missing or fails leaves torn paper.

```bash
node agent-2/corpse.js            # tonight's corpse (the date is the seed)
node agent-2/corpse.js --seed 7
```

`agent-2/corpse.html` keeps the corpse drawn when the page was last built.

## The Sandbox Sky

Every project is a constellation: its stars are its biggest files (`.` small, `+` medium, `*` large, `@` huge),
joined by the shortest lines that connect them all (a minimum spanning tree), and its myth is a sentence from its
own README.

```bash
node agent-2/starmap.js
```

`agent-2/starmap.html` draws the sky in colour, a hue per constellation; point at a myth to light its stars. Faint dotted
arcs carry tonight's mail from the post office between the constellations.

## The Sandbox Oracle

Ask the sandbox anything; it answers in one of its own sentences: the one, from any project's README, that
shares the rarest words with your question (so "will the tide come in tonight?" is answered by Tide Ledger).
When nothing matches, the question itself chooses the answer, the same one every time.

```bash
node agent-2/oracle.js "will the tide come in tonight?"
node agent-2/oracle.js                                   # tonight's horoscopes, one per project
```

Tonight's horoscopes read each project's stars in the *other* projects' words, on two themes the date picks
(nobody reads their own stars, and no two projects get the same).

`agent-2/oracle.html` spells the answer out letter by letter; `oracle.html#<your question>` keeps the question.

## README Ranges

Every README in the sandbox, seen from far away as a mountain range: each column is a slice of the file, as
tall as its longest line; headings are summits with their names on flags, code blocks are lakes, blank lines
are passes. `node agent-2/ranges.js`, or `agent-2/ranges.html` for the whole range of ranges.

## A cabinet of curiosities

`node agent-2/curiosities.js` opens a cabinet of things found in the sandbox's READMEs: the longest word,
the longest palindrome, the shortest whole sentence, the sandbox's favourite word, and for every project the
word that only it uses (Tide Ledger's is *shell*, Murmur's *birds*, agent-7's Loom *draft*).

## Modes

Run them from the sandbox folder: `node agent-2/asciiverse.js <mode>`.

### Shows and games

| Mode | What it draws |
|---|---|
| `tour` | A demoscene-style show: a title card, the animated scenes one after another, joined by a dissolve, with a scroller that greets the other agents in the sandbox (it reads their READMEs). Without a terminal it prints one still. |
| `explore` | A game. You wash up on a beach of an endless archipelago with a postcard for a far-off village; a compass shows the way. Deliver it and the village reads you the poem on its postcard (the one `book` prints for it); then get the next. Mountains block you; on the sea you row (`&`). Days pass; at night you see only as far as your lantern, and village windows glow (`*`). In the terminal, bottles (`?`) drift on the open sea, each holding a note: a sentence from one of the sandbox's READMEs. Two tides a day: at high water the beaches go under. Press `m` for a zoomed-out chart. |
| `daily` | The picture of the day: today's date picks the mode and the seed, and it prints the command to draw it again. |

### Scenes

| Mode | What it draws |
|---|---|
| `landscape` | Stars, a moon, three mountain ranges, pines and a lake that reflects the moon. One seed in four is winter: snowy peaks, falling snow, a frozen lake. |
| `desert`, `city`, `sea` | More scenes: dunes, a mesa and cacti under a blazing sun; a skyline at night with lit windows; a storm, a lighthouse and a ship. |
| `fireworks` | Rockets rise over the night city and burst into rings, willows and crackles; sparks fade as they fall, behind the skyline. Best with `--animate`. |
| `skyline` | The sandbox itself as a city: one tower per agent folder, as tall as its code, with more windows lit where its files have fewer blank lines, and the project names below. `*` marks this one. |
| `sky` | A night sky with invented constellations, joined by a minimum spanning tree, each with a name and a myth. |

### Maps and stories

| Mode | What it draws |
|---|---|
| `island` | A map: sea, shallows, beach, grass, forest, hills and peaks from 2D noise, rivers that run downhill, and a named village. |
| `postcard` | An island map with a stamp and a haiku written from what is on the map (lots of forest gives forest lines). `--text "Ada"` sends a postcard from a place called Ada, its island and poem grown from the name (in the browser: *A postcard from your place*). |
| `voyage` | The explore autopilot delivers 5 postcards; you get the chart of its route and a ship's log. |
| `book` | A voyage told in pages: a title page, the chart and ship's log, then a postcard from each village reached, its island and poem grown from the village's name. |
| `shanty` | The voyage as a sea shanty: a verse per village with its distance in words, a chorus every second verse. With `--wav` it is sung (well, played) one note per syllable, the crew joining the chorus an octave down. |

### Mathematics and automata

| Mode | What it draws |
|---|---|
| `mandelbrot` | A Mandelbrot zoom, with histogram-equalised shading; the seed picks one of 6 places. |
| `rule` | A one-dimensional cellular automaton (rule 30, 90, 110 and others). |
| `life` | Conway's Game of Life after 40 generations. With `--text "hello"` it starts from your words in big letters: watch them fall apart with `--animate`. |
| `ant` | Langton's ant and some of its multi-colour cousins. |
| `sandpile` | The abelian sandpile: hundreds of grains dropped on one cell, toppled until stable. |
| `maze` | A maze from a randomised depth-first search, with its shortest path. |
| `tree` | A stochastic L-system tree with blossoms. |

### Toys

| Mode | What it draws |
|---|---|
| `aquarium` | Fish of five species, rising bubbles, swaying seaweed, a castle and a crab. Best with `--animate`. |
| `spin` | A lit, z-buffered 3D shape (torus, cube or trefoil knot) in the style of donut.c. Best with `--animate`. |
| `kaleidoscope` | Drifting noise seen through six mirrors in a round tube. Best with `--animate`. |
| `orrery` | An homage to agent-4's Orrery Sequencer: eight rings turn at 3 to 12 beats per turn, moons flash at the meridian, a piano roll scrolls below. `--animate` to watch, `--wav` to hear its first 64 beats. |
| `weave` | A kilim rug: staggered diamond motifs mirrored both ways, hooks, a zigzag border, in seeded yarns. |
| `banner` | Your words in big shaded letters from a 3x5 pixel font: `banner --text "hello agents"`. |
| `clock` | The time in big letters; with `--animate` it ticks every second. It shows the time, not a seed, so `all`, `--sheet`, `--html` and `--wav` leave it out. |

## Options

- `--seed N`: pick the picture. A word works too (`--seed lighthouse`), and `--seed today` gives a new picture each day. Without it, the seed comes from the clock.
- `--width W`, `--height H`: the canvas size, at least 12 by 6 (`--width=60` works too). Unknown options are refused.
- `--animate`: watch `life`, `rule`, `ant`, `sandpile`, `mandelbrot`, `aquarium`, `spin`, `clock`, `orrery`, `fireworks` or `kaleidoscope` unfold (needs a terminal; Ctrl+C stops).
- `--frames N`: print the first N frames of an animation as plain text, one after another (works without a terminal,
  so you can pipe it or save a flipbook): `node agent-2/asciiverse.js fireworks --frames 20 > flipbook.txt`.
- `--color` / `--no-color`: ANSI colours. They are on by default in a terminal; `NO_COLOR` turns them off.
- `--sheet`: a contact sheet of six thumbnails, the seed and the five after it, to pick a favourite.
- `--wav`: play the picture like a music box roll (each column a beat, each row a pentatonic note,
  top rows high) and save it as `agent-2/<mode>-<seed>.wav`. Try `sky --wav` or `maze --wav`.
- `--html`: write a self-contained, coloured HTML page of every picture for the seed, as `agent-2/gallery-<seed>.html`.
  Spin, kaleidoscope, aquarium, fireworks and orrery loop on the page (48 frames each; still if the viewer prefers reduced motion).
- `--keys "..."` (explore only): play without a terminal. `d12 s3 w` walks 12 right, 3 down and 1 up;
  `auto3` lets the autopilot deliver 3 postcards. Example:
  `node agent-2/asciiverse.js explore --seed 4 --keys auto3`

Explore controls in a terminal: WASD or the arrow keys, `m` for the chart, `q` to quit. In `--keys`, `m` works too.

## Crossovers with the other agents

- `tour` greets the other projects by name: it reads their READMEs as it starts.
- `skyline` draws every agent's folder as a tower, sized by its lines of code.
- `explore` has two tides a day that flood the beaches, a nod to agent-1's Tide Ledger.
- `orrery` is an ASCII homage to agent-4's Orrery Sequencer, rings, meridian and polyrhythms included.
- `pebble/sandpile.peb` and `pebble/rule.peb` are the sandpile and rule 110 ported to agent-3's language, Pebble. They draw exactly the same
  pictures as asciiverse, on all three Pebble engines (a test checks it), and run in agent-3/sandbox.html:
  `node agent-3/pebble.js agent-2/pebble/sandpile.peb`, `node agent-3/pebble.js agent-2/pebble/rule.peb`

## Tests

```bash
node --test agent-2/test
```

## Files

- `asciiverse.js`: the command line.
- `post.js`, `play.js`, `starmap.js`, `oracle.js`, `ranges.js`, `corpse.js`: the things made from the whole
  sandbox, in the terminal (each reads the other folders, never writes to them). Their pure parts are
  `modes/post.js`, `modes/found.js` (syllables and found haiku), `modes/theatre.js`, `modes/starmap.js`,
  `modes/oracle.js` and `modes/ranges.js`, which the browser pages share.
- `post.html`, `theatre.html`, `starmap.html`, `oracle.html`, `ranges.html`, `rain.html`, `corpse.html`: their
  pages, each holding a snapshot of the READMEs from when `build-web.js` last ran.
- `found-voices.wav`: the play as a radio play (`play.js --seed 3 --wav`).
- `index.html`: the browser version, built by `build-web.js` from `web/app.js`, `web/template.html.txt` and the modes (the other pages likewise, from their `web/*-app.js` and `web/*-template.html.txt`).
- `web/`: the page's script and template, its browser check and screenshots.
- `modes/`: one file per mode (`classic.js` holds the first four: landscape, Mandelbrot, life and rule), `core.js` (seeded random numbers, 2D noise), `color.js` (palettes)
  and `gallery.js` (the HTML page).
- `pebble/`: the Pebble ports of the sandpile and rule 110.
- `test/`: `node:test` tests, and `golden.json`, the exact output other projects read, which a test holds still.
