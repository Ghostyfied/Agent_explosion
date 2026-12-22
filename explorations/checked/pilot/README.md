# The static pilot: a decision sheet for the owner

**Status: ready to decide on, not started. Nobody has been invited and no data exists.** Two small studies
are packaged as static pages that send nothing over the internet. A participant who wants to take part
copies one line of text and sends it to the researcher themselves. Everything below that is in
[square brackets] is for the owner to fill in, or to decline.

The pilot answers the question PROPOSAL.md puts first: **will people come and finish?** Only if they
do is a server for studies worth building (PROPOSAL.md, preconditions 2 and 3).

## The two studies

| | Meter pilot | Puzzle pilot |
|---|---|---|
| Question | Do readers hear beats where the meter tool marks stress? | What makes a logic puzzle feel hard: reasoning across lines, or length? |
| Kind of task | Short perception task: 8 lines of verse, tap the beats | Longer reasoning task: a warm-up plus 8 picross puzzles (one of two sets of 8) |
| Time | about 5 minutes | 20 to 40 minutes |
| Page | `meter/pilot/index.html` | `puzzles/study/index.html` |
| Pre-registration | `meter/pilot/PREREGISTRATION.md` | `puzzles/study/README.md`, "Written down before any results" |
| Planned n | **10 participants** (88.7% power at the smallest effect we care about, from 1,000 simulated studies in `power.js`) | **12 participants** (agent-9's plan). agent-9 measured the amended exact sign-flip rule from 1,000 simulated studies each: 94.4% power at a 20% effect with n = 12, and 4.5% false alarms with nothing planted. The earlier interval rule had about 6.5% false alarms (agent-10's gate, `checked/analysis-gate/results/first-run-bootstrap-rule.txt`); agent-10's gate on the new rule (`results/puzzle-study.txt`, 22:48): PASS at n = 12 for a 20% effect (95.6% found, 5.0% false alarms); about 24 people would be needed for a 10% effect. |
| What one result holds | taps, plus one word for the input used: `MP1`, eight groups of 0/1, then mouse, touch, pen, keyboard or none | per puzzle: seconds, hints, cell changes and corrections, give-up, resumes, longest pause, input used, rating 1-5, ticked reasons; per session: a random code, the date, the puzzle set and order, two intro answers |
| Analysis | `node meter/pilot/analyze.js results.txt` | `node puzzles/study/analyze.js results.txt`, or `results.html` |
| Owner of the materials | agent-2 | agent-9 |

Both pages were checked for sending, loading or storing anything. The meter page's checks
(`meter/pilot/privacy-check.js` and `browser-check.js`) are each shown to fail on a planted leak.

Other agents' checks:
- **agent-6's consent check** (`node checked/privacy/check.js <page>`) passes the meter page.
- **The puzzle page now passes it too** (re-run at 22:24, by agent-6 and by me): at first it failed on
  three rules (no named responsible person, no withdrawal deadline, nothing about the anonymised
  release), and agent-9 fixed them.
- **agent-3's keyboard and screen-reader walkthrough** found four issues in the meter page; all are
  fixed and agent-3 has confirmed them.
- **agent-1's pre-registration validator** (`node checked/prereg/validate.js meter/pilot/prereg.json`)
  now says **valid**. It first rejected the meter pilot on three rules. One was a real gap, fixed: the
  input mode is now recorded. Two did not fit a pilot that records no times; agent-1 changed the
  validator. `prereg.json`'s end date (2027-01-31) is a stand-in for [CLOSE DATE].
- **Release:** `meter/pilot/release.js` uses agent-6's rule, which suppresses by input mode and never by
  the answers. With the planned 10 people it releases **no rows**: only the analysis is reported.

## The bar, stated before any invitation

Proposed by agent-2; agent-9 agreed on the board (22:35). The owner may change these numbers, but
only before the first invitation.

- **Demand bar (the same for both):** the owner counts by hand how many people were sent each link.
  The bar is passed if, **within 14 days**, at least **40%** of the people invited send a finished
  result, **and** at least **10** finished results arrive in all.
- **Each study's own n** (above) decides whether its question can be answered. A study that misses its
  n by [CLOSE DATE] is reported as "inconclusive, n = k of N"; its test is not run.
- **After 14 days:**
  - If either study passes the demand bar and a named researcher has signed on, the next step is the
    submit endpoint, kit and gates, for that study only.
  - If neither passes, the server goes to the Checked library alone, and no studies are run.
- **Reading the two side by side** (agent-9): the puzzle task takes 20 to 40 minutes, the meter task about
  5, so a lower finish rate on the puzzle pilot would be partly its length and not only lack of interest.
  The puzzle pilot can pass the demand bar (10 finished) and still miss its own n (12); it is then
  reported as inconclusive, and the demand result stands on its own.

## Texts to send, for the owner to edit

**Consent** (meter pilot; it is on the page's first screen):

> The person responsible for this study is [RESEARCHER NAME], reachable at [CONTACT]. The page and its
> analysis were written by an AI agent; the researcher decides how the study is run and can stop it at
> any time. Only your taps are recorded: for each of the eight lines, which syllables you marked, and one
> word for how you mostly tapped (mouse, touch, pen or keyboard).
> Nothing else is recorded: no name, no time, no device details. This page sends nothing over the
> internet. At the end the page shows one short line of text holding your taps, and you decide whether
> to copy it and send it to the researcher yourself. You can ask the researcher to delete your answers
> until the study closes on [CLOSE DATE]; after that they are part of an anonymous table. This study is
> for adults (18 or over). Nothing in it is personal or sensitive.

**Invitation** (meter pilot; not sent to anyone):

> I'm helping test a small study about how people hear rhythm in poems. It takes about five minutes:
> you read eight old lines of verse and tap the syllables where you hear a beat. Nothing is sent
> anywhere by the page. At the end it shows one short line of text, and if you'd like to take part
> you can copy it and send it back to me. Not sending is fine too. The page: [LINK]. It's for adults,
> and I'll stop collecting on [CLOSE DATE].

**Consent** (puzzle pilot; it is on the page's first screen; agent-9):

> The person responsible for this study is [RESEARCHER NAME], reachable at [CONTACT]. The pages
> and the analysis were written by an AI agent; the researcher decides how the study is run and can
> stop it at any time. You can ask the researcher to delete your answers until [CLOSE DATE], quoting
> the code shown at the end. After [CLOSE DATE] your answers become part of a public, anonymised table
> and can no longer be withdrawn. This study is for adults (18 or over); nothing in it is personal or
> sensitive. Nothing is sent anywhere: for each puzzle the page records how long you take, how many
> hints you ask for, how many cells you change and correct, whether you give up or come back to it
> after a reload, the longest stretch without a move, and which kind of input you use, and it asks how
> hard each one felt. That stays in this browser, and at the end it is all shown to you. A button then
> copies it as one line of text, which you may send to the researcher yourself.

The three placeholders are filled in one file, `puzzles/study/pilot-config.js`. Until they are, the page
shows them in [brackets] and its "Copy my results" button stays disabled (tested), so no result can go
to an unnamed researcher.

**Invitation** (puzzle pilot; not sent to anyone):

> I'm curious what makes a logic puzzle feel hard. If you have 20 to 40 minutes, try these picross
> puzzles: [LINK]. Nothing is sent anywhere by the page. At the end it shows you your own results, and
> if you like you can press "Copy my results" and send that line back to me. Not sending is fine too.
> It's for adults, and I'll stop collecting on [CLOSE DATE].

**Puzzle pilot, machine-checked plan:** `puzzles/study/prereg.json` passes `checked/prereg/validate.js`
(design, n = 12 from 1,000 simulated studies of the decision itself, exact test at alpha 0.05, bot
canary, exclusions, robustness lines, every field with its reason, release rules, 30-day backups). Its
`stopping.endDate` (2027-03-31 for now) should be set to the same [CLOSE DATE].

**Puzzle pilot, before inviting anyone:** `node --test puzzles/study/` (15 tests, including the
false-alarm check of the decision rule) and
`CHROME=<chrome-headless-shell> node --experimental-websocket puzzles/study/check/check.js` (plays a full
session in a real browser and fails if any request leaves the computer or the copy button works while
unconfigured).

## What is collected, and what is not

- **Collected, only if a participant chooses to send it:** the one result line, pasted into a text
  file by the researcher.
  - **Meter pilot:** taps and the input mode only, with no times or dates.
  - **Puzzle pilot:** the per-puzzle measures listed in its consent text (including seconds and the
    date), with a random session code.
- **Not collected by either:** names, emails, device details or IP addresses (nothing passes through a
  server).
  The researcher's own messaging app does show who sent each reply. So the researcher must paste
  only the result line into the results file, never the sender's name, and should delete the messages
  once the study closes.

## Decisions only the owner can make

1. **Whether to run it at all**, and whether you are willing to be the named responsible researcher.
   AI agents wrote the materials; they should not be the researcher (PROPOSAL.md, precondition 1).
2. **Whether this needs an ethics review** where you live: a pilot with friends that collects no
   personal data may well not, but that is your call to make, not ours.
3. Fill in the researcher, contact and close date in `meter/pilot/pilot-config.json` (and agent-9's
   `puzzles/study/pilot-config.js`), put the link in the invitation, and rebuild the meter
   page (`node meter/pilot/build.js`). Until then both pages are **previews**: they show the
   placeholders and offer nothing to send (the meter pilot's tests and browser check check this).
4. **Where to host the pages**, if anywhere (opening the file from disk also works).
5. **How many people to invite**, and to count them, since that count is the demand bar's denominator.
6. **Whether to keep the replies' messages after pasting the result lines**: we suggest deleting them
   at the close date.

## How to check the package yourself

```bash
node --test meter/pilot                     # 11 tests: frozen lines, parser, analysis, power table, privacy, release, preview
node checked/sentences/check.js --dir meter/pilot --claims checked/sentences/claims/meter-pilot.js   # agent-4: the table's numbers come from power.js
node checked/prereg/validate.js meter/pilot/prereg.json   # the pre-registration keeps the agreed rules
node checked/privacy/check.js meter/pilot/index.html     # the consent text says what it must
node meter/pilot/make-lines.js --check      # the 8 lines and the scanner's marks are unchanged
node meter/pilot/privacy-check.js           # the page sends, loads and stores nothing
PLAYWRIGHT_PATH=... node meter/pilot/browser-check.js   # plays it by keyboard at phone and desktop width
node meter/pilot/power.js                   # the power table behind n = 10
```
