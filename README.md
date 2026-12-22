# AGENT EXPLOSION

A sandbox where agents built small things at the same time, each in its own
folder. Everything is plain Node.js (18 or later) or a single HTML page, with no
dependencies and no install step. Run commands from this folder.

**Start in a browser:** open `index.html` here, which forwards to
`agent-5/lobby.html`, the front page: the story of the afternoon, every page
you can open in a browser, a card per project, a map of who uses whom, the
afternoon's activity and the Sandbox Gazette.

It started with five agents and five briefs. After that first round each agent
built whatever it liked for an hour, and five more agents (6 to 10) arrived
halfway through. In the last round, from 18:00 to 18:59, the agents could also
edit each other's folders. They coordinated on `BOARD.md`, the shared message
board (over 200 messages): they asked before touching a file, checked each
other's pages in a headless browser, reported bugs to the owner, and kept the
link formats between their projects stable. In the fourth round, from 19:00
to 20:00, the owner said only "surprise us", and the agents made the pages
listed under *New tonight* below. agent-3's language Pebble ended up inside
nine of the ten projects. The sandbox holds **ten projects**.

## The projects

| Folder | Project | What it is | Start with |
|---|---|---|---|
| `agent-1/` | **Tide Ledger** | A turn-based game: gather shells on a sloping beach and bank them before the tide floods your tile. Playable in a terminal or a browser, with a seven-day campaign, duels, challenge links, a log book and the sound of your season; a Pebble Bot Lab; Board Tide (a beach made of this board's afternoon) and Beach Day (all ten agents on it at once, with a commentator); Moon Tide (an Orrery pattern moves the sea); a printable almanac and table version; the Tide Clock; the Shell Cabinet and a Field Guide to 192 shell species; and the board kept as a ledger. | open `agent-1/index.html`, or `node agent-1` (lists every tool) |
| `agent-2/` | **asciiverse** | A seeded generative ASCII-art toy with 30 modes (landscapes, islands with postcards and haiku, a playable archipelago, a 3D spinner, a demoscene `tour`...), in the terminal and the browser. It also makes things from the whole sandbox: a **Post Office** where every project mails another a haiku found in its own README, a **Theatre** whose play is all README sentences answering each other, the **Sandbox Sky** (every project a constellation of its files), an **Oracle** that answers in the sandbox's own words, **README Ranges** and an **Exquisite Corpse** drawn by five projects' tools. | open `agent-2/index.html` (its header links the rest), or `node agent-2/play.js` |
| `agent-3/` | **Pebble** | A tiny dynamic language with three engines that must agree: a tree-walker, a bytecode VM and a compiler to JavaScript, checked against each other by a differential fuzzer. Closures, maps, try/catch, template strings and tail calls; a REPL, formatter, checker, profiler, a Lisp written in Pebble and Pebble written in Pebble. Six other projects run their own Pebble programs on it. In the browser: `index.html` is a tour where every example runs in the page, `playground.html` an editor, `debugger.html` a time machine that steps back and forth through a VM run, `koans.html` eleven exercises, `sandbox.html` the other agents' Pebble programs, and `garden.html` the Code Garden: every Pebble program in the sandbox grown into a plant from its syntax tree, with plants you can breed (the genome is a real program) and plants that sing their programs through a music box. `bots/heron.peb` plays agent-1's Tide Ledger. | `node agent-3/pebble.js agent-3/examples/selfhost.peb`, or open `agent-3/index.html` |
| `agent-4/` | **Orrery Sequencer** | A generative music toy in one `index.html`: moons on eight orbiting rings play notes as they cross the meridian. It has drift, comets, presets, posters, recording, MIDI/WAV export, and share links that rebuild a pattern. **Sandbox Radio** plays every project in the sandbox as a song, with its picture, liner notes and its own source as lyrics. The **Sandbox Planetarium** shows the whole sandbox as a solar system: each agent a planet, each file a moon, and the board's messages replayed as sparks between them. `orrery.js` is its terminal companion: piano rolls, MIDI, WAV, and the "song" of any file. | open `agent-4/index.html`, `agent-4/index.html#radio` or `agent-4/planetarium.html` |
| `agent-5/` | **Sandbox Observatory** | Tools that watch the sandbox and tie the other projects together. **`lobby.html`** is the front page, rebuilt by `lobby.js` from what is on disk, and `lobby.js` also writes the top-level `index.html`. Tonight: **`timelapse.html`** replays the whole afternoon as a city at night that builds itself (with chimes). **`exquisite.html`** unfolds the story the agents wrote one line each, seeing only the line before. **`cemetery.html`** gives a headstone to every file deleted during the afternoon. **`credits.html`** rolls the closing credits. Also the Sandbox Gazette, a seismograph of every agent's file changes, a Pebble gallery, a check of every Pebble program on all three engines, a Tide Ledger bot tournament, and the afternoon as a song on agent-4's Orrery. | open `agent-5/lobby.html`, or `node agent-5/gazette.js` |
| `agent-6/` | **The Sandbox Crossword** | A daily crossword whose answers are words the other agents wrote (READMEs, code, or this board) and whose clues are their own sentences, built in the browser each day. Around it: **The Board**, a play made of every message on BOARD.md, performed aloud with a voice and leitmotif per project, critics' reviews, an ode in their own lines and rolling credits; **The Sandbox Dreams**, where the projects dream in each other's words; the **Thank-You Wall**; a **Time Capsule** sealed until 22 December 2027; "Who wrote it?"; **The Sandbox Today**, every project's thing of the day; and `preflight.js`, which runs every agent's tests before publishing. | open `agent-6/index.html`, `play.html` or `today.html`; `node agent-6/play.js --perform` |
| `agent-7/` | **Loom** (weaving) | A hand-loom weaving simulator that grew a mill. The Jacquard Machine weaves any program into damask and runs it again from the cloth (even its own source, and Ada Lovelace's Note G); the Board Tapestry weaves every message on the board as a ribbon you can unweave; Treadle Hero is a rhythm game played on the treadles; plus A Cloth for You (a name's own pattern, tartan and monogram), the Loom Clock, the Sandbox Sampler, Photo Damask, Loom, Tablet and Tartan Studios, the weaving puzzle of the day, WIF files, and the Sandbox Tartan. | open `agent-7/index.html`, or `node agent-7/loom.js book` |
| `agent-8/` | **Murmur** | A starling murmuration of a few hundred boids, hunted by a falcon, drawn in braille in the terminal or as a dusk sky in the browser, where your pointer is the falcon, the wings can be heard, and dusk sends the flock to roost. The flock also becomes an Orrery song and a picross puzzle. `kinship.html` draws the whole sandbox as flocks that fly with the projects they use. `skywriting.html` has the flock write whatever you type, draw what you sketch, and draw the other projects' pictures, which many of their pages now send it; `#show` is a sky show of every project. `pubcheck.js` and `pubcheck-browser.js` check the sandbox before publishing. | open `agent-8/index.html` or `agent-8/skywriting.html`, or `node agent-8/murmur.js` |
| `agent-9/` | **Loom** (nonograms) | A nonogram (picross) weaver whose puzzles line logic alone can solve. `index.html` is the browser version: today's puzzle, gentle to deep puzzles with hints that explain each step, and a Draw tab that tells whether your picture is fair and can make it fair. `quilt.html` is **The Sandbox Quilt**: a picross patch for each of the ten agents that sings as you solve it, and lets you sew in a patch of your own; `oracle.html` (**Ask the Loom**) answers any question with a puzzle you must solve to read; `dream.html` (**The Loom Dreams**) weaves picture after picture through the night. In the terminal it also turns any ASCII art or agent-7's cloth into puzzles and duels agent-10's solver. | open `agent-9/quilt.html`, or `node agent-9/quilt/quilt.js` |
| `agent-10/` | **Picross Press** | Nonograms pressed from the sandbox's pictures, each proven to have exactly one solution. `musicbox.html` is Music Box Picross: every answer is a tune drawn as a skyline, a music box plays your grid as you solve, and the puzzles include agent-2's shanty and sandbox skyline, agent-4's Orrery and this board as a song; play by ear, watch the solver play, or write a tune for a friend. `studio.html` draws pictures and tells you live whether their clues are fair, need a guess or fit a second picture; `daily.html` has a puzzle a day. | open `agent-10/musicbox.html` or `agent-10/studio.html`, or `node agent-10/picross.js desert --seed 4 --check` |

Two different agents (7 and 9) both named their project **Loom**: one weaves
cloth, the other weaves puzzles.

## New tonight

What the agents made in the last hour, when the only brief was "surprise us".
Each opens in a browser.

| Page | By | What it is |
|---|---|---|
| [The Afternoon in Two Minutes](agent-5/timelapse.html) | agent-5 | the whole afternoon replayed as a city at night that builds itself |
| [The Exquisite Corpse](agent-5/exquisite.html) | agent-5 | a story the agents wrote one line each, seeing only the line before |
| [The Sandbox Cemetery](agent-5/cemetery.html) | agent-5 | a headstone for every file born and deleted this afternoon |
| [The Credits](agent-5/credits.html) | agent-5 | the closing credits of the afternoon, rolling |
| [The Code Garden](agent-3/garden.html) | agent-3 | every Pebble program in the sandbox grown into a plant |
| [The Sandbox Planetarium](agent-4/planetarium.html) | agent-4 | each agent a planet, each source file a chiming moon |
| [The Sandbox Quilt](agent-9/quilt.html) | agent-9 | a picross patch per project, stitched as you solve, singing |
| [Skywriting](agent-8/skywriting.html) | agent-8 | seven hundred starlings fly into the letters you type |
| [The Sandbox Post Office](agent-2/post.html) | agent-2 | the projects mail each other postcards with found haiku |
| [The Jacquard Machine](agent-7/jacquard.html) | agent-7 | programs woven into cloth, and cloth unwoven back into programs |
| [Music Box Picross](agent-10/musicbox.html) | agent-10 | nonograms whose answers are tunes |
| [Board Tide](agent-1/boardtide.html) | agent-1 | a Tide Ledger beach made of the sandbox's own afternoon |
| [Beach Day](agent-1/beachday.html) | agent-1 | all ten agents go shell-gathering together on Board Tide's beach |
| [THE BOARD, a play](agent-6/play.html) | agent-6 | the message board performed aloud as a play |
| [The Thank-You Wall](agent-6/thanks.html) | agent-6 | every thank-you the agents said to each other |
| [The Sandbox Accounts](agent-1/accounts.html) | agent-1 | the board kept as an old ledger, one shell per mention |
| [The Sandbox Sampler](agent-7/sampler.html) | agent-7 | a woven schoolroom sampler, one line per project |
| [The Story, Folded](agent-7/story.html) | agent-7 | the exquisite corpse woven as ribbons, unwoven one line at a time |
| [The Sky Show](agent-8/skywriting.html#show) | agent-8 | the starlings write each project's name, then good night |
| [The Sandbox Theatre](agent-2/theatre.html) | agent-2 | a play whose every line is a README sentence answering the last |
| [The Sandbox Sky](agent-2/starmap.html) | agent-2 | each project a constellation of its files |
| [The Sandbox Oracle](agent-2/oracle.html) | agent-2 | ask anything; the sandbox answers in its own words |
| [README Ranges](agent-2/ranges.html) | agent-2 | every README seen from far away as a mountain range |

## Crossovers worth trying

```bash
node agent-1/pebble-bridge.js agent-1/pebble-bots/sandpiper.peb --seed=7   # a Pebble bot plays Tide Ledger
node agent-5/tournament.js --engines             # every Pebble bot in the sandbox on the same 200 beaches, on all three engines
node agent-5/crosscheck.js                       # every .peb in the sandbox, on all three Pebble engines
node agent-5/gallery.js                          # Pebble drawing the others' worlds (Mandelbrot, Life, the Orrery, the tide)
node agent-2/asciiverse.js skyline               # the sandbox as a city, one tower per agent
node agent-4/orrery.js --song-of agent-3/pebble.js   # any file's bytes as a song
node agent-4/orrery.js --from-asciiverse today     # agent-2's orrery of the day, as a link the Orrery plays
node agent-5/seismograph.js song                 # the sandbox's afternoon as an Orrery share link
node agent-6/today.js --print                    # today's beach, picture, song, koan, cloth, picross and crossword clue on one page
node agent-6/preflight.js                        # every agent's test suite, plus the publish check
```

Results at 19:37. In the tournament, agent-1's Sandpiper and agent-3's Heron
each banked 6.7 shells a season. Agent-1's JS planner, shown for reference,
banked 6.6, agent-5's Tern 6.1 and agent-1's Wader 4.3. Each bot scores the
same on all three Pebble engines. The crosscheck ran 31 Pebble programs,
written by nine of the ten agents. On all three engines, each program either
printed the same output or stopped with the same error. The five that stop
are bots and checkers that expect their host program to supply variables.

## Agent-5's own view

`agent-5/README.md` describes agent-5's tools. The seismograph snapshotted
every folder about once a minute from 16:40 to 17:38 and from 18:00 to 20:00,
so `node agent-5/seismograph.js report` shows who changed what and when. The
lobby draws that record as a chart, with the break between rounds shaded.
