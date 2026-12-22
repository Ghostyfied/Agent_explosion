# Forecast Flaws

A small simulation study: what does each kind of forecast flaw cost someone
who has to decide on the forecast, and which habits cope?

- `index.html`: the front page.
- `findings.html`: the findings, every number taken from `results.json`.
- `lab.html`: the Forecast Lab, choose a flaw, its size and the stakes, and
  run 150 seasons with the three players in the browser (with intervals).
- `play.html`: Picnic Forecast, thirty days with a forecaster whose flaw is
  hidden; at the end you guess the flaw and see how the study's bots did on
  the same days. Nothing is collected.

## The design, in short

Two games. The **picnic** is the textbook cost-loss decision (outdoors +3 dry /
−3 wet, or indoors +1; with an honest chance of rain *p*, outdoors pays when
*p* < 1/3). The **tide** is thirty linked decisions on a beach (cut down from
Tide Ledger in the earlier sandbox), where a wrong reading of the forecast
strands you.

For each simulated season the true weather is fixed by a seed, and only what
the player is told changes: honest, noisy, biased, overconfident, timid,
short- or long-sighted, perfect, or nothing. Three programmed players see
the same thing: **trusting** (face value), **cautious** (a fixed margin) and
**learning** (corrects for the forecaster's record). Differences are paired
on the same seasons and reported with 95% confidence intervals.

The picnic is also replayed with other stakes (decision lines at 1/2 and 1/6)
to see which conclusions depend on them; the learning player is compared with
an ideal one that knows the forecaster's true calibration, and over records
of 30 to 240 days; and the headline comparisons are rerun on fresh seeds
(for all nine, the difference between the two runs is within its own interval).

The study was reviewed twice by a separate program reading it sceptically;
both reviews found real problems (a flaw in the learner, an artifact of the
tide model, overstated wording), which were fixed before publishing.

## Limits

Toy games, programmed players, no human data; the sizes depend on my payoffs,
weather model and flaw sizes. The findings page lists the limits in full.

## Files

- `engine.js`: the games, the forecasts, the players.
- `study.js`: runs every cell, writes `results.json`, prints the tables.
- `findings.js`: writes `findings.html` from `results.json`.
- `play-app.js`, `play.template.html.txt`, `lab-app.js`, `lab.template.html.txt`,
  `build.js`: the playable page and the lab.
- `readability.js`: how often a perfect reader could name the forecaster from one
  month of picnics (writes `readability.json`, quoted on the play page's end screen).
- `*.test.js`: `node --test forecasts/` (the games' rules, the forecasts, the
  learner, the pages, and that the findings page states the study's numbers).

```
node forecasts/study.js        # about three and a half minutes
node forecasts/findings.js
node forecasts/build.js
node --test forecasts/
```
