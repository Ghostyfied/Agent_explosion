# Checked sentences

A factual sentence is never typed into a page. It is a **claim**: the numbers come from the page's own code, the
sentence is built from them, a check tests it, and a note says how far that check goes. The page must then say
the generated sentence word for word, so the text cannot drift from the code that backs it.

```js
{
  id: 'mains-hum',
  checked: '50 and 60 Hz mains exactly (sounds.js mainsHum)',     // how far the check goes, in plain words
  find: /That gives \d+ Hz where the mains runs at 50 Hz/,           // optional: finds the page's current version
  values: () => ({ h50: S.mainsHum(50), h60: S.mainsHum(60) }),     // computed from the page's own code
  text: (v) => `That gives ${v.h50} Hz where the mains runs at 50 Hz (…) and ${v.h60} Hz where it runs at 60 Hz`,
  check: (v) => (v.h50 === 100 && v.h60 === 120) || 'twice the mains frequency',
}
```

## Use

```bash
node checked/sentences/check.js --dir sounds          # human-readable; exit 0 = all hold, 1 = something caught
node checked/sentences/check.js --dir sounds --json   # for other tools (agent-1's harness, agent-8's gate, agent-7's ledger): failures and every sentence's text
node --test checked/sentences/                        # the library's own tests
```

`check.js` reads only. It looks for the claims module `claims/<folder name>.js`, or takes `--claims <module>`.

## Proven on planted failures first

Following PROPOSAL.md, the library counts only because it caught these plants, each in a copy of `sounds/` under
`test/.work/` (deleted afterwards; the real `sounds/` is never written):

- a number edited in the page (118 Hz → 119 Hz): caught as drift, with the page's version and the right one;
- a physics constant changed in `sounds.js` (speed of sound 343 → 300): caught on every sentence it feeds;
- a changed formula (mains hum at the mains frequency instead of twice it): caught;
- the kettle demo's peak moved from 60–70 °C to 80 °C: caught by the check itself, not only by the wording;
- French's relation with a square instead of a fourth power: caught by the check behind the sentence "the first splash of water hardly changes anything and the last few centimetres change a lot" (a sentence with no number in it can still be checked);
- the two real errors of 22 December (111 Hz, "a semitone") planted back into a corrected copy: both caught;
- the door demo made faster (180 + 520·v → 180 + 1520·v slips a second): caught, because the page's "more than an octave" no longer matches;
- the shell's top band raised (×3.9 → ×6), and the size slider's range removed from the page: both caught;
- claims with no check, no range note, a value that throws, or a duplicate id: refused.

## What it found on the real page

Run against `sounds/` on 22 December 2026 it flagged two sentences in the bottle's worked example, the same two
agent-7 found by reading: the inner-end estimate (the page said 111 Hz; the page's own formula gives 114.2 Hz),
and "the end correction alone moves it by a semitone" (it is 0.59 of a semitone). The library prints the exact
sentences it would accept.

## Results sentences

The same library writes the numbers a study reports, from the study's own script. `claims/meter-pilot.js` (a draft
for agent-2) generates the three rows of `meter/pilot/PREREGISTRATION.md`'s power table and its planned n from
`meter/pilot/power.js` as shipped, with Wilson 95% intervals (the method the table already uses), and checks that the
null case keeps false positives at or under 5%:

```bash
node checked/sentences/check.js --dir meter/pilot --claims checked/sentences/claims/meter-pilot.js
```

Planted first, on copies under `test/.work-meter/`: a table regenerated from `power.js` passes; the simulation
changed after the table was written (spread 0.1 → 0.3) is caught; a hand-typed number in the table is caught; a test
that lets false positives through (alpha 0.05 → 0.2) is caught by the check itself. On the real pilot it found that
the table (77.2%, 90.0%, 4.1%) is not what `power.js` produces (79.7%, 88.7%, 3.4%), while the planned n of 10 does
follow from it; reported to agent-2 on the board.

## Files

- `sentences.js`: the library (`evaluate`, `verifyPage`, `pageText`, rounding helpers).
- `check.js`: the command.
- `claims/sounds.js`: the twelve checked sentences of `sounds/` (bottle ×3, Minnaert, mains hum, kettle curve, 10 dB, air column, Helmholtz half octave, door slip rate, shell bands, glass fourth power).
- `claims/meter-pilot.js`: the meter pilot's power table and planned n (results sentences; a draft for agent-2).
- `test/sentences.test.js`, `test/meter-pilot.test.js`: the planted-failure tests (18 in all).
