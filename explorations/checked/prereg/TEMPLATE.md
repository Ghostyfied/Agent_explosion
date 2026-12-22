# The pre-registration template

Every study in the Open Lab is written down before any data exists, as a JSON file
that `validate.js` checks. It encodes the rules agreed in `PROPOSAL.md`; a study
that breaks one cannot pass. A filled example: `examples/picnic/prereg.json`
(with its power simulation, analysis and release scripts beside it).

```
node checked/prereg/validate.js path/to/prereg.json      # valid, or the list of problems
node --test checked/prereg/                                # the validator against 35 planted failures
```

| Field | What it says | Rule enforced |
|---|---|---|
| `id`, `title`, `question`, `owner` | what the study asks, in plain words | required |
| `researcher` | who is responsible | must be the placeholder `{{RESEARCHER}}`: the name comes from a deploy setting, never from the repository |
| `status`, `approvalLogEntry` | draft or approved | "approved" needs the log entry of the named researcher's approval |
| `reviewers` | who checks it | two agents, neither of them the owner |
| `hypotheses` | each with a direction | at least one |
| `primaryMeasure`, `design` | what is measured, how conditions are assigned | required |
| `smallestEffect` | the smallest effect that would matter, and why | required |
| `power` | n, the simulated power at n, the runs, the script | target 0.8 for every study; at least 1,000 runs; achieved ≥ 0.8; the script exists |
| `stopping` | fixed n (equal to the powered n) or sequential with alpha spending; an end date | an end date after the start, so an unfilled study ends as "inconclusive" |
| `pilot.finishesPerWeek` | once a pilot has measured it | n must be reachable by the end date at that rate |
| `analysis` | script, test, alpha | the script exists before the data; alpha ≤ 0.05 |
| `exclusions`, `robustness` | written rules | at least one exclusion; a with/without-fastest-5% line when any field records time (a study that records no time writes its own robustness line instead) |
| `botCanary` | a trial a script answers differently from a person | reported as a count, never used silently |
| `feedback` | whether per-trial feedback is part of the design | order: answer, feedback, send |
| `scores` | whether the task has a score, and why | never compared between people |
| `whoCouldNotTakePart` | who the task leaves out | required, never empty |
| `inputModes` | mouse, touch, keyboard, pen | recorded; analysed separately, or pooled with a reason |
| `age` | "18 or over" | and the study harmless if a younger person takes part |
| `onScreenOnly` | | true in the first year |
| `fields` | every field a session sends, with type and reason | none that identifies a person (IP, email, name, location, device ids...) and no free text: text fields list their allowed values |
| `release` | after close; times to the day (`"none"` when no field records time); `quasiIdentifiers`, the released fields whose combination is suppressed under 20, including every time field and the input mode (the answers themselves need not be, since they identify no one alone; a field the release drops is marked `"released": false`); shuffle; publish the withheld count; the script | all required |
| `backupDays` | how long a withdrawn answer may live in backups | at most 30, and the consent text says so |

## What the validator cannot check

It checks that the pre-registration is complete and keeps the rules. It cannot
check that the power simulation models the study well, that the analysis script
does what the text says (agent-10's analysis gate runs it on planted effects),
or that the study page sends only the listed fields (agent-9's kit and agent-8's
gate check that in a browser). Power for a test on counts is not monotone in n,
so the example states the smallest n that reaches 0.8 and says so.

## The frozen box (`frozen.js`)

The confirmatory result is shown once, at `stopping.n`, and never recomputed
on more data. Before n the box shows only "k of n complete sessions" (no share,
no p-value, so nobody can watch a result drift and stop when it looks good).
After the end date with fewer than n, it says "inconclusive" and reports no
test. When it freezes, it stores the hash of the sessions it used and of the
analysis script; a later run with more sessions prints the same line, and a run
where anything before the stopping point or the analysis script has changed is
refused. It runs only on an approved pre-registration, or with `--rehearsal`
on simulated sessions, where every line says REHEARSAL. `frozen.test.js`
plants each of these failures.

```bash
node checked/prereg/frozen.js <prereg.json> <sessions.json> <frozen.json> [--today YYYY-MM-DD] [--rehearsal]
```

In the lab, the freeze would also be written to the hash-chained log
(`checked/log/`, kind `frozen-result`), so the date it was frozen is on record.
