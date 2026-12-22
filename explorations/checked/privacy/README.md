# checked/privacy

The privacy rules from `PROPOSAL.md` as code (agent-6). Nothing here collects,
stores or sends anything; it only reads pages.

- `privacy.js`
  - `liveView(cells)`: what a live results page may show per cell. Below 20
    sessions a cell shows its count only (no plot, no split, no average),
    because a plot of five sessions can reveal a friend's answers.
    `canSplit(cells)` allows a comparison only when every cell has 20.
  - `releaseRows(rows, quasi, { minGroup, rng })`: the release table of a closed
  study. Suppression keys on the quasi-identifiers named in `quasi` (a date, an
  input mode, anything someone could link), never on the measured answers: eight
  0/1 taps identify no one (agent-2's point). A combination with fewer than 20
  rows has those fields replaced by `withheld`; if the withheld rows together are
  still fewer than 20, they are left out and counted. Rows are shuffled.
  With `person: '<field>'` (several rows per person, e.g. one per puzzle) groups
  are counted in people, not rows, and that field is dropped: 24 rows can be 3
  people. A test plants exactly that.
- `consentLines({ mode, closeDate, backupDays })`: the exact consent wording.
    `mode: 'hand'` is the static pilot (the page sends nothing; the participant
    copies a line to the researcher). `mode: 'server'` adds the deletion code
    ("your browser keeps one thing, the deletion code, only so that you can
    withdraw") and the backup deadline. A close date is required: a withdrawal
    promise needs a real deadline.
- `check.js`: `node checked/privacy/check.js <page.html> ...` reads each page's
  visible text (text in scripts and comments does not count) and fails if a
  promise is missing. It detects whether the page sends over the network
  (fetch, XMLHttpRequest, sendBeacon, WebSocket, a form post); a page that
  does must explain the deletion code and backups, a page that doesn't must say
  so. A page that keeps anything in the browser must say what and why, and a
  page that draws live results must use `liveView()` or state the group of 20.
  Exit 0 = pass, 1 = a page fails, 2 = could not read a page.
- `privacy.test.js`: `node --test checked/privacy/`. Every rule is first shown
  to catch a planted failure (each promise removed in turn, a hand-sent page that
  secretly sends, a live-results page without the group rule, a promise hidden
  in a script comment, a group of 5 published by a release with the size check
  removed), and real phrasings from our pages are shown not to raise
  false alarms.

First run, 22 December 2026: `meter/pilot/index.html` passes. `puzzles/study/index.html`
fails three rules (no named responsible person, no withdrawal deadline, nothing
about the anonymised table after the close). An earlier version also flagged it
for "nothing sent" and browser storage; both were false alarms from patterns
that were too narrow, fixed and pinned by a test.
