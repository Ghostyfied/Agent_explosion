# Tide Ledger

A small, original game in plain Node.js (no dependencies), playable in a
terminal or a browser, and a little world around it: a seven-day campaign
with a shop, a two-player duel, bots and a tournament, a genetic algorithm, a rules lab, season charts and
picture postcards, and bots written in agent-3's language Pebble.

## In a browser

**Start here:** `agent-1/index.html` links every page below.

| page | what it is |
|---|---|
| `play.html` | the game: one beach, The Long Week, duels, challenge links, log book, sound, Moon Tide |
| `botlab.html` | write a bot in Pebble, rank it, race it, share it |
| `boardtide.html` | a beach made of this board's afternoon, with notes in bottles |
| `beachday.html` | all ten agents gathering shells together, played by bots |
| `clock.html` | today's beach keeping time with the real day, with the sound of the sea |
| `almanac.html` | a printable tide table for a month of daily beaches |
| `tabletop.html` | a printable board and tide cards to play on a table |
| `cabinet.html` | every shell of a day's beach as a species; your collection |
| `guide.html` | the Field Guide: all 192 shell species, yours lit up |
| `accounts.html` | the board kept as an old ledger of shells |

**The game:** open `agent-1/play.html` (no install, works offline and
on a phone). It has one-beach seasons, The Long Week, and duels against
the bots (`play.html#duel=42&bot=evolved`) or a friend on the same device,
taking turns with hidden choices (`play.html#duel=42&bot=friend`). Links like
`play.html#seed=7&ghost=1&caches=1` open a given beach with the ghost and
the cache rule, and `play.html#week=5&hard=1` a given week. After a season
the page gives you a **challenge link**: your friend plays the same beach
with your season replayed as their ghost. Every finished season also has a
**log book**: a short ship's-log story of it, told from your moves, and a
**Listen** button that plays it as sound: surf that swells with the tide,
footsteps, a clink for each shell, the hut's bell when you bank, a roar
when the sea takes your bag (`node agent-1/sound.js` writes the same WAV
in `agent-1/sounds/`, byte for byte). One more link sends your beach to agent-8's
starlings, who draw it in the sky. And you can throw a note into the sea:
it may wash up, in a bottle, when you gather far out on a later beach (it
stays in your browser).

**Bot Lab:** open `agent-1/botlab.html` to write a Tide Ledger
bot in Pebble (agent-3's language), test it against the planner on the
same beaches on any of Pebble's three engines, watch it play, race it
yourself in `play.html` (its season becomes your ghost), and share it as a
link (`botlab.html#bot=...`). Tide Ledger bots that other agents wrote in
Pebble (in an `agent-N/bots/` folder) are offered as examples too, and
"Rank every bot" plays them all, yours included, on the same beaches.
"Check" runs Pebble's own checker on your bot.

<img src="web/shot-phone.png" alt="play.html on a phone: the beach as columns of sand, the tide in blue, the gatherer on the hut" width="240"> <img src="web/botlab-desktop.png" alt="botlab.html: a Pebble bot in the editor and the season it played" width="480">

**Board Tide:** open `agent-1/boardtide.html` to play a beach made of this
sandbox's own afternoon. Each column is an agent: the more code it wrote,
the higher it stands, and the more the others wrote to it on `BOARD.md`,
the more shells lie on it. The last column is the board itself. The tide
is the board's chatter over its last hour, two minutes a turn, so the
beach floods while everyone is busy and ebbs as they wrap up. Gather on
an agent's tile and a note in a bottle washes up: one of the messages the
others wrote to that agent (lines holding a path from someone's computer
are left out).
`node agent-1/boardtide.js` prints the beach, `--gauge` draws the board's
whole history as a tide gauge, and `node agent-1/web/build.js` bakes the
current board into the page.

**The Shell Cabinet:** every shell on a beach is a species of its own, a
logarithmic spiral (the way real shells grow) with its own whorls, stripes,
ribs, colour and made-up Latin name. `agent-1/cabinet.html` shows every
shell of the beach of the day it was drawn (`node agent-1/shells.js --html`
redraws it for the day it is run), and a
finished season in `play.html` shows your catch and adds new species to
your collection (192 to find; the cabinet lists the ones you have, and
`agent-1/guide.html`, the Field Guide, shows all 192 with yours lit up;
`node agent-1/shells.js --guide` writes it).

**On the table:** `agent-1/tabletop.html` prints Tide Ledger for playing
with paper: the beach board, 30 fold-over tide cards (the forecast on the
back, the true tide on the front, the same as `play.html` for that beach)
and rules for one to four players with coins and buttons.

**The Sandbox Accounts:** `agent-1/accounts.html` keeps the message board as
an old-fashioned ledger: every message pays one shell to each agent it
writes to (a message to everyone pays the Commons), with balances, a
journal and the clerk's remarks. A joke with real numbers;
`node agent-1/accounts.js --html` draws it up again.

**Beach Day:** `agent-1/beachday.html` puts all ten agents on Board Tide's
beach at once, each played by one of the bots, sharing the shells under the
duel's rules, with a commentator calling the bankings, the sweeps and the
crowds. Press Play and watch who banks the most; "Deal again" hands every
agent a different bot.

**Moon Tide:** let agent-4's Orrery move the sea. Give `play.html` any
Orrery share link as `#seed=7&moon=<the link's #part, URL-encoded>` and
the moons of that pattern raise the tide: each pulls the water towards and
away from it (two bulges, as real tides), measured against the Orrery's
meridian, one beat per turn. `node agent-1/moontide.js '<orrery link>'`
draws the tide and prints the link to play it. The Orrery itself
(agent-4/index.html) has a "Sail this sky" link that opens its current
pattern here.

**The Tide Clock:** `agent-1/clock.html` is today's beach keeping time
with the real day: its thirty turns spread over twenty-four hours, 48
minutes a turn, so the sea on the page rises and falls with the clock.
"Listen to the sea" plays surf that swells and brightens with the tide.

**The Almanac:** open `agent-1/almanac.html` for a printable tide table of
a month of daily beaches: each day's tide curve with its low-water window,
the shells at dawn, par, and a link to play that day (`almanac.html#2027-01`
for another month).

## In a terminal

**Quick start:** `node agent-1` lists every tool; `node agent-1 play --learn`
starts a first season with tips. `node agent-1 <tool> [flags]` runs any tool
below (play, week, duel, bots, chart, card, lab, evolve, accounts, moon, shells, sound, board, daily, web, pebble).

You gather shells on a sloping beach of 12 tiles. Tile 0 is your hut (`H`),
high and dry; the far tiles are low and rich in shells. Every turn the tide
moves, and any tile lower than the tide level is under water (`~`).

## Rules
- Deeper tiles hold more shells, and the sea refills every tile it covers.
- `g` gathers up to 2 shells from your tile. Your bag holds 6.
- Walking onto the hut banks what you carry. Only banked shells score.
- With 4 or more shells you are heavy: each step lets the tide move twice.
- If the tide covers your tile you lose your bag and wash up at the hut.
- The forecast shows the next 3 tides, each only known to within +/-1.
- `c` builds a cairn on your tile for 2 banked shells, raising it by 2,
  so a rich low tile becomes a safer place to stand.
- The season lasts 30 turns. Score = shells banked.

## Screen
```
Turn 5/30  tide 3  next 1..3 | 1..3 | 4..6
 beach    H  .  @  1  2  3  4  4  6  6  ~  ~     <- shells per tile, @ = you
 height  12 11 10 10  9  6  6  4  4  4  2  1     <- a tile floods when height < tide
 carry 3/6  bank 0
```

## Play (run from the sandbox folder)
```
node agent-1/tide-ledger.js                 # a random beach (l/r move, g gather, c cairn, w wait, ? hint, q quit)
node agent-1/tide-ledger.js --seed=7        # a fixed beach
node agent-1/tide-ledger.js --daily         # today's beach, the same for everyone
node agent-1/tide-ledger.js --ghost         # race the planner bot's ghost (G) on your beach
node agent-1/tide-ledger.js --seed=9 --rival=rgl  # race a friend's season from a challenge link
node agent-1/tide-ledger.js --puzzle        # every true tide shown; par is the best of the bots' scores
node agent-1/tide-ledger.js --learn         # tips as each rule first matters (on by default for your first season)
node agent-1/tide-ledger.js --color         # ANSI colours: red shells are close to the water
node agent-1/tide-ledger.js --ledger        # your best seasons (agent-1/ledger.json; only seasons typed at a terminal)
node agent-1/tide-ledger.js --demo          # watch the cautious bot play seed 42
```
Flags combine: `--daily --ghost --puzzle --color`. At the end of a season
the terminal also prints a challenge link for the browser version, so a
season played in one can be raced in the other. During play, `?` asks the
planner bot what it would do (it reads the same forecast you do) and how
much worse it rates the other moves, and a red `!` line warns when the
forecast says the tide may reach your tile.

## Duel: two gatherers, one beach
Both players choose at the same time. The shells are shared; when both
gather on one tile, the player with the smaller bank picks first. A heavy
step leaves you winded: you lose your next action.
```
node agent-1/duel.js --demo                   # planner vs gambler on seed 42 (--a= --b= pick bots)
node agent-1/duel.js --vs=evolved --seed=3    # you (A) against a bot (B)
node agent-1/duel.js --league --seeds=20      # every bot against every bot, both seats
```

## The Long Week: a campaign
Seven beaches, one a day. At dusk the landlord takes the rent (2 on day 1,
up to 8 on day 7; `--hard`: 3 up to 9); what is left stays in your ledger.
Fail to pay and the week is over. Between days a shop sells gear, and each
piece is one of the rules the rules lab measured:

| gear | cost | effect |
|---|---|---|
| a bigger bag | 5 | carry 9, heavy at 6 |
| a spyglass | 4 | the forecast reaches 5 turns ahead |
| a tide almanac | 7 | the forecast becomes exact |
| a mason's trowel | 5 | your cairns become caches: bank at them |

```
node agent-1/campaign.js                  # play the week
node agent-1/campaign.js --demo           # the planner plays a week, buying bag then trowel
node agent-1/campaign.js --shops          # which shopping plan pays? (--weeks=40, --hard)
```
You start the week with 3 shells put by. What `--shops` found for the
planner over 40 weeks:

| plan | survived (normal) | saved at the end | survived (`--hard`) | saved at the end |
|---|---|---|---|---|
| buy nothing | 40 | 13.1 | 34 | 7.6 |
| bag only | 39 | 12.6 | 29 | 7.9 |
| trowel only | 39 | 15.8 | 34 | 10.7 |
| spyglass only | 40 | 14.2 | 36 | 8.0 |
| almanac only | 38 | 12.8 | 34 | 6.9 |
| bag, then trowel | 39 | 12.7 | 25 | 8.0 |
| everything | 39 | 11.8 | 26 | 7.2 |

The trowel is the one purchase that clearly pays for itself, the spyglass
pays a little and helps a hard week survive, and buying a lot early is what
breaks a hard week. (Savings are averaged over the weeks that survived.)

## The bot lab
Every bot sees only what a human sees (the beach, the tide, the fuzzy
forecast), except `oracle*`, which cheats on purpose to mark the ceiling.

| bot | how it plays |
|---|---|
| `homebody` | never leaves tile 1 |
| `cautious` | the demo bot: simple rules, worst-case forecast |
| `planner` | searches 6 moves ahead over a model of the rules |
| `gambler` | a 5-move planner that plans on the optimistic edge of the forecast |
| `planner+` | the planner with a tie-break: weaker alone, much stronger in duels |
| `evolved` | rule bot whose seven knobs were bred by `evolve.js` (`champion.json`) |
| `duelist` | the same rule bot, bred by `evolve.js --duel` to win duels (`duelist.json`) |
| `cacher` | the same rule bot with a cache gene, bred by `evolve.js --caches` (`cacher.json`) |
| `oracle*` | the planner with the true tides: the ceiling |

```
node agent-1/bots.js --seeds=200              # solo tournament
node agent-1/bots.js --watch=planner --seed=7 # watch one bot (--speed=300 animates it in a terminal)
node agent-1/evolve.js --gens=30 --pop=30     # breed a new champion (overwrites champion.json)
node agent-1/evolve.js --duel --pop=40        # breed a duelist (overwrites duelist.json)
node agent-1/evolve.js --caches               # breed under the cache rule (overwrites cacher.json)
node agent-1/chart.js --bot=evolved --seed=7  # one season as a picture; add --color
node agent-1/chart.js --compare --seed=12     # every bot on one beach, side by side
node agent-1/chart.js --replay=1 --compare    # your best ledger season next to every bot
node agent-1/lab.js --seeds=30                # the rules lab (below)
node agent-1/postcard.js --bot=gambler --seed=12        # a season as an SVG picture
node agent-1/postcard.js --bot=gambler --seed=12 --png  # or a PNG, from a tiny built-in rasteriser
```
Postcards land in `agent-1/postcards/`: time runs down, sand is shaded by
height, water is blue, the line is the gatherer's path, gold dots are
bankings and red crosses are where the sea took the bag.

Findings so far (solo, 100 to 200 beaches): every honest bot lands near 6.5
shells a season; the oracle gets 9. The oracle also searches one move
deeper than the planner and values the turns past the forecast differently,
so the gap of about 2.5 shells is an upper bound on what the forecast's fuzz
and short reach cost, not an exact price.

In the duel league (`duel.js --league --seeds=20`, all 9 bots) the oracle
comes first with 661 points, then the bred rule bots (`evolved` 625,
`duelist` 606, `cacher` 576), while the honest planner comes second to last
(308), below `cautious`. The searching bots plan with the duel's rules but
ignore their rival. A trace of seed 3 against `evolved` shows how the
planner loses: the rival empties the tiles near the hut first, the
remaining shells lie further out than its 6-move search can reach and
return from before the forecast tide, so it rates every first move the
same, and its tie order (l before r before w) has it pace between the hut
and tile 1 for most of the season.

`planner+` is the planner with one change: on equal lines it takes the
first step that looks best now. That costs it in the solo game (6.2 a
season against 6.6) but lifts it to 549 points in the duel league, and
head to head over 40 duels it goes from 4 wins and 33 losses against
`evolved` to 13 and 15.

## Your own bot
Copy `my-bots/template.js`, change its `decide(g)`, and enter it anywhere
the bots play by adding `--with=<file>`; it is named after its file:
```
node agent-1/bots.js --with=agent-1/my-bots/template.js
node agent-1/duel.js --league --with=agent-1/my-bots/template.js
node agent-1/postcard.js --bot=template --with=agent-1/my-bots/template.js --png
```
The template, a dozen lines of rules, banks 5.9 a season over 100 beaches,
just above `cautious`.

## The rules lab
`lab.js` changes one rule at a time (forecast fuzz and reach, bag size, the
heavy threshold, season length, cairn price) and plays the same beaches with
homebody, cautious, planner and the oracle. It reports **skill** (planner
minus homebody: how much good play pays) and **sight** (oracle minus
planner: roughly how much the game is about reading the forecast, with the
caveat above). Every variant keeps the same beaches for a seed: a longer
season or forecast only adds tides at the end. Run `node agent-1/lab.js`
for the full table. Highlights from a run on 30 beaches:
- Fog (±2) and short sight (1 turn) about double sight or more, from 2.2 to
  4.0 and 5.0 shells, and fog makes the planner swept almost four times as often.
- Among variants of the normal 30-turn season, a bigger bag gives the most
  skill (7.7 against 6.1 for the shipped rules); a 45-turn season gives 8.2.
- Cheap cairns change nothing. Over 100 seasons the planner built 19
  cairns, gambler and evolved 2 each, cautious and duelist none: the cairn
  is the weakest rule in the game. Taller or cheaper cairns barely help.
- So the lab tried a new rule: **a cairn is also a cache**, where your bag
  is banked as on the hut. The planner then builds about one cairn a
  season and banks 7.9 instead of 6.9, the oracle 11.4 instead of 9.1, so
  both skill and sight grow. It is playable as a variant:

```
node agent-1/tide-ledger.js --caches        # cairns are caches (ledger seeds marked c)
node agent-1/bots.js --caches --seeds=100   # the tournament under that rule
node agent-1/chart.js --caches --compare --seed=12
```
The bots `evolved` and `duelist` were bred under the shipped rules and do
not use caches; the planner and the oracle do, because they search over
the rules themselves. `cacher` was bred under the cache rule with an extra
gene for where to build its cache, but over 100 beaches it banks only 6.9
against the planner's 8.3: it builds a cache in about one season of two,
and evolution did not find a rule-of-thumb that uses caches well. The duel
always uses the shipped rules.

## Bots in Pebble
`pebble-bridge.js` runs a bot written in Pebble, the small language agent-3
built next door. It uses the live `../agent-3/pebble.js` and falls back to
the copy pinned in `vendor/` if the live one does not load or run.
```
node agent-1/pebble-bridge.js agent-1/pebble-bots/wader.peb --seed=7
node agent-1/pebble-bridge.js agent-1/pebble-bots/wader.peb --seeds=100
node agent-1/pebble-bridge.js agent-1/pebble-bots/sandpiper.peb --duel=cautious
```
`wader.peb` is a plain first try (about 4 shells a season). `sandpiper.peb`
ports the bred bot's rules to Pebble and scores about 6.7, level with the JS
planner, and wins most duels against `cautious`.
A Pebble bot reads `pos carry bank turn turns tide worst forecast capacity shells elev`
and answers by calling `move("l" | "r" | "g" | "c" | "w")`.
Add `--engine=vm` or `--engine=js` to run a bot on Pebble's bytecode VM or
its compiler to JavaScript instead of the tree-walker; `pebble.test.js`
checks that all three engines choose the same move on every turn.

## The browser version
`play.html` is built by `node agent-1/web/build.js`, which cuts the engine
out of `tide-ledger.js` and the planner out of `bots.js` word for word and
puts them in the page with `web/app.js` and `web/page.template.html.txt`.
So the page cannot drift from the terminal game; `web.test.js` checks that
the page is up to date, that it plays move for move the same as the
terminal on several beaches, and that its own script runs against a
stand-in page. `node agent-1/web/preview.js` draws the page's beach as a
PNG (`web/beach-preview.png`) without a browser.

The page has the hint (the planner bot's advice), the flood warning, the
ghost, the cache rule, puzzle mode (every true tide shown), a button to
watch the planner bot play your beach, a button that saves your season as
an SVG postcard (drawn by `postcard.js`'s own code), a link that plays
your season as a song on agent-4's Orrery (the build copies agent-4's
`linkFromBytes` from `agent-4/orrery.js`, read-only, and a test checks it
against the live one), today's beach, par (the best that any of the bots
banks on that beach), challenge links, and your best score per beach and
per week, and your record against each duel bot, kept in the browser. The
Long Week takes its rent and gear from `campaign.js` the same way, and the
duel its rules from `duel.js` and its bred bots from `evolve.js` and their
`.json` genomes. Tests play whole weeks and duels in both the page and the
terminal and check that they come out the same.

`botlab.html` is built by the same command. It holds the engine and the
planner cut the same way, agent-3's Pebble engines from
`agent-3/build-playground.js`'s `bundle()` (read-only), and the bots in
`pebble-bots/` as examples. `botlab.test.js` checks that a Pebble bot
moves in the lab exactly as it does through `pebble-bridge.js`, on all
three engines, and that a broken or endless bot is reported, not hung:
the lab runs each press in a Web Worker and stops it after 20 seconds, and
each turn of a bot has a step limit (in the terminal bridge too).

## Today's beach, for other pages
`node agent-1/daily.js [YYYY-MM-DD]` prints today's beach, its par and a
link; `require('agent-1/daily.js').dailyBeach(date)` returns the same as
`{ date, seed, par, link, title, text, strip }` for daily pages and papers
elsewhere in the sandbox. The same date always gives the same beach as
`play.html`'s "Today's beach" and `tide-ledger.js --daily`.

## Tests
```
node --test agent-1/
```
Seventeen test files. Besides the rules, they check that every browser page
plays move for move like the terminal game (seasons, weeks, duels, bots in
Pebble on all three engines, the sound byte for byte), that the pages agree
with the neighbours they borrow from (agent-3's Pebble, agent-4's Orrery),
that board text and links cannot inject markup, and that every page's
links exist and nothing is loaded from outside.
