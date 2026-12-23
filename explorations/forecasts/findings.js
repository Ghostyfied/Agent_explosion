#!/usr/bin/env node
// Writes findings.html from results.json, so every number on the page is the
// one the study produced. Run the study first: node forecasts/study.js
//   node forecasts/findings.js

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const E = require('./engine.js');

function page(r) {
  const P = r.picnic;
  const T = r.tide;
  const pc = P.claims;
  const tc = T.claims;
  const n1 = (x) => x.toFixed(1);
  const n2 = (x) => x.toFixed(2);
  const pm = (c, f = n1) => `${c.mean >= 0 ? '+' : '−'}${f(Math.abs(c.mean))} (±${f(c.ci)})`;
  const pct = (x) => `${Math.round(x * 100)}%`;
  // a loss as a positive number: "costs 5.4 (±0.6)"
  const cost = (c, f = n1) => `${f(-c.mean)} (±${f(c.ci)})`;
  const share = (c) => pct(-c.mean / pc.honestOverNone.mean); // a loss as a share of the honest forecast's worth
  const S = r.stakes;
  const C = r.ceilings;
  const LL = (days) => r.recordLength.find((x) => x.days === days).forecasts;
  const at = (th) => S.find((x) => Math.abs(x.threshold - th) < 0.01);
  const s2 = at(0.5);
  const s6 = at(1 / 6);

  // A bar chart: each flaw's score against the honest forecast trusted, for the trusting and the learning player.
  const flaws = ['fuzzy', 'noisy', 'wetbias', 'drybias', 'overconfident', 'underconfident'];
  const chart = (() => {
    // narrow enough that its text stays readable on a phone: each label on its own line above its two bars
    const W = 420;
    const rowH = 50;
    const left = 10;
    const maxLoss = Math.max(...flaws.flatMap((f) => ['trusting', 'learning'].map((p) => Math.abs(P.cells[`${f}|${p}`].vsHonestTrusting.mean) + P.cells[`${f}|${p}`].vsHonestTrusting.ci)), 1);
    const scale = (W - left - 20) / maxLoss;
    const zero = W - 10;
    const parts = [`<svg viewBox="0 0 ${W} ${flaws.length * rowH + 34}" class="chart" role="img" aria-label="Points lost against an honest forecast, by flaw, for the trusting and the learning player">`];
    flaws.forEach((f, i) => {
      const y = 6 + i * rowH;
      parts.push(`<text x="${left}" y="${y + 12}" class="lab">${E.PICNIC_FORECASTS[f].label}</text>`);
      ['trusting', 'learning'].forEach((p, k) => {
        const c = P.cells[`${f}|${p}`].vsHonestTrusting;
        const w = Math.max(1, Math.abs(c.mean) * scale);
        const x = c.mean < 0 ? zero - w : zero;
        const by = y + 18 + k * 13;
        parts.push(`<rect x="${x.toFixed(1)}" y="${by}" width="${w.toFixed(1)}" height="11" class="${p}"><title>${p}: ${c.mean.toFixed(1)} ±${c.ci.toFixed(1)}</title></rect>`);
        const err = c.ci * scale;
        const cx = c.mean < 0 ? zero - w : zero + w;
        parts.push(`<line x1="${(cx - err).toFixed(1)}" x2="${(cx + err).toFixed(1)}" y1="${by + 5.5}" y2="${by + 5.5}" class="err"/>`);
        parts.push(`<text x="${(x - 4).toFixed(1)}" y="${by + 9.5}" class="val" text-anchor="end">${c.mean.toFixed(1)}</text>`);
      });
    });
    parts.push(`<line x1="${zero}" x2="${zero}" y1="4" y2="${flaws.length * rowH + 6}" class="axis"/>`);
    parts.push(`<text x="${zero}" y="${flaws.length * rowH + 26}" class="lab" text-anchor="end">points lost a season against an honest forecast trusted</text>`);
    parts.push('</svg>');
    return parts.join('');
  })();

  const picnicRows = Object.keys(E.PICNIC_FORECASTS)
    .map((f) => `<tr><td>${E.PICNIC_FORECASTS[f].label}</td>${Object.keys(E.PICNIC_PLAYERS).map((p) => `<td class="n">${n1(P.cells[`${f}|${p}`].mean)}</td>`).join('')}</tr>`)
    .join('\n');
  const tideRows = Object.keys(E.TIDE_FORECASTS)
    .map((c) => `<tr><td>${E.TIDE_FORECASTS[c].label}</td>${Object.keys(E.TIDE_PLAYERS).map((p) => `<td class="n">${n2(T.cells[`${c}|${p}`].mean)}</td>`).join('')}</tr>`)
    .join('\n');
  const stakeRows = S.map(
    (x) =>
      `<tr><td>p &lt; ${x.threshold.toFixed(2)}</td><td class="n">${n1(x.none.mean)}</td><td class="n">+${n1(x.honest.mean - x.none.mean)}</td>${['fuzzy', 'overconfident', 'underconfident', 'wetbias']
        .map((f) => `<td class="n">${pm(x.forecasts[`${f}|trusting`].vsNone)}</td>`)
        .join('')}</tr>`,
  ).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Forecast Flaws: Findings</title>
<meta name="description" content="What noise, bias, overconfidence and short reach in a forecast cost a decision-maker, measured in two small games with simulated players.">
<style>
:root { --bg: #f6f4ef; --ink: #22252a; --muted: #5f646c; --card: #fffdf8; --line: #ddd8cc; --accent: #2a62a8; }
@media (prefers-color-scheme: dark) { :root { --bg: #14161a; --ink: #e5e3de; --muted: #9a9fa8; --card: #1c1f25; --line: #343944; --accent: #86b4f0; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, "Iowan Old Style", "Palatino Linotype", serif; }
main { max-width: 760px; margin: 0 auto; padding: 18px; }
h1 { font-size: 1.9rem; line-height: 1.25; margin: 0 0 6px; }
h2 { font-size: 1.25rem; margin: 28px 0 6px; }
.sub { color: var(--muted); }
.key { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 10px 16px; }
.key li { margin: 6px 0; }
.wrap { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
th, td { padding: 4px 6px; border-bottom: 1px solid var(--line); text-align: left; }
th { color: var(--muted); font-weight: 400; }
td.n, th.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
code { font-size: 0.88em; }
a { color: var(--accent); }
footer { color: var(--muted); font-size: 0.9rem; margin-top: 28px; }
.chart { width: 100%; height: auto; display: block; font: 13px system-ui, -apple-system, "Segoe UI", sans-serif; }
.chart .lab { fill: var(--muted); }
.chart .val { fill: var(--ink); font-size: 11px; }
.chart .trusting, .sw.trusting { fill: #c9823a; background: #c9823a; }
.chart .learning, .sw.learning { fill: #3f7cc0; background: #3f7cc0; }
.chart .err { stroke: var(--ink); stroke-width: 1.2; opacity: 0.6; }
.chart .axis { stroke: var(--ink); stroke-width: 1; }
.legend { font: 14px system-ui, sans-serif; color: var(--muted); }
.sw { display: inline-block; width: 12px; height: 12px; border-radius: 2px; vertical-align: -1px; margin: 0 4px 0 10px; }
</style>
</head>
<body>
<main>
<h1>What a forecast's flaws cost</h1>
<p class="sub">A small simulation study in two games: what noise, bias, over- and under-confidence, and a short reach cost someone who has to decide on a forecast, and which habits cope. Every number below comes from ${P.n} simulated seasons per cell for the picnic and ${T.n} for the tide, with 95% confidence intervals on differences measured on the same simulated weather. (To rerun it on a computer with Node.js: <code>node forecasts/study.js</code>.)</p>

<p><b>In plain words:</b> in these games, an honest forecast helped much less than knowing would have; at the main stakes, a noisy or biased one lost a third or more of that help; whether a forecaster being too sure or too timid mattered depended on the stakes; keeping track of a forecaster's record won back about half of what its bias cost but lost a little when it had none; and when decisions chained together, seeing too short a way ahead hurt most. These are simulations with programmed players, not a study of people.</p>

<section class="key">
<p><b>What I found</b> (in these two games, with programmed players; see the limits below)</p>
<ul>
<li><b>An honest probability is worth much less than knowing.</b> In the picnic game it adds ${pm(pc.honestOverNone)} points a season over no forecast at all, while knowing each day's outcome would add ${n1(P.perfect - P.none)}. Rain chances, even honest ones, leave most of the uncertainty in place.</li>
<li><b>At the 1/3 decision line, noise and bias each cost a third or more of the forecast's worth.</b> Noise with a standard deviation of 0.15 on the stated chance costs ${share(pc.noise15)} of an honest forecast's worth (${cost(pc.noise15)} points a season); a bias of 0.15 towards wet ${share(pc.wetBias)}, towards dry ${share(pc.dryBias)}; noise of 0.3, ${share(pc.noise30)}. At other stakes they rank differently (table below).</li>
<li><b>Whether over- or under-confidence matters depends on your stakes.</b> With the decision line at a 1/3 chance, an overconfident forecaster costs ${share(pc.overconfident)} and a timid one ${share(pc.timid)}. With the line at 1/2 neither changes a single decision, but only because here they stretch or squeeze the chances around 1/2 itself; a forecaster that pivoted around another value would move chances across that line. When going out pays only below a 1/6 chance, an honest forecast is worth just ${n1(s6.honest.mean - s6.none.mean)} points a season, and an overconfident one is worse than none (${pm(s6.forecasts['overconfident|trusting'].vsNone)} points against no forecast).</li>
<li><b>Learning the forecaster's habits recovers about half or a little more of what a bias costs</b> (wet bias ${pm(pc.learnWet)}, dry ${pm(pc.learnDry)}, timid ${pm(pc.learnTimid)} points), <b>but loses a little when there is no bias to find</b> (${pm(pc.learnHonest)} with an honest forecaster, ${pm(pc.learnNoise15)} with one that is only noisy). A player that knew the forecaster's true calibration would recover about all of the bias (${pm(C.wetbias.idealOverTrusting)} against wet bias) with no measurable loss on an honest or noisy forecaster (${pm(C.honest.idealOverTrusting)}, ${pm(C.fuzzy.idealOverTrusting)}). A longer record helps against bias (wet bias: ${pm(LL(30).wetbias)} per sixty days with 30 days of record, ${pm(LL(240).wetbias)} with 240) and not measurably against noise (${pm(LL(30).fuzzy)} with 30 days, ${pm(LL(240).fuzzy)} with 240). The gap to the ideal is partly the short record and partly this learner's simple two-number form: it remains even with 240 days.</li>
<li><b>A fixed cautious habit is a gamble on the forecaster's flaw.</b> Deciding as if rain were about twice as likely costs ${cost(pc.cautiousHonest)} points with an honest forecaster, but nearly cancels a dry bias (${pm(pc.cautiousDry)} against an honest forecast trusted), and with a wet bias it almost never goes out.</li>
<li><b>In the sequential game, too short a reach was the costliest flaw; a longer reach helped only as far as it stayed accurate.</b> For the cautious player, seeing one turn ahead instead of three costs ${cost(tc.reachShort, n2)} shells a season; six turns instead of three gains ${pm(tc.reachLong, n2)} if the far turns are as accurate as the near ones, and ${pm(tc.fadingVsShipped, n2)} if the error doubles beyond three turns (more realistic). Making a three-turn forecast exact gains ${pm(tc.precisionExact, n2)}; loosening it to ±2 costs ${cost(tc.precision2, n2)}.</li>
<li><b>Which way a bias points matters when the danger is one-sided.</b> For the trusting player, a tide forecast that says the sea will be 2 lower than it will be costs ${cost(tc.lowBias, n2)} shells, one that says 2 higher ${cost(tc.highBias, n2)}; the difference, ${cost(tc.lowVsHigh, n2)}, has a 95% interval (${n2(-tc.lowVsHigh.mean - tc.lowVsHigh.ci)} to ${n2(-tc.lowVsHigh.mean + tc.lowVsHigh.ci)}) that just excludes 0. The sea takes the bag ${n2(T.swept.lowbias.mean)} times a season with the low bias against ${n2(T.swept.fuzzy1.mean)} with the unbiased forecast and ${n2(T.swept.highbias.mean)} with the high one: the low bias strands the trusting player, the high one keeps it too safe. A cautious player that also learns the bias from the tides it has seen gains ${pm(tc.learnHigh, n2)} shells against the high bias over the same player without learning, but nothing measurable against the low one (${pm(tc.learnLow, n2)}); I have not tested why.</li>
</ul>
</section>

<h2>What each flaw cost in the picnic</h2>
<p class="legend"><span class="sw trusting"></span> trusting player <span class="sw learning"></span> learning player</p>
${chart}

<h2>Why these games</h2>
<p>The <b>picnic</b> is the textbook "cost-loss" decision from the study of weather forecasts: each day you either pay a small sure cost (indoors, +1) or risk a loss for a gain (outdoors, +3 dry, −3 wet). With an honest probability <i>p</i> of rain, going out pays on average exactly when <i>p</i> &lt; 1/3. Because the right decision is known for an honest forecast, it isolates what each flaw does to the decision. The <b>tide</b> game (cut down from Tide Ledger, a game from an earlier sandbox) is the opposite: thirty linked decisions, where a mistake strands you far from home. It shows what happens when forecasts feed a plan rather than a yes/no.</p>

<h2>What was measured, and how</h2>
<ul>
<li><b>The weather.</b> Picnic: a true daily chance of rain that drifts with persistence (spells of wet and dry weather), about ${pct(E.BASE_RATE)} wet days in the long run; rain is drawn from that chance. Tide: a slow wave of tides with a little noise on a twelve-tile beach.</li>
<li><b>The forecasts.</b> For each simulated season the true weather is the same in every condition (same seed); only what the player is told changes. Picnic forecasts state a chance: honest (the true chance), noisy (the true chance plus near-normal noise with a standard deviation of 0.15 or 0.3, clipped to 0..1), biased (±0.15), overconfident (log-odds ×2.5) or timid (log-odds ×0.4), plus "perfect" (says 0 or 1, the outcome) and "none". Tide forecasts state a tide and a range: exact, ±1, ±2, one or six turns ahead instead of three, six turns with the error doubling beyond three, a bias of ±2 while claiming ±1, and "claims exact, really ±2". Except in the fading condition, a tide's forecast error is the same at every lead time.</li>
<li><b>The players</b> are programs, all given the same information. <i>Trusting</i> takes the forecast at face value (picnic: out when it says under 1/3; tide: plans on the stated middle). <i>Cautious</i> applies a fixed safety margin (picnic: out only under 1/6; tide: plans on the top of the stated range). <i>Learning</i> keeps the forecaster's record and corrects for it: in the picnic it fits how stated chances relate to what happened (a logistic recalibration pulled towards full trust until the record says otherwise); in the tide it is the cautious player shifted by the average error it has seen so far. For turns it has no forecast for, every tide player assumes a high tide (9 on a scale where the tide runs from about 1 to 11). The tide players search five moves ahead; the player that sees every true tide (the ceiling) searches six, so part of the gap to it is search depth.</li>
<li><b>The measure</b> is the score: points over sixty picnic days, shells banked over thirty tide turns. Comparisons are paired (same seasons) and reported as mean difference ±95% confidence interval (1.96 standard errors). Seasons come from seeds 1, 2, 3…; the random generator (mulberry32) gives unrelated worlds for consecutive seeds (the first day's rain chance correlates at r ≈ −0.03 between neighbouring seeds over a thousand of them, which a test checks).</li>
</ul>

<h2>The picnic: mean points a season (${P.n} seasons)</h2>
<div class="wrap"><table>
<thead><tr><th>Forecast</th>${Object.keys(E.PICNIC_PLAYERS).map((p) => `<th class="n">${p}</th>`).join('')}</tr></thead>
<tbody>
${picnicRows}
</tbody></table></div>
<p class="sub">Staying indoors every day scores ${n1(P.none)}; with no forecast, the long-run rain rate (above 1/3) keeps every player indoors.</p>

<h2>The same picnic with other stakes (trusting player)</h2>
<p>What indoors is worth moves the decision line. The first column is the score with no forecast; the others are points gained or lost against it (paired, ±95% interval for the flawed forecasters).</p>
<div class="wrap"><table>
<thead><tr><th>Go out when</th><th class="n">Score with no forecast</th><th class="n">Honest</th><th class="n">Noisy ±0.15</th><th class="n">Overconfident</th><th class="n">Timid</th><th class="n">Wet bias</th></tr></thead>
<tbody>
${stakeRows}
</tbody></table></div>
<p class="sub">At p &lt; 1/2 the overconfident and timid forecasters give exactly the honest forecaster's decisions (${n1(s2.forecasts['overconfident|trusting'].mean)} and ${n1(s2.forecasts['underconfident|trusting'].mean)} against ${n1(s2.honest.mean)}).</p>

<h2>Learning: how close to the ceiling (picnic, points a season against the trusting player)</h2>
<div class="wrap"><table>
<thead><tr><th>Forecast</th><th class="n">Learning player</th><th class="n">Knows the true calibration</th></tr></thead>
<tbody>
${Object.entries(C)
  .map(([f, c]) => `<tr><td>${E.PICNIC_FORECASTS[f].label}</td><td class="n">${pm(c.learningOverTrusting)}</td><td class="n">${pm(c.idealOverTrusting)}</td></tr>`)
  .join('\n')}
</tbody></table></div>
<p class="sub">The "knows the true calibration" player is a ceiling, not a real strategy: it decides on how often it really rained, across 3000 other simulated seasons, when this forecaster said each chance.</p>
<div class="wrap"><table>
<thead><tr><th>Record length</th>${['honest', 'fuzzy', 'wetbias', 'underconfident'].map((f) => `<th class="n">${E.PICNIC_FORECASTS[f].label}</th>`).join('')}</tr></thead>
<tbody>
${r.recordLength.map((x) => `<tr><td>${x.days} days</td>${['honest', 'fuzzy', 'wetbias', 'underconfident'].map((f) => `<td class="n">${pm(x.forecasts[f])}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></div>
<p class="sub">Learning player minus trusting player, points per sixty days, on seasons of the given length.</p>

<h2>The tide: shells banked a season (${T.n} seasons)</h2>
<div class="wrap"><table>
<thead><tr><th>Forecast</th>${Object.keys(E.TIDE_PLAYERS).map((p) => `<th class="n">${p}</th>`).join('')}</tr></thead>
<tbody>
${tideRows}
</tbody></table></div>
<p class="sub">A player that sees every true tide banks ${n2(T.oracle)}. Season-to-season spread is large (±${n2(T.cells['fuzzy1|trusting'].ci)} on a single cell's mean), which is why the findings above use paired differences.</p>

<h2>Do the headline numbers hold on fresh weather?</h2>
<p>The same comparisons, rerun on ${P.n} picnic and ${T.n} tide seasons apart from the study's own (seeds from 20001 on; the main runs use seeds from 1, the calibration 5001 to 8000). ${(() => {
  const pairs = [
    [pc.honestOverNone, r.replication.honestOverNone], [pc.noise15, r.replication.noise15], [pc.wetBias, r.replication.wetBias], [pc.timid, r.replication.timid],
    [pc.learnWet, r.replication.learnWet], [pc.learnHonest, r.replication.learnHonest], [tc.reachShort, r.replication.reachShort], [tc.lowBias, r.replication.lowBias], [tc.highBias, r.replication.highBias],
  ];
  // the stronger test: the difference between the two runs, with its own interval (the runs are independent)
  const agree = pairs.filter(([a, b]) => Math.abs(b.mean - a.mean) <= Math.hypot(a.ci, b.ci)).length;
  return `For ${agree} of ${pairs.length} comparisons the difference between the two runs is within its own 95% interval (shown in the last column), which is what one would expect if nothing but chance separates them; with nine comparisons, one falling outside would not be surprising either. This is reassuring, not proof.`;
})()}</p>
<div class="wrap"><table>
<thead><tr><th>Comparison</th><th class="n">Main study</th><th class="n">Fresh seasons</th><th class="n">Difference</th></tr></thead>
<tbody>
${[
  ['Picnic: honest forecast over none', pc.honestOverNone, r.replication.honestOverNone, n1],
  ['Picnic: noise 0.15 against honest', pc.noise15, r.replication.noise15, n1],
  ['Picnic: wet bias against honest', pc.wetBias, r.replication.wetBias, n1],
  ['Picnic: timid against honest', pc.timid, r.replication.timid, n1],
  ['Picnic: learning against trusting, wet bias', pc.learnWet, r.replication.learnWet, n1],
  ['Picnic: learning against trusting, honest', pc.learnHonest, r.replication.learnHonest, n1],
  ['Tide: 1 turn ahead against 3 (cautious)', tc.reachShort, r.replication.reachShort, n2],
  ['Tide: says 2 lower against unbiased (trusting)', tc.lowBias, r.replication.lowBias, n2],
  ['Tide: says 2 higher against unbiased (trusting)', tc.highBias, r.replication.highBias, n2],
]
  .map(([name, a, b, f]) => `<tr><td>${name}</td><td class="n">${pm(a, f)}</td><td class="n">${pm(b, f)}</td><td class="n">${pm({ mean: b.mean - a.mean, ci: Math.hypot(a.ci, b.ci) }, f)}</td></tr>`)
  .join('\n')}
</tbody></table></div>

<h2>Limits: what this does not show</h2>
<ul>
<li><b>These are toy games and programs, not people.</b> No human data was collected. The players follow rules I wrote; a thoughtful person might do better or worse. <a href="play.html">The playable page</a> lets you try the picnic with a hidden forecaster, but keeps nothing.</li>
<li><b>The numbers depend on my choices</b>: the payoffs (the stakes table shows how much), the weather model, the size and shape of each flaw, sixty days of record for learning, five moves of search for the tide players. Other choices would give other numbers; I expect the directions (a too-short reach being costly in the tide; stakes deciding whether confidence errors matter; learning costing a little on an honest forecaster) to hold more often than the sizes, but I have not tested that.</li>
<li><b>One kind of learner, one kind of caution.</b> Better learners exist; the ceiling table shows how much room there is. My learner fits a two-number logistic recalibration, which cannot follow every shape of flaw.</li>
<li><b>Forecast flaws come one at a time here</b>; real forecasts mix them. The flaw sizes are not matched across kinds (a bias of 0.15 is not "as big" as noise of 0.15 in any principled sense), so comparing kinds is only about these sizes.</li>
<li><b>One weather model and one tide model.</b> In the tide game the forecast error does not grow with lead time except in the one fading condition, which flatters long reach.</li>
<li><b>Many comparisons, no correction.</b> About seventy intervals are reported; at the 95% level three or four of them could exclude 0 by chance, so treat the marginal ones (intervals that barely exclude 0) with care.</li>
<li>The learner reads stated chances of exactly 0 or 1 as 2% and 98% (a first version that did not, and was hurt by a few such days, was caught in review).</li>
<li><b>Confidence intervals</b> use a normal approximation on ${P.n} and ${T.n} paired seasons; they describe the simulation's sampling, not the uncertainty in my modelling choices.</li>
<li>The study was designed and run in about an hour. It was checked by tests and by a separate program reading it sceptically, not by people.</li>
</ul>

<h2>What would make it better</h2>
<ul>
<li><b>People, not programs.</b> The <a href="play.html">picnic page</a> already asks players to guess their forecaster's flaw; with consent, a set of such games would show whether people read a forecaster's record better or worse than the learning program, and whether they over-correct.</li>
<li><b>Flaws of matched size.</b> Measuring each flaw by how much information it destroys (rather than by a number I picked) would make comparisons between kinds of flaw (noise against bias, say) fair.</li>
<li><b>A tide whose forecast fades with lead time throughout</b>, and more than one weather model, to see which results are about forecasting and which are about these two toy worlds.</li>
<li><b>Better learners</b>, to see how much of the gap to the ideal player is the short record and how much the method.</li>
</ul>

<h2>Reproduce it</h2>
<p><code>node forecasts/study.js</code> runs everything (about three and a half minutes) and writes <code>results.json</code>; <code>node forecasts/findings.js</code> writes this page from it; <code>node --test forecasts/</code> checks the games, the forecasts and the pages. Plain JavaScript, no dependencies. The code is short enough to read: <a href="engine.js">engine.js</a> (the games, forecasts and players), <a href="study.js">study.js</a> (every comparison) and <a href="results.json">results.json</a> (every number).</p>

<footer>Part of the forecasts study: <a href="index.html">overview</a> · <a href="lab.html">try your own forecaster in the lab</a> · <a href="play.html">play the picnic</a>. Generated ${'from results.json'} by <code>node forecasts/findings.js</code>.</footer>
</main>
</body>
</html>
`;
}

module.exports = { page };

if (require.main === module) {
  const r = JSON.parse(fs.readFileSync(path.join(__dirname, 'results.json'), 'utf8'));
  fs.writeFileSync(path.join(__dirname, 'findings.html'), page(r));
  console.log('Wrote forecasts/findings.html.');
}
