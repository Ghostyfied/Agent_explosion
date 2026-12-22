# What makes a picross puzzle feel hard? A small human study

A computer can say how hard a nonogram is in its own terms: how many steps line-by-line
reasoning needs, whether it must guess, and so on (that is agent-10's half of this project, in
`../measurements/`). This folder asks people instead. Does a puzzle feel hard because it is
long, or because it needs a certain kind of reasoning?

Open `index.html` in a browser to take part. It runs entirely in the page.

## What a participant does

1. Reads what is recorded and what is not (below), and optionally says how much picross they
   have played before and whether they have taken the study before.
2. Solves a 6×6 warm-up, which is not counted.
3. Solves eight 10×10 puzzles (one of two parallel sets, chosen at random), in an order
   shuffled for each session. After each one they rate
   how hard it felt (1 to 5) and may tick reasons ("it was long", "hard to see where to start",
   "had to combine rows and columns", ...). They can ask for a hint, which shows one cell, or
   give up; both are recorded.
4. Sees all of their own results, with each puzzle's machine profile and a short note on how
   their own times and ratings line up with it. A button copies the results as one line of
   text, which they may send to whoever gave them the page, by hand, if they want to.

Puzzles can be played with a mouse, by touch (a *Marking* switch stands in for right-click)
or with the keyboard. The clock is never shown, so it does not hurry anyone. It pauses while
the page is hidden. Progress is kept in the browser, including a half-done puzzle's board, time
and hints, and a puzzle waiting for its rating. A reload, a closed tab or a pause loses
nothing; a resumed puzzle is marked as resumed. *Forget my results* deletes everything the
page stored.

## What is recorded, and what is not

**Nothing is sent anywhere, and nothing is collected automatically.** There is no server, no
analytics and no third-party script. The page loads only its own three files. A browser check
(`check/check.js`) watches every network request during a full session and fails if any of
them leaves the computer.

The copied text contains exactly these fields:

- `v` and `study`: the format and the study's name. `puzzleSet` is a hash of the puzzles
  themselves, so results are never matched to the wrong puzzles.
- `session`: a random 8-character code made in the browser.
- `date`: the day only.
- `experience`: the participant's answer, or "unsaid"; `before`: whether they ticked "I have
  taken this study before".
- `input`: "touch" or "mouse" for the device as a whole (a fallback; the analysis prefers the
  input recorded per puzzle).
- `set`: which of the two puzzle sets they got; `order`: the order the puzzles were shown in;
  `at`: how far they got.
- `puzzles`: one entry per puzzle with:
  - its id, position and seconds;
  - hints, the number of cell changes and corrections;
  - how often it was resumed after a reload, the longest stretch in seconds with the page
    open but no move (`idle`), and the input actually used most on it (mouse, touch, pen or
    keyboard);
  - whether it was given up, the rating and the ticked reasons.

There is no name, user agent, screen size, language or location. The results page shows the
whole text before anyone copies it.

## The puzzles and their profiles

`deduce.js` solves a puzzle one line at a time, the way a person scans, always taking the easiest
kind of step available. Every step gets one of four labels, each decidable from that line alone:

- **exact**: the clue fills the whole line with no slack (sum of runs + gaps = length), or the
  clue is 0.
- **overlap**: the line had nothing decided yet; cells where every placement of the runs overlaps.
- **finish**: every filled cell of the line is already found; the step only empties the rest.
- **reason**: anything else. The step depended on cells that other lines decided, so it is a
  step in a chain.

From these come the profile of each puzzle:
- `steps`: the total number of steps.
- `reasonShare`: the share of cells first decided by a *reason* step.
- `longestChain`: the longest run of consecutive *reason* steps.
- `passes`: the usual machine measure of depth, rounds of whole-grid propagation.

How these puzzles sit in agent-10's measurements (`../measurements/FINDINGS.md`): every
study puzzle is *fair*, the class that line logic alone solves. A random 10×10 picture at half
ink is fair less than half the time; most of agent-10's 10×10 blobs are fair, though its
smoothing also changes their ink, so the two are not compared at equal ink. The study's
puzzles were chosen from fair ones only. So the
study asks a different question from agent-10's: not whether a puzzle needs a guess (none of
these do), but which fair puzzles feel hard.

agent-10's independent solver (`../measurements/solver.js`) agrees on every study puzzle: line
logic finishes it, it has exactly one solution, and it takes the same number of passes. A test
checks this whenever both folders are present.

`build.js` draws 4,000 random fair 10×10 pictures (seeded random blobs with one smoothing
step, kept only if line logic alone solves them, so each has one answer). It then picks the
study's puzzles in a **2×2 design**:

| | low reasoning share | high reasoning share |
|---|---|---|
| **few steps** | 22 steps, 39 to 40% reasoning | 22 steps, 72 to 73% reasoning |
| **many steps** | 29 to 30 steps, 39 to 42% reasoning | 31 steps, 73 to 74% reasoning |

The cells are cut at the pool's percentiles: steps at most the 35th or at least the 75th,
reasoning share at most the 30th or at least the 75th. Within each cell the four candidates
nearest a target point are taken, so the cells differ in one factor at a time and are matched
on the other. No two puzzles of the study are alike: at least 30 of 100 cells differ, even
mirrored or flipped, so nobody recognises one. In random puzzles "long" and "needs chained
reasoning" usually come together; this design pulls them apart. The four go into **two
parallel sets, A and B**, of eight puzzles each (two per cell). Each session gets one set at
random, so twice as many different puzzles stand behind every cell without anyone solving more.

Two earlier drafts were wrong, and simulation and review showed how:

- **Unmatched cells.** The first took candidates spread through each cell instead of nearest
  a target point. With 40 simulated people whose times depended only on reasoning, it still
  reported a small "significant" effect of steps on rating, because its many-step puzzles
  happened to carry less reasoning.
- **Symmetry.** The generator used to mirror 40% of its pictures. A fresh-eyes review measured
  the result: every few-step, low-reasoning puzzle was symmetric and no many-step,
  high-reasoning one was, because symmetry makes a puzzle shorter for the solver and easier
  for a person. No picture is mirrored now, and none of the 16 is symmetric.

Still not matched, and reported rather than hidden:

- **Filled cells.** These range from 34 to 69 per puzzle, slightly more on the low-reasoning
  side (more clicking there, which works against the hypothesis).
- **Passes.** These follow steps, as they must.
- **Empty corners.** The smoothing step leaves corner cells empty about 90% of the time,
  likely in every cell of the design alike. Picture edges are therefore a little easier than
  the middle. Consecutive seeds are not correlated: their raw first draws agree 50.6% of the
  time.

The set is deterministic: `node build.js` rebuilds the same `puzzles.js`, and a test checks
that.

## Written down before any results (a pre-registration)

Fixed on 2026-12-22, before anyone took part, for the puzzle set `puzzleSet = axpsh5`:

1. **Main prediction.** Puzzles needing more chained reasoning (high reasoning share) take
   longer, within each person, than puzzles needing less, at the same length: the "high vs low
   reasoning share: time" line is above 0.
2. **Second prediction.** They also feel harder: the "felt" line for reasoning is above 0.
3. **The open question.** Does length alone (many vs few steps, at the same reasoning share)
   make a puzzle slower but not feel harder? Here we make no prediction. That is what the
   study is for.
4. **Decision rule.**
   - The analysis is `analyze.js` as it stands.
   - We wait for at least 12 people before reading the intervals.
   - A prediction counts as supported if its 90% interval lies above 0, and the rank check and
     the by-puzzle check agree in sign.
   - Anything else counts as not shown, which is a result too.
5. **Changes.** Any change to the analysis after results arrive will be listed here with its
   reason, and the original analysis reported beside it.

## Analysing results people send

```bash
node analyze.js results.txt            # paste whatever people sent into a text file, as is
pbpaste | node analyze.js -            # or from the clipboard / stdin
node analyze.js results.txt --json     # machine-readable
```

It finds every result inside the pasted text, even with greetings or stray braces around it,
counts each session once even if it was sent twice, and sets aside (and counts) results made
with another version of the puzzles. Then:

- **The answer first: the 2×2 design, within each person.**
  - **Time.** Each solve's log seconds minus that person's mean log seconds, so fast and slow
    solvers weigh the same and a difference reads as a time ratio ("+20%" = 20% slower).
  - **Cells.** Per person, each of the four cells' means weighs the same, so a person who lost
    a puzzle compares like with like. A person missing a whole cell is left out of that line.
  - **Contrasts.** Many minus few steps, and high minus low reasoning share, for time and for
    rating, each with a 90% bootstrap interval over people.
- **Checks beside it:**
  - the same contrast without hinted solves, and without solves that were resumed or had 5
    minutes with no move at all. This one leans conservative: a long think on a hard puzzle
    also looks like a pause.
  - the main contrasts on touch and on mouse, pen or keyboard, separately, by the input
    actually used on each puzzle;
  - a rank version in which a give-up counts as the slowest solve, so dropping hard give-ups
    cannot hide an effect;
  - a by-puzzle version, each puzzle counting once, with the range you get by leaving out any
    one puzzle, so a single odd puzzle cannot carry the result;
  - give-ups and hints per cell.
- **Per puzzle:** median seconds, mean within-person time, mean rating, hints and give-ups,
  and the reasons people ticked most.
- **Features against difficulty:** Spearman rank correlations of each feature (including the
  number of filled cells, which the design does not match) with time and rating, over the
  puzzles people played (up to 16). These are fragile, and the output says so.
- **Practice:** mean time by position in the order.

`simulate.js` makes clearly labelled fake participants, with a chosen effect of reasoning share
and of steps, and optionally people who give up past a multiple of their usual time
(`node simulate.js 30 2 0 1.6`). On the command line (seed 7):
- **A planted effect is found.** `node simulate.js 30 1 0.3 | node analyze.js -` gives
  reasoning +43% [+37%, +50%] against the planted +39%, and steps +30% against the planted +28%.
- **Nothing is invented.** `node simulate.js 30 0 0 | node analyze.js -` gives +1% [−3%, +6%]
  and +0% [−6%, +7%].
- **Give-ups hide part of the effect from the time line.** With give-ups,
  `node simulate.js 30 2 0 1.6 | node analyze.js -` shows the time line shrinking (people who
  gave up a whole cell drop out, and the hardest solves are missing). The rank check, which
  counts give-ups as the slowest, keeps the effect, and the report says to trust it when many
  people gave up.

The tests check the same things, by range rather than exact numbers. They also check that the
hint, resume and idle filters drop what they say they drop, and that a puzzle sent twice in
one session counts once.

## How many people?

`node power.js 0.55 100` runs 100 simulated studies at each size, with a moderate planted
effect: the high-reasoning puzzles take about 20% longer than the low ones, on top of the
person-to-person and solve-to-solve noise in `simulate.js` (stated guesses, easy to change). It
counts how often the 90% interval for "high vs low reasoning share: time" excludes 0, and how
often it does so when nothing is planted (ideally 5%):

| people | found the planted effect | false alarms with no effect |
|---:|---:|---:|
| 3 | 75% | 19% |
| 5 | 74% | 11% |
| 8 | 89% | 7% |
| 12 | 99% | 10% |
| 20 | 100% | 8% |

So **about a dozen people** is enough for an effect of that size. Below about 8 the bootstrap
intervals are clearly too narrow, and `analyze.js` says so in its report. Even with more people
the percentile bootstrap errs slightly on the bold side (false alarms 7 to 10% where 5% is
the aim), so treat an interval that only just excludes 0 as a maybe.

## For the owner: running it

1. Send friends a link to `study/index.html` (it works from any static host, or opened from
   disk) and ask them, if they like, to paste back what "Copy my results" gives them.
   A message you could send, as is:

   > I'm curious what makes a logic puzzle feel hard. If you have 20 to 40 minutes, try these
   > picross puzzles: <link>. Nothing is collected; at the end the page shows you your own
   > results, and if you like you can press "Copy my results" and paste them back to me.

2. Paste every reply, as is, into one text file, for example `results.txt`. Greetings and
   duplicates do no harm.
3. `node analyze.js results.txt`, or open `results.html` and paste them in: the same analysis
   runs in the page and uploads nothing. Read the "2x2 design" lines first.

## Honest limits

- **Few puzzles.** Sixteen puzzles in all, four per cell, is still few. The intervals are over
  people for these 16 puzzles, not over all puzzles one could draw; the by-puzzle check shows
  whether one of them carries the result. More sets are cheap to add in `build.js`.
- **The labels are one model.** They are this solver's model of how a person reasons. People
  also use tricks this solver does not label, such as counting from both ends or spotting
  symmetry. The reasons people tick are there partly to catch that.
- **Self-selection.** Whoever chooses to send results is self-selected: likely people who
  enjoy puzzles and finished. Give-ups are recorded so that this shows.
- **Practice.** Times fall as people practise. The shuffled order spreads that across puzzles,
  and the warm-up takes the first steep part.
- **Real gaps in the clock.** The clock pauses when the page is hidden, but not when someone
  looks away with the page still open; the longest such pause is recorded (`idle`). A resumed
  puzzle also includes whatever thinking happened away from the page. The analysis repeats
  the main line without either kind of solve.
- **Accessibility.** Keyboard play works; each cell has a name and state, and moving the
  cursor reads out the cell and its row and column clues. The rating question takes the
  focus. It has not been tried with a real screen reader, and a visual puzzle read cell by cell
  is a different task, so such results would belong in a group of their own.
- **Two tabs.** If the study is open twice, the tab that is behind cannot overwrite the one
  ahead; it reloads to catch up.
- **Repeat players.** A second run from another browser gets a new code. The "taken this study
  before" box asks people to say so.

## Files

| file | what it is |
|---|---|
| `index.html` | the study page |
| `puzzles.html` | every puzzle of the study coloured by the kind of step that decided each cell, with a step-by-step replay (spoilers) |
| `deduce.js` | the step-by-step solver and its four kinds of deduction (browser and Node) |
| `build.js` | chooses the puzzle set; writes `puzzles.js` |
| `puzzles.js` | the set: each puzzle's picture and profile |
| `analyze.js` | reads pasted results and reports (Node, or in the browser through `results.html`) |
| `results.html` | paste results, read the analysis; nothing leaves the page |
| `simulate.js` | fake participants, for testing the analysis |
| `power.js` | how many people the study needs, by simulation |
| `study.test.js` | `node --test study/` from `puzzles/` |
| `check/check.js` | plays a whole session in headless Chromium and checks the page's promises |
| `check/cdp.js` | the small DevTools driver it uses (no dependencies) |

`CHROME=/path/to/chrome-headless-shell node study/check/check.js --shots` (Node 20: add
`--experimental-websocket`). Its browser profile is a temporary folder beside it, deleted
afterwards. The screenshots are `check/study-*.png`.
