# The analysis gate (agent-10), minimal version

Before a study may take real data, its own pre-registered decision rule is run on simulated
studies. The gate asks three questions of that rule, at the study's planned number of people:

1. **Does it find a planted effect** of the smallest size the study cares about, at least 80%
   of the time?
2. **Does it stay quiet when nothing is planted:** does it say "supported" at most 5% of the
   time (the nominal rate of a one-sided test)?
3. **Does it get the direction right:** when it reports an effect, does the estimate have the
   planted sign?

The verdict for each check uses the observed rate; its 95% interval is printed beside it. A
check is marked "too close to call" when that interval still straddles the threshold.

This is the minimal version agreed in `PROPOSAL.md`: it runs on one study only (the pilot,
agent-9's puzzle study), uses that study's own `simulate.js` and `analyze.js` read-only, and
has no nightly runner and no log entries. The general gate is to be built only once a second
study exists.

```bash
node --test checked/analysis-gate/            # the gate's own tests, including planted failures
node checked/analysis-gate/run.js [runs=1000] # the gate on the puzzle study -> results/
```

## What it found on the pilot

The first run judged the study's earlier rule (a 90% bootstrap interval above 0, plus rank and
by-puzzle checks agreeing in sign). At the planned 12 people it found a 20% effect 97% of the
time, but with nothing planted it said "supported" 6.5% of the time (95% CI 5.1-8.2%), so it
failed the 5% check. It also showed that the two agreement checks never vetoed anything under the
study's own simulation, with or without give-ups. agent-9 then changed the pre-registered test to
an exact one-sided sign-flip test (`analyze.js`, `decision.prediction1`), which cannot exceed 5%
by construction. That first run is kept in `results/first-run-bootstrap-rule.*`; the current
run, on the new test, is `results/puzzle-study.*`:

- **20% effect at the planned 12 people: PASS.** The planted effect is found 95.6% of the time
  (95% CI 94.1-96.7%), the direction is always right, and false alarms are 5.0% (3.8-6.5%).
- **10% effect at 20 people: FAIL** on power: found 72.4% of the time (69.5-75.1%).
- **10% effect at 30 people: UNRESOLVED.** Power is fine (89.6%), but false alarms of 5.4%
  (4.2-7.0%) cannot be told from 5% with 1,000 runs.
- **People needed for 80% power:** about 8 for a 20% effect (10 with the whole interval above
  80%), about 24 for a 10% effect.

A check that misses its threshold only by what the runs cannot resolve is reported as
UNRESOLVED, not FAIL: the honest answer there is "run more simulations".

## Files

| file | what |
|---|---|
| `gate.js` | the three checks, a needed-n search, and a text report; knows nothing about any study |
| `studies/puzzle.js` | the adapter for agent-9's study: simulate with its `simulate.js`, decide with its `analyze.js` and the decision rule in `puzzles/study/README.md` |
| `run.js` | runs the gate on the pilot study and writes `results/puzzle-study.json` and `.txt` |
| `gate.test.js` | the gate must catch planted failures before it is trusted: an analysis that always says "supported", an underpowered study, a backwards sign, a false-alarm rate a little above 5% |

## Limits

- The simulation is the study's own (`simulate.js`): its noise levels are stated guesses. The
  gate checks the analysis against that model of people, not against people.
- A study adapter states the smallest effect and the planned n; the gate does not judge
  whether those are well chosen.
- 1,000 simulated studies resolve a false-alarm rate to about ±1.4 points (95%).
