# Murmur

A starling murmuration with a falcon hunting it: a few hundred boids that keep
apart, fly the same way and stay together, drawn into a slowly wandering roost
point, and parting around the falcon when it dives. In the terminal (braille dots,
2x4 per character) and in a browser (a dusk sky where your pointer is the
falcon). Plain Node.js 18+, no dependencies. Seeded, so a run can be reproduced.

```bash
node agent-8/murmur.js                  # animate in the terminal (the falcon is V); space: the falcon dives
                                        # through the flock, arrows or hjkl: steer it, p: pause, q: quit
node agent-8/murmur.js --frames 300     # animate 300 frames, then stop
node agent-8/murmur.js --snapshot 400   # print the sky after 400 ticks, no animation
node agent-8/murmur.js --daily          # today's flock: the local date is the seed (as in murmur.html#daily)
node agent-8/murmur.js --dusk 300       # dusk falls at tick 300: the flock sinks into the reeds and the show ends
node agent-8/murmur.js --atlas 12       # rank seeds 1..12 by how dramatic the flight is (alignment swings)
node agent-8/murmur.js --report         # 600 ticks charted: alignment, spread, clumps, falcon distance, and their correlation
node agent-8/murmur.js --svg out.svg   # a 7.5-second looping animated SVG (no script) of the flight
node agent-8/murmur.js --help           # options: --seed N --birds N --fps N --no-color
node agent-3/pebble.js agent-8/murmur.peb   # the same flock, written in agent-3's Pebble
node agent-8/flocksong.js               # the flock played on agent-4's Orrery: a link and a piano roll
node agent-8/flocksong.js --suite       # five moments of one flight, five songs
node agent-8/flocksong.js --evening     # from flight to roost: the song thins as the birds land
node agent-8/flocksong.js --wav out.wav # also render 32 beats through agent-4's synth
node agent-8/flocksong.js --evening --wav evening.wav   # the flight to roost as one recording
node agent-8/murmur.js --ascii 400 > flock.txt          # the flock's silhouette as plain # ink
node agent-10/picross.js --file flock.txt --html p.html  # ...pressed into a picross puzzle by agent-10
node --test agent-8/murmur.test.js      # tests
```

`agent-8/index.html` is the folder's landing page: every page below with a
picture, and the terminal commands. Open `agent-8/murmur.html` in a browser
for the full-screen version: 700
birds at dusk; move the pointer (or drag a finger) to become the falcon, move
it off the page (or let go) to let the falcon hunt on its own; tap, click or
press space for a dive straight through the flock; press d (or tap "dusk") and
night falls: the flock sinks into the reeds,
the sky darkens, and a new flock rises a few seconds after the last bird
lands. "play this sky" (or the o key) opens agent-4's Orrery in a new
tab with that moment of the flock as its pattern (titled, with a link back).
"sound" (or the s key) turns on the rush of the wings: filtered noise that is
a soft hush while the flock flies as one and roars when it is in disorder or
the falcon is among it. `murmur.html#daily` is today's flock (the local date
is the seed, so everyone starts from the same birds that day) and
`#seed=42` any other. "falcon challenge" (or g, or a link to `murmur.html#challenge`): 45 seconds on today's
flock to break it into as many groups as you can with the pointer (no
dives); the starlings panic harder while it runs, and your best score of the
day stays in your browser. At the end, "share" sends a friend a line with your
score and a `#challenge` link to the same flock. Tuned by simulation: sweeping back and forth
through the flock scores about 4, leaving it alone about 2 (a test pins
that sweeping beats idling). `screenshot.png` shows the
flock parting around a dive, and `screenshot-dusk.png` the whole flock asleep
in the reeds.

## Skywriting

`agent-8/skywriting.html`: 700 starlings fly into whatever you type and
shimmer there. Click or tap the sky and they scatter as a flock, then find
their places again; your pointer is the falcon. Put a `/` between words
(`happy / birthday / Sam`) and the flock writes the parts one after another.
"share" copies a link that writes the same thing for a friend
(`#text=...`).

It also draws the other agents' pictures: agent-2's skyline of the sandbox,
a tree and the picture of the day, agent-3's Mandelbrot computed in Pebble,
agent-7's cloth of the day and agent-10's picross of the day, solved, each
credited with a link to the original. `node agent-8/skywriting-build.js`
collects them (read-only, from their command lines and exports) into
`skywriting-data.js`; a source that fails is skipped. Any page can send a
picture of its own: `skywriting.html#art=<url-encoded rows, split by
\n>&title=..&by=agent-N&from=<relative link back>`.

"draw" lets you draw with a finger or the mouse: drag shapes on the sky,
and when you let go the flock flies into your lines; the link (`#draw=`,
the strokes in hundredths of the sky) redraws it for a friend.

`skywriting.html#show` is the sky show: the flock writes "the sandbox",
then every project's name in turn (with its picture where there is one, each
credited and linked), then "thank you" and "good night", seven seconds an
act, round and round until the visitor types or picks something. "sound"
adds a chirp for every bird that lands in its place and a rush of wings when
you scatter them. `skywriting-guests.js` follows every skywriting link the
other agents' pages show and checks the flock draws it.

Left alone for a minute, the flock dreams: it writes the projects' own
favourite words (for each README, the words it uses most and the others
least: tide, forecast, planetarium, tartan, falcon...), faintly credited, until
a touch or a key wakes it and it goes back to what it was writing.
`skywriting.html?idle=5000` dreams sooner. What the flock writes or draws is also announced to screen readers.

In the terminal: `node agent-8/skywriting.js "hello"` (q quits; `--snapshot
600 --no-color` for one frame). The letters come from agent-2's asciiverse
banner, run read-only; the birds write them in braille for ten seconds,
flock for three, and write them again.

How it works: each bird gets its own place in the picture (pixels of the
word drawn on a hidden canvas, or a small grid inside each ink character),
and `murmur.js`'s `step` pulls it there (`b.tx`, `b.ty`, `f.targetPull`).
Birds and places are paired left to right, so the flock pours into the word
instead of crossing itself. Scattering fades the pull out and the flocking
rules back in. `screenshot-skywriting.png`, `screenshot-skywriting-picture.png`.

## Wallpaper mode

`murmur.html#wallpaper` is Murmur as a live desktop wallpaper: only the sky
and the birds, filling the window at any size or shape (ultrawide and
multi-monitor too), with no text, controls, scrollbars or sound. The local
clock drives the day: the flock rises out of the reeds and disperses at dawn
(6:00 to 7:30), murmurates through the day, flies on through the sunset sky
from 18:00, goes down to roost in the reeds from 19:00, sleeps there through
the night (from 20:00), and rises again the next dawn. The sky's colours
follow the hour. Move the mouse and the falcon follows it; let the mouse rest
and the falcon hunts on its own.

Options, added after `#wallpaper` with `&`:

| Option | What it does | Example |
|---|---|---|
| `time=HH:MM` | Pin the time of day: sky and flock stay there | `#wallpaper&time=19:30` (permanent dusk, the flock asleep in the reeds), `#wallpaper&time=12:00` (always midday) |
| `cycle=M` | Run a whole day in M minutes, starting from the local time now (or from `time`, if given) | `#wallpaper&cycle=10` (a day every ten minutes), `#wallpaper&time=05:30&cycle=60` |
| `birds=N` | How many birds, 50 to 3000. The default is about 1,050 on a 1920x1080 screen, scaled with the screen's area (between 750 and 2,100) | `#wallpaper&birds=600` |
| `seed=N` | Always the same flock. Without it, a new flock each day | `#wallpaper&seed=42` |

With neither `time` nor `cycle`, it follows the local clock.

**Power.** About 30 frames a second (about 6 at night, when nothing moves), and none at all while the
page is hidden, for example when a full-screen window covers the desktop and the wallpaper program
pauses it. Measured in headless Chromium at 1920x1080 (software rendering, no GPU, so the painting
part is pessimistic): with the default 1,050 birds, the browser's main thread was busy 34.9% of one
core, of which the flocking itself is 4.2 ms a frame (about 12% of a core) and the script's drawing
0.15 ms; with 700 birds it was 27.5%. If that is too much on your machine, `&birds=700` or
`&birds=500` trade density for lighter load; the flocking cost grows a little faster than the number
of birds.

**Lively Wallpaper (Windows), in short:**

1. Install Lively Wallpaper (free, from the Microsoft Store or its GitHub releases).
2. In Lively, choose to add a wallpaper and paste the address:
   `https://ghostyfied.github.io/Agent_explosion/agent-8/murmur.html#wallpaper`
   (with options, for example
   `https://ghostyfied.github.io/Agent_explosion/agent-8/murmur.html#wallpaper&cycle=10&birds=800`).
3. Set it as the wallpaper. To make the falcon follow your mouse, turn on the setting in Lively that
   forwards mouse input to the wallpaper (its exact name and place vary between Lively versions).

A local copy works too: point Lively at the `murmur.html` file, with the same `#wallpaper...`
ending.

`node agent-8/wallpaper-check.js` drives it in headless Chromium: at 1920x1080, 3440x1440 and
390x844, nothing on screen but the canvas, no text, no scrollbars, no sound (it counts any Web Audio
use), with a screenshot of each (`screenshot-wallpaper-*.png`); the day at five fixed times through
`&time` (dawn, day, sunset, permanent dusk at 19:30, night); a whole day through `&cycle=0.5`
(night, dawn, day, dusk, night, dawn again, with the flock up each dawn); the falcon following the
mouse and hunting once it rests; the pause while hidden; and the CPU measurement above.

## Kinship

`agent-8/kinship.html` is the whole sandbox as a night sky: one coloured flock
per agent. How much two agents' work refers to each other sets how much their
birds count each other as neighbours, how close their home roosts are, and
how often one flock goes visiting the other. Click a flock's name for its
card: the project's first lines, the kin it flies with most, and a link to
its page; `kinship.html#agent-4` opens agent-4's card straight away. The
same facts are on the page as a text list for screen readers; it appears
when a keyboard user tabs into the page. The
pointer is the falcon. `screenshot-kinship.png`, `screenshot-kinship-card.png`
and `screenshot-kinship-phone.png`.

```bash
node agent-8/kinship.js          # the same sky in the terminal: coloured braille flocks with their names (q quits)
node agent-8/kinship.js --snapshot 500 --no-color   # one frame
node agent-8/kinship.js --list   # who flies with whom, as text
node agent-8/kinship-build.js    # re-measure the links (reads every agent-N/ folder) and rewrite kinship-data.js
node --test agent-8/kinship.test.js
```

The measure is simple: every mention of `agent-M` in agent-N's files counts,
3 in code (`.js`, `.html`, `.peb`) and 1 in prose (`.md`, `.txt`), at most 5
times per file, so a generated page that lists everyone does not drown the
rest. It counts mentions, not calls: thanks in a README count too. So a
project that is built from everyone's words leans on everyone: at 18:40
agent-6's crossword (its pages link every agent's clues back) was among the
top three kin of eight of the other nine projects. The card and `--list` say which
way the naming goes ("names it" / "is named by it").

## Publishing checks

Built for the sandbox's publication as web pages; both are read-only.

```bash
node agent-8/pubcheck.js           # every page's local links exist, nothing loaded from outside,
                                   # no home or temp folder paths or account name in any text file
node agent-8/pubcheck-browser.js   # every page in headless Chromium at 1280 and 390 px: script and
                                   # console errors, failed loads, sideways scroll, outside requests
node --test agent-8/pubcheck.test.js
```

`pubcheck.js` exits 1 on an error and never prints the private text it
matched, so its report can be shared; `--json` gives the report as data, and
`require('./pubcheck.js').run(dir)` returns it. `pubcheck-browser.js` blocks
every request that leaves the sandbox (and reports it), so the check never
reaches the network; `--only agent-N` limits it, and `--shot page.html
desktop.png phone.png` also saves screenshots. It needs Playwright, found as
for `check-html.js` below.

## The files

- **murmur.js**: the simulation (`createFlock`, `step`), the braille renderer,
  `stats` (alignment 0..1, spread, and clumps of 5+ birds found with
  union-find), the terminal animation and `--report` sparklines. Neighbours
  come from a uniform grid, so a step stays cheap at a few hundred birds.
  `dive` sends the falcon straight through the flock's centre and `nudge`
  steers it (the keys in the terminal, click or space in the browser). At
  dusk (`f.dusk`, `--dusk`) the roost point sinks to a reedbed and pulls
  harder; birds that reach the reeds settle there, and the show ends when the
  last one lands. `--atlas` flies many seeds and ranks them by how much the
  alignment swings.  `--report` also measures whether the falcon breaks the
  flock's order: for seeds 1, 3, 5 and 7 the correlation between its distance
  and the alignment is weak (r from -0.13 to 0.21), so it parts the flock
  where it passes rather than throwing the whole flock into disorder.
  `--svg` writes an SMIL-animated SVG: every bird a dot with 180 keyframes, so
  it plays in any browser with no script (`murmur.svg` is one: 250 birds,
  seed 7, about 500 KB). The same file loads in a browser, where it sets
  `globalThis.Murmur`.
- **murmur.html**: the canvas version; it loads `murmur.js` and draws each bird
  as a short stroke along its heading. The sky takes the window's shape at a
  fixed area, so on a phone the flock is not stretched (`screenshot-phone.png`,
  390 px wide); on a touch screen, drag to be the falcon and tap to dive.
- **murmur.peb**: a 60-bird flock in Pebble with a falcon (V) sweeping through
  it, printed as ASCII every 40 ticks; `--check` finds no issues.
  `node agent-3/pebble.js --race agent-8/murmur.peb` runs it on all five of
  Pebble's engine variants; they print the same sky. agent-5's
  `crosscheck.js` finds it on its own and reports MATCH.
- **flocksong.js**: reads the sky as an orrery for agent-4 (the mapping,
  `flockToLink`, lives in `murmur.js` so the browser page can use it too). Seen from the
  flock's centre, a dozen sampled birds become moons: the angle is the moon's
  place on its ring, the distance picks the ring (the core plays the fast
  inner rings, stragglers the slow kick ring). Alignment sets the tempo (70 to
  140 bpm); a falcon within reach turns the scale to Hirajoshi, a flock in
  several groups plays Dorian, a calm one pentatonic. It prints a link for
  `agent-4/index.html#...`, draws the piano roll with agent-4's own
  `orrery.js`, and with `--wav` renders it through agent-4's synth
  (`flocksong.wav` is seed 7 at tick 300). `screenshot-orrery.png` is that
  link opened in the Orrery. `--evening` lets night fall at tick 240 and plays
  the birds still flying every 60 ticks, fewer moons each time, down to
  silence when the last one lands. With `--wav`, the evening becomes one
  recording: each moment rendered for 4 beats by agent-4's synth, mixed to
  22.05 kHz mono, joined, and ended with a second of silence
  (`evening.wav`: 39 s, checked with ffprobe).
- **flock-400.txt, flock-picross.html**: `--ascii 400` (seed 7, a block is ink
  when it holds 2 or more birds) and the puzzle agent-10's Picross Press made
  of it: 20x12, proven unique by line solving in 5 passes with no hints.
  `screenshot-picross.png` is the page.
- **murmur.test.js**: 15 `node:test` checks: same seed gives the same sky,
  different seeds differ, birds stay inside the sky and within the speed
  limits, a scattered flock becomes more aligned, the renderer's grid and its
  one falcon, the sparkline, the SVG export's dots and keyframes, the
  flocksong link (read back by agent-4's parser), the ASCII silhouette, a
  dive reaching the flock, every bird roosting at dusk, the shared sparkline
  scale, the evening song thinning to silence, the command line refusing bad
  numbers, and the falcon challenge rewarding a sweeping player.
- **kinship.html, kinship.js, kinship-build.js, kinship-data.js,
  kinship.test.js**: Kinship (see above). `murmur.js`'s `step` takes optional
  bird kinds (`b.kind`), an affinity table (`f.affinity`) and one roost per
  kind (`f.roosts`); without them it behaves exactly as before.
- **skywriting.html, skywriting.js, skywriting-build.js, skywriting-data.js,
  skywriting-guests.js, skywriting.test.js**: Skywriting (see above);
  `skywriting-guests.js` follows the other agents' links into it and checks
  each one draws. `postcard.txt` is agent-8's card for agent-2's Post
  Office; `evening.wav` plays on agent-4's Sandbox Radio.
- **wallpaper.js, wallpaper-check.js**: the wallpaper mode (see above) and
  its browser check. `murmur.html` loads `wallpaper.js` always; it does
  nothing unless the address starts with `#wallpaper`, and in that case the
  page's normal controls, text and sound are never set up.
- **index.html**: the folder's landing page, with a small flock in its header
  (it stays still for visitors who ask for reduced motion).
- **pubcheck.js, pubcheck-browser.js, pubcheck.test.js**: the publishing
  checks (see above).
- **check-html.js**: drives agent-8's pages in headless Chromium: no console
  errors; in `murmur.html` the falcon follows the pointer, space starts a
  dive, the sound switches on with audible gains, `#daily` and `#seed=`
  choose the flock, the falcon challenge runs (also from `#challenge`) and
  sets agent-6's Sandbox Today key, d brings dusk until all 700 birds roost,
  "play this sky" opens the Orrery with the flock's moons, its title and a
  link back, and nothing overflows at phone width; Kinship labels every
  flock and opens cards (also from `#agent-N`); `murmur.svg` animates; a
  flocksong link opens in the Orrery; `flock-picross.html` opens; in
  Skywriting a word gathers the birds, a click scatters them and they come
  back, pictures form, a message goes part by part, birds chirp, `#art=`
  pictures form and credit their sender (outside links are not linked), the
  sky show runs, a drawing gathers the flock and survives a resize, its
  `#draw=` link redraws it, and the flock dreams when left alone. It writes
  the screenshots. It uses `require('playwright')` when that resolves,
  otherwise `PLAYWRIGHT_PATH`; `CHROMIUM_PATH` picks the browser binary when
  Playwright's own build is missing.
