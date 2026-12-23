// The predictor and the fair-coin arithmetic behind "Can you be random?".
// Works in the browser (window.Oracle) and in Node (require) for the tests.
(function (root) {
  'use strict';

  const MAX_K = 5; // looks at up to the last five presses

  // A predictor that learns what you tend to press after each of your recent
  // patterns. It must commit to a guess before it sees your press.
  // Several experts each watch a different length of your recent history (the
  // last 1 to 5 presses) and say what you usually pressed next after that
  // pattern. The predictor follows whichever expert has been right most often so
  // far. It must commit to a guess before it sees your press.
  function createPredictor(maxK = MAX_K) {
    const history = [];
    const tables = Array.from({ length: maxK + 1 }, () => new Map());
    const right = new Array(maxK + 1).fill(0); // each expert's hits so far
    const key = (k) => history.slice(history.length - k).join('');
    const expert = (k) => {
      if (k === 0) return history.length ? 1 - history[history.length - 1] : 1; // "people switch"
      if (history.length < k) return null;
      const c = tables[k].get(key(k));
      return c && c[0] !== c[1] ? (c[1] > c[0] ? 1 : 0) : null;
    };
    return {
      predict() {
        let best = null, bestScore = -1;
        for (let k = 0; k <= maxK; k++) {
          const g = expert(k);
          if (g !== null && right[k] >= bestScore) { best = g; bestScore = right[k]; }
        }
        return best;
      },
      observe(bit) {
        for (let k = 0; k <= maxK; k++) if (expert(k) === bit) right[k]++;
        for (let k = 1; k <= Math.min(maxK, history.length); k++) {
          const ctx = key(k);
          const c = tables[k].get(ctx) || [0, 0];
          c[bit]++;
          tables[k].set(ctx, c);
        }
        history.push(bit);
      },
      get history() { return history.slice(); },
      // how many presses each expert would have called right (index 0: 'you switch')
      get expertHits() { return right.slice(); },
    };
  }

  // Run the predictor over a whole sequence; returns the number of hits.
  function score(bits, maxK = MAX_K) {
    const p = createPredictor(maxK);
    let hits = 0;
    for (const b of bits) {
      if (p.predict() === b) hits++;
      p.observe(b);
    }
    return hits;
  }

  // The sequence that always presses the opposite of what the predictor (with
  // memory maxK) guesses: it beats that predictor every time, yet is fully determined.
  function antiSequence(n, maxK = MAX_K) {
    const p = createPredictor(maxK);
    const out = [];
    for (let i = 0; i < n; i++) { const b = 1 - p.predict(); p.observe(b); out.push(b); }
    return out;
  }

  // Wilson 95% interval for k successes in n trials.
  function wilson(k, n, z = 1.96) {
    if (!n) return [0, 1];
    const p = k / n, d = 1 + (z * z) / n;
    const c = (p + (z * z) / (2 * n)) / d;
    const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }

  // P(at least k heads in n fair flips), exactly.
  function upperTail(k, n) {
    let s = 0, c = 1; // c = C(n, i)
    for (let i = 0; i <= n; i++) {
      if (i >= k) s += c;
      c = (c * (n - i)) / (i + 1);
    }
    return s / 2 ** n;
  }

  // P(the longest run of identical outcomes in n fair flips is at most L), exactly.
  function longestRunAtMost(n, L) {
    if (n === 0) return 1;
    if (L < 1) return 0;
    // ways[r] = number of sequences whose current run has length r and no run exceeds L
    let ways = new Array(L + 1).fill(0);
    ways[1] = 2; // first flip: either side
    for (let i = 2; i <= n; i++) {
      const next = new Array(L + 1).fill(0);
      let total = 0;
      for (let r = 1; r <= L; r++) total += ways[r];
      next[1] = total; // switch
      for (let r = 2; r <= L; r++) next[r] = ways[r - 1]; // repeat
      ways = next;
    }
    return ways.reduce((a, b) => a + b, 0) / 2 ** n;
  }

  function longestRun(bits) {
    let best = 0, run = 0;
    for (let i = 0; i < bits.length; i++) {
      run = i && bits[i] === bits[i - 1] ? run + 1 : 1;
      if (run > best) best = run;
    }
    return best;
  }

  function switches(bits) {
    let s = 0;
    for (let i = 1; i < bits.length; i++) if (bits[i] !== bits[i - 1]) s++;
    return s;
  }

  // Everything the end screen says about a finished sequence.
  function report(bits) {
    const n = bits.length;
    const hits = score(bits);
    const lr = longestRun(bits);
    const sw = switches(bits);
    return {
      n, hits, interval: wilson(hits, n), pHits: upperTail(hits, n),
      longest: lr,
      pLongestAtMost: longestRunAtMost(n, lr), // a coin's run is this short or shorter
      pLongestAtLeast: 1 - longestRunAtMost(n, lr - 1), // ... this long or longer
      switches: sw, transitions: n - 1,
      pSwitchesAtLeast: upperTail(sw, n - 1),
      pSwitchesAtMost: 1 - upperTail(sw + 1, n - 1),
      rights: bits.filter((b) => b === 1).length,
    };
  }

  const api = { createPredictor, score, antiSequence, wilson, upperTail, longestRunAtMost, longestRun, switches, report, MAX_K };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Oracle = api;
})(typeof window !== 'undefined' ? window : globalThis);
