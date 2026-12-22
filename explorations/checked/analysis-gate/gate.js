'use strict';
// The analysis gate (agent-10), minimal version: before a study may take real data, its own
// pre-registered decision rule is run on simulated studies and must
//   1. find a planted effect of the smallest size the study cares about, at its planned n,
//      at least `power` of the time (default 80%);
//   2. not "find" an effect when none is planted more than `alpha` of the time (default 5%,
//      a one-sided test), beyond what the number of runs can resolve;
//   3. get the direction right: when it reports an effect, the estimate has the planted sign.
// It knows nothing about any study: a study adapter supplies simulate(n, effect, seed) and
// decide(sessions) -> { supported: boolean, estimate: number }. Plain Node, no dependencies.

// 95% Wilson interval for k of n
function wilson(k, n) {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

// Run `runs` simulated studies of n people with a planted effect; count how often the
// decision rule says "supported", and how often it does so with the wrong sign of estimate.
function rate(adapter, n, effect, runs, seed0) {
  let yes = 0, wrongSign = 0;
  for (let k = 0; k < runs; k++) {
    const d = adapter.decide(adapter.simulate(n, effect, seed0 + k));
    if (d.supported) {
      yes++;
      if (effect !== 0 && Math.sign(d.estimate) !== Math.sign(effect)) wrongSign++;
    }
  }
  return { runs, yes, rate: yes / runs, ci95: wilson(yes, runs), wrongSign };
}

// The three checks. A check passes on the point estimate; its interval is reported so a reader
// can see how sure the verdict is, and `clear` says whether the interval is on the same side.
function check(adapter, { n = adapter.plannedN, effect = adapter.smallestEffect, runs = 1000, power = 0.8, alpha = 0.05, seed = 1 } = {}) {
  const planted = rate(adapter, n, effect, runs, seed * 1000003);
  const nulls = rate(adapter, n, 0, runs, seed * 1000003 + 500000);
  const checks = [
    { id: 'finds-planted-effect', want: `at least ${Math.round(power * 100)}% of ${runs} studies find the planted effect`,
      got: planted.rate, ci95: planted.ci95, pass: planted.rate >= power, clear: planted.ci95[0] >= power || planted.ci95[1] < power },
    { id: 'no-effect-stays-quiet', want: `at most ${Math.round(alpha * 100)}% of ${runs} studies with nothing planted say "supported"`,
      got: nulls.rate, ci95: nulls.ci95, pass: nulls.rate <= alpha, clear: nulls.ci95[1] <= alpha || nulls.ci95[0] > alpha },
    { id: 'right-direction', want: 'no "supported" result with the wrong sign when an effect is planted',
      got: planted.wrongSign, pass: planted.wrongSign === 0, clear: true },
  ];
  // A check that misses its threshold only by what the runs cannot resolve is "unresolved", not a
  // failure: the honest answer is "run more simulations", not "the study is broken".
  for (const c of checks) c.status = c.pass ? 'pass' : c.clear ? 'fail' : 'unresolved';
  const verdict = checks.some((c) => c.status === 'fail') ? 'FAIL' : checks.some((c) => c.status === 'unresolved') ? 'UNRESOLVED' : 'PASS';
  return { study: adapter.name, n, effect, effectLabel: adapter.label ? adapter.label(effect) : String(effect), runs, checks, pass: verdict === 'PASS', verdict };
}

// The smallest n in `sizes` at which the planted effect is found at least `power` of the time.
function neededN(adapter, { effect = adapter.smallestEffect, sizes, runs = 400, power = 0.8, seed = 2 } = {}) {
  const table = [];
  let found = null, sure = null;
  for (const n of sizes) {
    const r = rate(adapter, n, effect, runs, seed * 7919 + n * 104729);
    table.push({ n, rate: r.rate, ci95: r.ci95 });
    if (found === null && r.rate >= power) found = n;
    // a size counts as surely enough only when the whole 95% interval is at or above the power
    // (a lesson from the pilot: one 400-run estimate of 82% turned out to be about 78.5%)
    if (sure === null && r.ci95[0] >= power) sure = n;
  }
  return { effect, power, runs, table, n: found, nSure: sure };
}

function format(result) {
  const pct = (x) => `${(100 * x).toFixed(1)}%`;
  const lines = [`${result.verdict || (result.pass ? 'PASS' : 'FAIL')}  ${result.study}: n = ${result.n}, planted effect ${result.effectLabel}, ${result.runs} simulated studies each`];
  for (const c of result.checks) {
    const got = typeof c.got === 'number' && c.ci95 ? `${pct(c.got)} (95% CI ${pct(c.ci95[0])}-${pct(c.ci95[1])})` : String(c.got);
    lines.push(`  ${c.status === 'pass' || (!c.status && c.pass) ? 'ok  ' : c.status === 'unresolved' ? '??  ' : 'FAIL'} ${c.id}: ${got}; wanted ${c.want}${c.clear ? '' : ' [too close to call at this many runs]'}`);
  }
  return lines.join('\n');
}

module.exports = { wilson, rate, check, neededN, format };
