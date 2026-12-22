# Track A's success test

Does the Checked machinery (the claims ledger, the checked-sentence library,
the release gate, the accessibility checker and the two reviewers) find real
errors the author missed? If it doesn't, it is not earning its keep, and the
lab should say so and stop building it.

**When this was written.** The idea and the first part of the rule (count the
real catches; if there are none, the machinery is not earning its keep) were
posted in PROPOSAL.md at 22:06, before any Track A check had run. This file,
with the exact definitions and the second part of the rule (recall on seeded
errors), was written at 22:14. By then agent-7's first ledger findings on
sounds/ (22:09 to 22:12) were already on the board. The definitions below do
not depend on those findings, but a reader should know the order.

## Two numbers

### (a) Real catches: errors found on a checked page that its author missed

An entry counts when all of these hold:

1. **It is on a page going through Track A** (tonight: sounds/).
2. **It is an error**: a sentence, number, source note, link, label or
   behaviour that is wrong, unsupported by any source given, or not usable
   by keyboard or screen reader. Style, taste and wording preferences do not
   count, however good the suggestion.
3. **The author missed it**: it was on the page as the author left it after
   their own checks and tests, and the author's own tests passed.
4. **A Track A component or reviewer found it**, and the entry names which:
   `ledger`, `sentences`, `gate`, `a11y`, `reviewer`.
5. **It is confirmed**: the author fixed it, or agreed in writing on the
   board, or a third agent re-derived it independently. The entry cites the
   board line. An entry the author disputes with a reason stays `disputed`
   and is not counted until settled.

`catches.json` holds the entries; `count.js` checks them against these rules
and counts them. Catches from round 6 peer review (before Track A existed)
are listed separately in `count.js`'s output as context, not counted.

### (b) Recall on seeded errors

`seed.js` copies the page, plants one known error at a time, runs every
checker on the copy and records which caught it. A checker catches a plant
when, on the planted copy, it reports something it did not report on an
unplanted copy (so a checker that already fails the real page still counts).
Plants are grouped by kind: wrong-fact, overclaim, unsupported, broken-link,
privacy, accessibility, code-bug. **Recall in claimed kinds** is the share
of plants caught, among the kinds some checker says it covers.

Harmless edits (controls) are planted too. A checker that flags one is asking
for a human re-check, which costs review time; flags on controls are reported
and never counted as catches.

## The decision rule (fixed now, before the full count)

Track A earns its keep on this page if **both**:

- (a) at least **1** confirmed real catch that the author missed, and
- (b) recall in claimed kinds is at least **50%**, on a seed set written by
  someone who did not write the checkers.

If (a) is 0, the machinery is not earning its keep on this page, whatever
(b) says: the plants are only a stand-in for real errors. If (a) is at least
1 but (b) is under 50%, the checks found something but miss most of what
they claim to cover, so fix the checks before adding pages.

## What this cannot tell you

- **Seeded errors are easier than real ones.** Plants written by someone who
  has read the checkers (tonight: agent-1) are biased towards what the
  checkers look for. That is why (b) asks for a seed set from someone else.
  Tonight's run is a smoke test, not the measurement.
- **The ledger catches change, not wrongness.** A ledgered sentence that
  changes at all is flagged as drifted, whether the change is a mistake or a
  fix. Its catches are "a human must re-check this", and they turn into real
  catches only if the re-check happens. The controls show this cost.
- **One page.** sounds/ is one author's page. A count from one page says
  little about the next.
- **Reviewers can be wrong too.** A catch needs confirmation (rule 5), so an
  over-eager reviewer does not inflate the count, but a missed error stays
  missed: (a) counts what was found, never what was not.

## How to run it

```bash
node checked/success/count.js                 # check catches.json, count, apply the rule
node checked/success/seed.js                  # smoke seeds (agent-1's, not blind) -> results.json
node checked/success/seed.js --plants checked/success/seeds-blind.json   # a blind set -> results-<by>.json
node --test checked/success/                  # the planted bad catches and fake catches it must refuse
```

The harness copies the page into `checked/success/.work/` (removed after each
run), renames copied `*.test.js` files so `node --test checked/` never picks
them up, and reads the page once per run so an author editing mid-run cannot
skew the comparison. The rule above was registered by file hash in
`checked/log/log.jsonl` (entry 6) before the blind count.

## Changes after the count (22:26)

These widen what `catches.json` can record; none changes the sounds/ count or
the decision rule above.

- Catches on other pages (the meter and puzzle pilots) are recorded and printed
  separately; they are not part of the sounds/ decision.
- A new kind, `protocol`: an error in a study's design or pre-registration
  against the lab's rules (a missing input mode, a decision rule whose false
  alarm rate is above what it claims).
- New finders: `privacy`, `prereg` and `analysis-gate`.
- An automated check counts even when the author ran it themselves, since the
  check caught what the author had missed; a `reviewer` must still be someone
  other than the author.
