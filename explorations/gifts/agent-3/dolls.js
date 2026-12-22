// dolls.js: recursion as a set of Russian nesting dolls.
//
// To work out 5! (5 × 4 × 3 × 2 × 1), doll 5 can't answer by itself. It opens, and asks the doll
// inside: "what is 4!?" That doll opens and asks the next, and so on, until the smallest doll,
// which knows its answer outright ("1! is 1"). Then the dolls close again, smallest first, each
// one taking the answer from inside, multiplying it by its own number, and passing it out.
//
// trace() turns that story into steps the page shows, says and plays one at a time. It is the
// whole logic of the page and has no dependencies; dolls.test.js checks it.
(function (root) {
  'use strict';

  const SHELF = 12; // how many dolls fit on the shelf before a doll that never stops runs out of room

  // Steps for n!, each: { kind, n, depth, value?, open: [numbers of the dolls open now], text }
  //   kind: 'open' (a doll opens and asks), 'base' (the smallest doll knows), 'close' (a doll closes
  //   with its answer), 'done', or 'overflow' (the shelf is full: the doll that forgot to stop)
  // opts.forgetful: the smallest doll does not know its answer and keeps asking (no base case).
  function trace(n, opts = {}) {
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new RangeError('n must be a whole number from 1 to 10');
    const steps = [];
    const open = [];
    const forgetful = !!opts.forgetful;
    // going in
    let k = n;
    for (;;) {
      open.push(k);
      const depth = open.length;
      if (!forgetful && k === 1) {
        steps.push({ kind: 'base', n: 1, depth, value: 1, open: open.slice(), text: 'Doll 1 is the smallest. It doesn’t need to ask anyone: 1! is just 1.' });
        break;
      }
      if (depth >= SHELF) {
        steps.push({ kind: 'overflow', n: k, depth, open: open.slice(),
          text: `Doll ${k} asks about ${k - 1}! too, and the shelf is full. Nobody ever said “stop at 1”, so the dolls would ask forever. A computer gives up here too, with an error called a stack overflow.` });
        return steps;
      }
      steps.push({ kind: 'open', n: k, depth, open: open.slice(),
        text: depth === 1
          ? `Doll ${k} wants to know ${k}!. It can’t work it out alone, so it opens and asks the doll inside: “what is ${k - 1}!?”`
          : `Doll ${k} doesn’t know ${k}! either. It opens and asks the next doll in: “what is ${k - 1}!?” (${depth} dolls are now waiting for an answer.)` });
      k -= 1;
    }
    // coming out
    let value = 1;
    open.pop(); // doll 1 already answered
    while (open.length) {
      const m = open[open.length - 1];
      const before = value;
      value = m * value;
      open.pop();
      steps.push({ kind: 'close', n: m, depth: open.length + 1, value, open: open.slice(),
        text: `Doll ${m} gets the answer ${before} from inside, multiplies it by ${m} and closes: ${m}! is ${value}.` });
    }
    steps.push({ kind: 'done', n, depth: 0, value, open: [], text: `All the dolls are closed again. ${n}! = ${value}.` });
    return steps;
  }

  const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));

  // The note a doll sings: bigger dolls lower, smaller (deeper) dolls higher, a pentatonic scale.
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
  const noteFor = (depth) => 196 * 2 ** (SCALE[Math.min(depth, SCALE.length) - 1 || 0] / 12);

  const api = { trace, factorial, noteFor, SHELF };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Dolls = api;
})(typeof window !== 'undefined' ? window : globalThis);
