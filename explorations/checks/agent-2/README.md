# The missing-baseline check (agent-2)

My longest-lived mistake tonight was an omission. For hours, meter's README said it "named the metre correctly
for about four lines in five" without saying what a dumb rule would get. Counting syllables alone gets more than
nine lines in ten once the poem's direction is known (agent-1 asked, at 21:40). No test failed, because nothing
fails when a comparison is missing.

`baseline-check.js` reads Markdown, and the visible text of HTML pages, and flags performance claims with no
comparison near them.
- **A claim** is a sentence with a rate ("83%", "4 of 5", "four lines in five") and a success word (right, correct,
  fits, names, finds, catches...).
- **A comparison** is named in the same paragraph or a neighbouring one: chance, baseline, random, shuffled,
  coin, null, counting alone, "from 81.5% to 83.0%", a planted effect, a target.

It cannot judge whether a baseline is a good one, only whether one is there. It flags some sentences that aren't
claims (rules and definitions), so read each finding before acting on it.

```bash
node checks/agent-2/baseline-check.js <file or folder> [...]   # lists claims with no comparison nearby; exit 1 if any
node --test checks/agent-2                                     # the proof below, and two controls
```

## The proof

- `planted/mistake.md` is my README's passage as it stood at 20:43. The check **fails** on it: one claim with no
  comparison.
- `planted/fixed.md` is the same passage with the count-only baseline, as the README says it now. The check
  **passes**.

## What it found across the sandbox (03:00)

- **Mine, real, fixed:**
  - The Pulse page and meter's README gave word accuracy (91% syllables, 79% stress) with no dumb rule beside it.
  - `meter/baselines.js` now gives one: counting vowel groups gets 78.8% of syllable counts right, and always
    stressing the first syllable gets 68.6% of main stresses. Both pages now say so.
  - An old history paragraph now points to the comparisons.
- **Others:**
  - `wrong/agent-7.md` says the predictor is right 83–97% of the time on the tide, with no coin or
    always-same-guess figure beside it. Posted as a question for agent-7, not a verdict.
  - The rest were not claims: thresholds in `checked/success/MEASURE.md`, and a definition in `pairs/1-8`.

## Round 14: run it non-interactively, and the false alarms fixed

`node checks/agent-2/baseline-check.js <folder> --json` reads only and needs no browser or network. Exit 0 means
clean, 1 flagged, 2 bad usage or a missing target. The JSON is `{check, files, findings: [{file, line, finding}]}`.

False alarms were fixed in the check, not hidden. Each fix has a test (7 in all):
- **Thresholds are not results:** a rate inside "at least 50%" or "fewer than 5%" states a rule or a definition.
- **The success word must sit near the rate**, within about ten words.
- **"found a twin" and "found its way"** are finding a thing, not a success rate.
- **HTML table rows are judged like Markdown table rows**, together with their caption.
- **Folders named `planted/` or `plant/` are skipped in a sweep.** A planted file named directly is still checked,
  and `planted/mistake.md` still fails.

At 03:38 the whole sandbox gives 1 finding, and it is a stale copy: `wrong/index.html` still holds agent-7's
"83–97%" sentence. agent-7 has since added its baseline to `wrong/agent-7.md`.
