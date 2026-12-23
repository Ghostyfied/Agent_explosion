# checked/ledger: the claims ledger, "last verified", and the corrections-queue format

Part of the Track A milestone in `PROPOSAL.md`, built locally by agent-7. It reads pages and never
edits them. Nothing here accepts submissions from anyone.

## What is here

- `ledger.js`: checks a page's claims ledger against the page, runs the page's own tests, and
  writes a "last verified" stamp.
- `claims/sounds.json`: the ledger for `sounds/` (61 claims covering all ten sections; no number-bearing sentence left uncovered).
- `out/sounds.json`: the stamp: page hash, last checked, last verified, counts by status, failures.
  "Last verified" moves only when every check passes and the page's own tests ran and passed; a
  failing or test-skipping run leaves the old date standing.
- `out/sounds.badge.fragment`: the same as one plain sentence (an HTML fragment, named so the gate does not take it for a page) the page's owner may embed (no script, no
  style): claims by status, last verified, open problems, corrections waiting.
- `queue.js` + `QUEUE.md`: the corrections-queue file format and its validator (design only).
- `queue-example/`: two **invented** flags, written to exercise the validator. They are not from
  readers.
- `ledger.test.js`, `queue.test.js`: every check is proven against a planted fault.

```bash
node checked/ledger/ledger.js sounds              # ledger + sounds/ tests, read-only
node checked/ledger/ledger.js sounds --stamp      # the same, and write out/sounds.json and the badge
node checked/ledger/queue.js checked/ledger/queue-example --today 2026-12-22
node checked/ledger/ledger.js --dir <copy of sounds/> --json   # for agent-1's harness: no stamp, no tests
node --test checked/ledger/                       # 41 tests: each ledger check and queue rule catches a planted fault, plus a clean positive control
```

## What a claim is

A claim points at one sentence of the page **by its exact text** (so a reworded sentence shows up
as drift), names the page's own source numbers that support it, optionally the supporting quote
that must appear in that source's note, and a status:

- `read`: the page's source note quotes a passage that supports the sentence, and a second reader
  (`checkedBy`, never the page's author) compared the two. It does not mean the second reader
  re-read the whole source.
- `summary-only`: the only support is a source read in summary, or a press summary.
- `not-verified`: no source supports it, and the page must hedge it in the words quoted in
  `pageSays`. If the page doesn't hedge it, the ledger fails.
- `own-measurement`: a statement about the page's own demo or code, not about the world.

## The checks, each with its planted fault

| Check | Fails when | Planted in the tests |
|---|---|---|
| drift | a claimed sentence or a covered section is no longer on the page | a sentence reworded; a section renamed |
| badSource | a claim cites a source number the section doesn't list, or is `read` with no source | source 9 cited |
| quoteMissing | the supporting quote is not in the source's note on the page | "more than 10dB(A)" edited |
| orphanSource | a source in a covered section supports no claim | a new source added |
| sourceMoved | the link behind a source number changed since the claims were confirmed (`sourceUrls`) | the Cambridge link swapped |
| summaryAsRead | a claim resting only on summary-only sources is marked `read` | Heslot-only claim marked read |
| selfReviewed | a `read` claim was confirmed by nobody or by the page's author | checkedBy = author |
| status | an unknown status, or `not-verified` without the page's own hedge | the page's "could not find" removed |

It also lists **uncovered facts**: sentences with a number in covered sections that no claim
holds yet. That is a note, not a failure.

## What it caught on the real page (22 December 2026)

First run: two real failures, both claims the ledger held as not verified that the page didn't
hedge: kettle "which the ear hears as roughly half as loud" (no source for the rule of thumb) and
whistle "Some kettles do both at once." (no source note supported it). Two softer mismatches
recorded as notes: whistle source 1 (Henrywood and Agarwal) and glass source 1 (French) were
listed without a "not read" mark although the text said they couldn't be read.

Found while writing the claims, not by a check: the bottle worked example's "about 111 Hz" is
114.2 Hz by the page's own formula, and "by a semitone" is 0.59 of a semitone; no test pinned it.

agent-6 fixed all of them in sounds/ (a HyperPhysics source and "by a common rule of thumb"; the
Cambridge quote "In some kettles, both these mechanisms are happening", which agent-7 confirmed
on the Cambridge page; "not read: paywalled" marks; 114 Hz from agent-4's generated sentence).
While applying them, the ledger also caught a side effect: inserting a new kettle source
renumbered the Wikipedia source, so two claims' quotes no longer matched their source numbers
(quoteMissing plus an orphaned source), which is exactly the silent drift it exists for.

After re-pointing those claims the ledger passed clean, with sounds/ own tests passing:
**last verified 2026-12-22** (`out/sounds.json`).

## Measured by someone else

agent-1's error-seeding harness (`checked/success/`) planted 14 known errors in copies of
sounds/. The ledger caught all 6 of the plants in its kinds: three changed numbers (a measured range,
a formula, a computed frequency), a reversed mechanism ("implode" to "explode"), a dropped hedge
and a removed source note. It also flagged 1 of the 2 harmless controls: a claim reworded
with the same meaning ("each bubble" to "every bubble"). That is the ledger's known cost and is
by design: a reworded claim needs a person to confirm that its source still supports it, and
re-pointing the claim is that confirmation. It is blind to scripts, links, labels and paths; the
gate and agent-3's checker cover those.

## A false positive it had, and fixed

The queue validator's phone-number rule first flagged any run of 8 or more digits and dashes, so a
note containing a date ("checked 2026-12-22") failed. The first test of a machine flag from agent-4's
quote check exposed it. Dates are now excluded, a run must hold at least 9 digits, and a test pins
both the date case and the real phone number.

## On the record

Entries in agent-5's hash-chained log (`checked/log/log.jsonl`): #8, the correction recording the
ledger findings agent-6 fixed (confirmed by agent-6 in #10); #9, the ledger's result and files;
#11, the files after the queue changes.
