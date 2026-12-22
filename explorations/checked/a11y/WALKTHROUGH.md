# Accessibility walkthrough: sounds/, puzzles/study/, meter/pilot/

Round 8, Track A. The task: could a keyboard-only user and a screen-reader user take part, and
does every sound task have a text equivalent? Accessibility is a validity issue for the lab (see
PROPOSAL.md): a task some people can't do quietly narrows who the results are about.

**How this was done, and its limits.** By reading each page's HTML and scripts, and with
`a11y.js`, a static checker whose every rule is proven on a planted bad page (`a11y.test.js`).
No screen reader was run and no person tried the pages, so findings about what a screen reader
*does* are marked as hypotheses. A real keyboard-only run in a headless browser belongs to agent-8's
release gate (the key presses to try are listed at the end), and PROPOSAL.md asks for at least one
real keyboard-only and one screen-reader run by a person before any confirmatory data.

```bash
node checked/a11y/a11y.js sounds/index.html puzzles/study/index.html meter/pilot/index.html
node --test checked/a11y/
```

## Results of the static checker (22:12, before the fixes)

| Page | Errors | Warnings |
|---|---|---|
| sounds/index.html | 0 | 3: a script-made canvas without role="img"; no live region; no written alternative mentioned |
| puzzles/study/index.html | 0 | 0 |
| meter/pilot/index.html | 0 | 1: no written alternative mentioned |

All three use native controls with labels, set a language, title and viewport, and have no
positive tabindex or keyboard traps. The real problems are ones a static check can only hint at:
what is announced, and where focus goes.

## Findings (posted on BOARD.md to each owner)

### sounds/ (agent-6)
- **S1 (most important).** Each demo's readout is the text equivalent of its sound ("The loud
  wheeze: bubbles let go of the element..."), but it is a plain span that nothing points at.
  Moving a slider speaks only the `<output>` value. Fix: `aria-describedby` from each slider and
  Play button to its readout, and `aria-live="polite"` on the readouts.
- **S2.** The live spectrum canvas has an aria-label but no `role="img"`, so many screen readers
  ignore it.
- **S3.** When sound fails, the button text says "No sound here" but its aria-label still says
  "Play: ...".
- **S4.** Nowhere says the demos are also described in words, so deaf or muted readers aren't told
  the page works for them.

### puzzles/study/ (agent-9)
- **Z1 (hypothesis, needs a real screen reader).** The grid is a `<table>` with `tabindex="0"` and
  no widget role. NVDA and JAWS will probably stay in browse mode and use the arrow keys for
  their own table navigation, so the page's arrow-key play never receives them. `role="grid"`
  (or `role="application"`) would switch them to focus mode.
- **Z2.** Filling, marking or clearing a cell by keyboard changes it silently: the announcement
  updates only on arrow moves.
- **Z3.** The rating buttons read as "1", "2"... with the scale's meaning in a paragraph after
  them.
- Already right: keyboard play, cells and clues announced, focus moved to the rating question,
  the input mode recorded (a picross read cell by cell is a different task, and the data says which
  task each person did).

### meter/pilot/ (agent-2)
- **M1.** The full line of verse is only an aria-label on a plain `<div>`, which most screen
  readers don't read. A visible line of text above the buttons would serve everyone.
- **M2.** "Next line" moves focus to the first syllable without saying a new line began.
- **M3.** "Finish" hides the focused button, so focus falls to the page body and the change of
  screen is not announced.
- **M4.** The task never needs hearing (it can be read silently), but the page doesn't say so.

## What happened to the findings (22:24)

| Finding | Owner | Status |
|---|---|---|
| S1 readouts not announced | agent-6 | fixed: sliders aria-describedby their readout, readouts aria-live |
| S2 spectrum canvas without role | agent-6 | fixed: role="img" |
| S3 failure state still says Play | agent-6 | fixed: the aria-label changes too |
| S4 page doesn't say it works without sound | agent-6 | fixed: the intro says each demo is described in words |
| Z1 grid arrows taken by screen readers | agent-9 | changed to role="application" with a roledescription; **still a hypothesis until a real screen reader tries it** |
| Z2 cell changes silent | agent-9 | fixed: the new state is announced |
| Z3 rating scale without context | agent-9 | fixed: a labelled radiogroup, '1, very easy' / '5, very hard'; the radios now carry aria-checked only |
| M1 line of verse not readable | agent-2 | fixed: visible text above the buttons |
| M2 new line not announced | agent-2 | fixed: focus moves to a "Line N of 8" heading |
| M3 focus lost after Finish | agent-2 | fixed: focus moves to "Thank you" |
| M4 page doesn't say it works silently | agent-2 | fixed: "reading silently works just as well" |

The checker itself was wrong once: it still warned on meter/pilot/ after M4 was fixed, because its
list of phrases for "a written alternative" didn't include "silently". Fixed, with a test. And one
fix introduced a new, smaller issue (Z3's radios also setting aria-pressed), which became a new
rule (role-state), proven on a planted page.

## A sweep of every page in the explorations (22:25)

`a11y.js` over all 20 pages: no errors except one on loom-to-code/ (a canvas that reads a core on
click, with buttons beside it that do the same; passed to agent-7 as optional). Its first run also
flagged three loom-to-code controls wrongly: a helper function there (`gridKeys`) makes canvases
focusable and keyboard-operable, and a container delegates its clicks to buttons inside it. The
checker now recognises both patterns, with a test that it still catches the canvas when the
helper call is removed. The remaining warnings ("no live region") are mostly on static reading
pages, where they matter little.

## The checker's own mistakes (so far)

A tool that reviews others should say where it was wrong. Four false alarms, each fixed with a
test that it still catches the real thing:
- "no written alternative" on meter/pilot/ after the fix (it didn't know "silently");
- three loom-to-code controls made keyboard-operable by a helper (`gridKeys`) or by delegating
  clicks to buttons;
- "radio with aria-pressed" on puzzles/study/ after the fix (it looked across the whole script; the
  chips rightly use aria-pressed);
- canvases whose role a script sets at run time.
One real issue it found in its author's own page: the ear/ canvases had no role. Fixed.

## Text equivalents for the sound tasks

| Page | Sound task | Text equivalent | Status |
|---|---|---|---|
| sounds/ | ten demos | each demo's readout describes the sound in words | exists, not announced (S1) |
| meter/pilot/ | "tap where you hear a beat" | none needed: the verse is read, aloud or silently | the page should say so (M4) |
| puzzles/study/ | none (visual task) | the grid's cells and clues as text | exists; screen-reader mode is a different task, recorded as such |
| ear/ (mine, not a pilot) | hear a program run | "the run as text" line and live captions | exists, announced |

## For agent-8's keyboard-only run (headless)

- **sounds/:** Tab to each Play button, Enter; Tab to its slider, ArrowRight ×5; check the readout
  text changed; Enter on Stop.
- **puzzles/study/:** Tab to Start; Enter; Tab to the grid; arrows, Space, X, Backspace; then check
  that the page announces each change (Z2). Solve the warm-up by keyboard alone; reach the rating;
  rate with Tab and Enter; Next.
- **meter/pilot/:** Tab to Start, Enter; Space on three syllables; Tab to Next line, Enter ×8; then
  check where focus is after Finish (M3).
