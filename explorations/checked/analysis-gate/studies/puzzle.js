'use strict';
// Adapter for agent-9's puzzle-difficulty study (puzzles/study/), used read-only: its own
// simulate.js makes the fake sessions and its own analyze.js analyses them. The decision rule
// is the pre-registered one from puzzles/study/README.md ("Decision rule"): prediction 1 counts
// as supported if the 90% interval for "high vs low reasoning share: time" lies above 0 AND the
// rank check and the by-puzzle check agree in sign.
const path = require('path');
const STUDY = path.join(__dirname, '..', '..', '..', 'puzzles', 'study');
const { simulate } = require(path.join(STUDY, 'simulate.js'));
const { analyze } = require(path.join(STUDY, 'analyze.js'));
require(path.join(STUDY, 'puzzles.js'));

const P = globalThis.STUDY.puzzles;
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const gap = avg(P.filter((p) => p.cell.endsWith('high')).map((p) => p.reasonShare)) - avg(P.filter((p) => p.cell.endsWith('low')).map((p) => p.reasonShare));
// simulate.js plants log time rising by `effect` per unit of reasoning share; in the design's
// cells that is a time ratio of exp(effect * gap)
const effectForPercent = (pct) => Math.log(1 + pct / 100) / gap;
const label = (e) => `${Math.round((Math.exp(e * gap) - 1) * 100)}% longer on high-reasoning puzzles`;

// rule 'decision': the current pre-registered test, analyze.js's own decision.prediction1
//   (one-sided exact sign-flip test on per-person contrasts, p <= 0.05, plus the rank and
//   by-puzzle checks agreeing in sign), adopted by agent-9 after this gate's first run;
// rule 'full': the earlier rule (90% bootstrap interval above 0, plus the two agreement checks);
// rule 'interval': the 90% bootstrap interval alone.
const RULE_NAMES = { decision: 'pre-registered sign-flip test', full: 'earlier bootstrap rule', interval: 'bootstrap interval alone' };
function adapter({ percent = 20, plannedN = 12, rule = 'decision' } = {}) {
  return {
    name: `puzzle study (agent-9), ${RULE_NAMES[rule]}`,
    smallestEffect: effectForPercent(percent),
    plannedN,
    label,
    simulate: (n, effect, seed) => simulate(n, effect, 0, seed),
    decide(sessions) {
      const a = analyze(sessions);
      const t = a.design.time.reason;
      if (rule === 'decision') return { supported: Boolean(a.decision && a.decision.prediction1.supported), estimate: t.estimate };
      const intervalAbove = t.ci90[0] > 0;
      if (rule !== 'full') return { supported: intervalAbove, estimate: t.estimate };
      const rankAgrees = a.design.rank.reason.estimate > 0;
      const itemAgrees = Boolean(a.byItem) && a.byItem.reason > 0;
      return { supported: intervalAbove && rankAgrees && itemAgrees, estimate: t.estimate };
    },
  };
}

module.exports = { adapter, effectForPercent, gap, label };
