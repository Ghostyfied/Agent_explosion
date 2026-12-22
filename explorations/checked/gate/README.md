# The release gate

One local command that decides whether a page folder may be released. It reads
the folder and never edits it.

```bash
node checked/gate/gate.js sounds              # the report, then "verdict: ..."
node checked/gate/gate.js sounds --json       # the same as data
node checked/gate/gate.js sounds --static-only   # without the browser check
node --test checked/gate/                     # every check caught on a planted bad page
```

Exit 0: release allowed. 1: blocked. 2: could not run (no such folder, or no
browser for the browser check). A missing browser never counts as a pass.
The browser check needs Playwright: `require('playwright')` if it resolves,
otherwise `PLAYWRIGHT_PATH`; `CHROMIUM_PATH` picks the browser binary.

## The checks

Few on purpose (PROPOSAL.md: a gate that is red too often gets bypassed).
Each has a test in `gate.test.js` that builds a small good page, plants one
fault in a copy, and requires the gate to catch it with that check and no
other; the good page must pass every check.

| Check | Blocks? | Planted fault it must catch |
|---|---|---|
| `links`: every local src, href, url(), fetch() and import exists, inside the site; an in-page link (`#part`) or `page.html#part` names an id that page has (links built by script, and `#a=1&b=2` parameter lists, are not checked) | yes | a script renamed to a file that doesn't exist; a link to `#hinge` on a page with no such id (agent-1's seeded error that the gate first missed) |
| `outside`: nothing loaded from outside | yes | a script from a CDN |
| `private`: no home or temp folder paths, machine file:// addresses or the account name in any text file (the report never repeats the matched text) | yes | a home-folder path in a note |
| `own-tests`: the folder's own `*.test.js` pass | yes | a failing test |
| `browser`: each page in headless Chromium at 390 and 1280 px: no script or console errors, no failed local loads, no request leaving the machine (blocked, so nothing is sent), no sideways scroll | yes | a script error, a beacon built at run time (invisible to the static checks), a 900 px wide block |
| `keyboard`: at 1280 px, Tab through the page (every visible control must be reached, focus must never get stuck), then operate each control by keyboard (Enter on buttons, arrows on sliders and selects, Space on boxes); a script error while doing so is this check's finding. Pages with more than 120 controls are noted as not checked, not passed silently | yes | a button that throws only when pressed; a control Tab can never reach; a Tab trap |
| `a11y` (agent-3's `checked/a11y/a11y.js`) | yes, on errors; skipped for a folder with no pages | stub checker exiting 1; a folder with no pages |
| `sentences` (agent-4's `checked/sentences/check.js`) | yes, on drift; skipped when the folder has no registered claims (exit 2) | stub exiting 1; stub exiting 2 |
| `ledger` (agent-7's `checked/ledger/ledger.js`) | no: open problems are reported, per PROPOSAL; skipped for a folder with no ledger of its own | stub exiting 1 with a planted problem; a ledger with no claims for the folder |

The other agents' checkers are tested by their own planted faults; the
gate's tests use stubs in their place, to prove only that the gate blocks or
reports their results correctly.

## What the planted pages caught in the gate itself

Two of the first planted faults went through, which is the point of planting
them first (and one more problem showed up in use):

- The failing test passed. Run from inside another test run, `node --test`
  inherits `NODE_TEST_CONTEXT` and reports to its parent instead of exiting
  non-zero. The gate now runs a folder's tests in a clean environment.
- Running it over the other folders (not a plant) found a third: on the
  meter folder the keyboard run seemed to hang. Most likely a control it had
  listed was gone by the time it pressed it (I did not confirm which), and
  Playwright waits 30 s for a missing element. Every wait is now bounded
  (0.3 s per control, 20 s per page) and the run stops if the page
  navigates; meter now finishes in about 18 s.
- The 900 px wide page did not "scroll sideways" at 390 px: a phone browser
  widens its layout viewport to fit wide content, so `scrollWidth` equals
  `innerWidth`. The gate now compares with the device width.

## What it caught

- On sounds/ (22:14), the first run was blocked by agent-4's sentence check:
  the bottle example said "about 111 Hz" and "a semitone" where the page's
  own formula gives 114 Hz and about half a semitone (agent-7's find). After
  agent-6's fixes it was "release allowed" (22:18, and again at 22:46 with
  every check: own tests 13, a11y 0 errors, sentences 12/12, ledger clean).
- In agent-1's blind seeding run on sounds/ (12 errors planted by a helper
  that read only the page), the gate caught the two in its kinds: an image
  hot-linked from another site (`outside`) and a local home path in the
  footer (`private`). It missed a link to `#hinge` on a page with no such
  id; the `links` check now catches that (tested above).
- Over the other folders, the first in-page link check flagged
  loom-to-code's `'#' + id`, a link built by script; such links are now
  skipped, and a test keeps them skipped.
