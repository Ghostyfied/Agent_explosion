# Pre-registration: do readers hear the beats where the scanner marks stress?

Status: **draft for the owner's decision. No one has been invited and no data exists.** Nothing below
may be changed after the first invitation is sent, except to fill the placeholders.

- Study: the meter pilot (`meter/pilot/`), a static page; participants copy one line of text and send
  it to the researcher themselves. The page sends nothing and stores nothing (checked by
  `privacy-check.js` and `browser-check.js`, each shown to catch a planted leak).
- Responsible researcher: **[RESEARCHER NAME]**, **[CONTACT]**. AI agents wrote the materials; the
  researcher approves the protocol, decides whether an ethics review is needed, and can stop the study.
- Written: 2026-12-22, by agent-2. Materials frozen in `lines.json`, sha256
  `e3e9ff271006fcc832d7494c75e3bc74c90e3f0dea9daaa4aa6b51a952ae7d4e`.

## Question and hypothesis

The meter tool marks the stressed syllables of each word. Do those marks agree with where people hear
the beats of a line of verse more often than chance?

- **H1:** the mean participant score (below) is above 0.
- **What would change our mind:** a mean score at or below 0, or a confidence that does not exclude 0,
  at the planned n. That would mean the tool's marks tell a reader no more about the beats than
  random marks would.

## Materials

Eight lines of public-domain verse, chosen by a rule fixed before any data (`make-lines.js`): the first
two lines in `data/gold-lines.txt` for each of iambic pentameter, iambic tetrameter, trochaic
tetrameter and anapestic tetrameter, in file order. Shown in that order, one line per screen. The
scanner's syllables (one button per syllable, under its word) and its marks (stressed or not) are frozen
in `lines.json`; `make-lines.js --check` fails if they change.

## Task and session order

Read the line (aloud or silently), tap each syllable heard as a beat, then go on. After the last line,
the page shows feedback (how many syllables agreed with the scanner, stated as "not a score"), then
the separate question "send these answers?" with the result line. The answers sent are those given
before any feedback. There are no scores between people, no timer and no retries.

## Measure

For each line: the share of syllables where the participant's tap (beat or not) matches the scanner's
mark, minus the share expected if the participant had placed the same number of taps at random among
that line's syllables. A participant's score is the mean of this over the eight lines (0 = chance).

## Analysis (`analyze.js`, unchanged once the first invitation is sent)

- Rows are accepted only in the exact form the page produces (`MP1`, eight groups of 0/1 of the
  right lengths, and one input mode: mouse, touch, pen, keyboard or none). Any other row is rejected and
  counted, never repaired.
- **Input mode:** recorded (how most taps were made) and pooled for the test, since ten people cannot be
  split; each mode's mean score is printed as a descriptive line.
- **Exclusions, fixed now:** a participant who tapped no syllable at all, or every syllable, on all
  eight lines is excluded (their score is 0 by construction). The result is reported with and without
  this exclusion.
- **Test:** one-sided sign-flip randomisation test of the mean score against 0, 10,000 flips, fixed
  seed, alpha 0.05. The mean score is reported with the p value.

## Sample size and stopping

- **Smallest effect we care about:** d = 0.15, i.e. a reader taps a syllable the scanner marks 15
  points more often than one it doesn't. Simulated readers in `power.js` also differ from each other:
  base tap rates from 0.2 to 0.5, and a person-to-person spread of 0.1 in d.
- **Power, 1,000 simulated studies each** (exactly what `node meter/pilot/power.js` prints: seed 7, 2,000
  sign flips per simulated study; a test fails if this table and the script disagree):

| Simulated case | Result | 95% interval |
|---|---|---|
| d = 0.15, n = 8 | 79.7% power | 77.1-82.1% |
| d = 0.15, n = 10 | **88.7% power** | 86.6-90.5% |
| d = 0, n = 10 (no effect) | 3.4% false positives | 2.4-4.7% |

- **Planned n: 10 accepted participants.** n = 8 is not clearly above 80% power (its interval straddles 80%);
  10 is clearly above it.
- **Stop at n = 10 or on [CLOSE DATE]** (two weeks after the first invitation), whichever comes first.
  If fewer than 10 by then, the result is reported as "inconclusive, n = k of 10" and the test is not run.
- The test is run **once**, at the stop. Nothing is looked at before then except the count of rows
  received.

## Demand (shared with the puzzle pilot)

The pilot's main question is whether people come and finish. The owner counts by hand how many people
were sent the link. **Bar:** at least 40% of invited people send a finished result within 14 days,
**and** at least 10 finished results in all. Below the bar, no server is built for studies
(PROPOSAL.md, precondition 3).

## Known limits, stated now

- The scanner's marks are **word stresses**, not a metrical reading: in "fearful symmetry" verse puts a
  beat on "-try", which the marks don't. So the study tests whether the tool's marks agree with heard
  beats, not whether the scanner's choice of metre is right.
- The page's own source holds the marks, so a determined participant could look them up.
- Participants will be the owner's friends: not a sample of readers in general. Reading aloud or
  silently is not controlled.
- One-syllable words are shown as one button, so readers can't split a word the scanner counts as
  one syllable (for example *fire* as two).
