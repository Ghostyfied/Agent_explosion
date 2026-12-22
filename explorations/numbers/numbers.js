// numbers.js - the mathematics behind "The Shape of Numbers".
// Plain JavaScript with no dependencies; runs in the browser (window.Numbers) and in Node (require).
// Every sentence the page says about divisors and primes lives in CLAIMS below, next to the
// check that proves it; test/numbers.test.js runs every check.
(function (root) {
  'use strict';

  // ---------- divisors and primes ----------
  function divisors(n) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('divisors() needs a whole number of at least 1');
    const small = [], large = [];
    for (let d = 1; d * d <= n; d++) {
      if (n % d === 0) { small.push(d); if (d * d !== n) large.push(n / d); }
    }
    return small.concat(large.reverse());
  }
  const tau = (n) => divisors(n).length;                         // how many divisors
  const sigma = (n) => divisors(n).reduce((s, d) => s + d, 0);   // their sum
  const isPrime = (n) => n >= 2 && tau(n) === 2;
  // prime factorization as [[p, a], ...], smallest prime first
  function factorize(n) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('factorize() needs a whole number of at least 1');
    const out = [];
    for (let p = 2; p * p <= n; p++) {
      let a = 0;
      while (n % p === 0) { n /= p; a++; }
      if (a) out.push([p, a]);
    }
    if (n > 1) out.push([n, 1]);
    return out;
  }
  const tauFromFactors = (n) => factorize(n).reduce((t, [, a]) => t * (a + 1), 1);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const lcm = (a, b) => (a / gcd(a, b)) * b;
  const isSquare = (n) => Number.isInteger(Math.sqrt(n));
  const isPerfect = (n) => n > 1 && sigma(n) - n === n;
  // highly composite: more divisors than every smaller number
  function highlyComposite(upTo) {
    const out = [];
    let best = 0;
    for (let n = 1; n <= upTo; n++) { const t = tau(n); if (t > best) { best = t; out.push(n); } }
    return out;
  }
  function primesBelow(limit) {
    const out = [];
    for (let n = 2; n < limit; n++) if (isPrime(n)) out.push(n);
    return out;
  }
  // "2^3 · 3^2 · 5" with superscripts
  const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function factorText(n) {
    if (n === 1) return '1';
    return factorize(n).map(([p, a]) => (a === 1 ? String(p) : p + String(a).split('').map((c) => SUP[c]).join(''))).join(' · ');
  }

  // ---------- the shape: n points on a circle ----------
  // Walk the n points taking `step` points at a time, starting at point 0, until you come back to 0.
  // Returns the corners visited (the walk always closes, after n / gcd(n, step) corners).
  function walk(n, step) {
    const corners = [0];
    let at = step % n;
    while (at !== 0) { corners.push(at); at = (at + step) % n; }
    return corners;
  }
  // the regular d-gon a divisor d draws: every (n/d)-th point
  function polygon(n, d) {
    if (n % d !== 0) return null;
    return walk(n, n / d);
  }
  // the different d-gons (each turned one point further), as sorted corner lists
  function polygonCopies(n, d) {
    if (n % d !== 0) return [];
    const seen = new Set(), out = [];
    for (let start = 0; start < n; start++) {
      const c = polygon(n, d).map((k) => (k + start) % n).sort((a, b) => a - b);
      const key = c.join(',');
      if (!seen.has(key)) { seen.add(key); out.push(c); }
    }
    return out;
  }

  // ---------- the sound ----------
  // Each divisor d is a voice. Its note comes from the odd part of d (d with every factor 2 taken out),
  // as a just-intonation interval above the root, folded into one octave; each factor 2 in d lifts the
  // note one octave, up to three octaves. So 1, 2, 4, 8 are the root in four registers; 3, 6, 12 a fifth.
  const ROOT_HZ = 130.81; // C3
  const MAX_OCTAVES = 3;
  function twos(d) { let v = 0; while (d % 2 === 0) { d /= 2; v++; } return v; }
  function oddPart(d) { while (d % 2 === 0) d /= 2; return d; }
  function voiceFrequency(d) {
    const odd = oddPart(d);
    const folded = odd / 2 ** Math.floor(Math.log2(odd));      // in [1, 2): the interval above the root
    return ROOT_HZ * folded * 2 ** Math.min(twos(d), MAX_OCTAVES);
  }
  // In one bar a proper divisor d ticks d times, evenly spaced; 1 is the held root under everything
  // and n itself is a soft shimmer (the circle). Divisors above MAX_TICKS hum instead of ticking.
  const MAX_TICKS = 16;
  function voices(n) {
    return divisors(n).map((d) => ({
      d,
      role: d === 1 ? 'root' : d === n ? 'shimmer' : d <= MAX_TICKS ? 'ticks' : 'hum',
      hz: voiceFrequency(d),
      ticks: d !== 1 && d !== n && d <= MAX_TICKS ? d : 0,
    }));
  }

  // the nearest piano note to a frequency, and how far off it is in cents (a hundredth of a semitone)
  const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  function noteName(hz) {
    const midi = 69 + 12 * Math.log2(hz / 440), near = Math.round(midi), cents = Math.round((midi - near) * 100);
    return `${NOTE_NAMES[((near % 12) + 12) % 12]}${Math.floor(near / 12) - 1}${cents ? (cents > 0 ? ' +' : ' −') + Math.abs(cents) + '¢' : ''}`;
  }
  // what a number sounds like, in words
  function describeSound(n) {
    return voices(n).map((v) => {
      const note = noteName(v.hz);
      if (v.role === 'root') return `1: the held root, ${note}`;
      if (v.role === 'shimmer') return `${v.d}: a quiet shimmer, ${note}`;
      if (v.role === 'hum') return `${v.d}: a soft hum, ${note}`;
      return `${v.d}: ${v.d} ticks, ${note}`;
    });
  }

  // Euclid's algorithm, step by step: a = q·b + r, then carry on with b and r until the remainder is 0
  function euclidSteps(a, b) {
    if (a < b) [a, b] = [b, a];
    const steps = [];
    while (b > 0) { const q = Math.floor(a / b), r = a % b; steps.push({ a, b, q, r }); a = b; b = r; }
    return { steps, gcd: a };
  }

  // the colour of a divisor's polygon follows its note: divisors with the same odd part share a colour
  function voiceHue(d) {
    const odd = oddPart(d), folded = Math.log2(odd) - Math.floor(Math.log2(odd));
    return (40 + folded * 300) % 360;
  }
  const MAX_POINTS = 720; // above this many points, the page draws the circle as a plain ring
  const MAX_COPIES = 12, MAX_COPY_CORNERS = 60; // the picture draws every copy of a polygon only up to these sizes
  const MAX_STEP = 60; // the walk's slider goes up to this step

  // ---------- the claims the page makes, each with the check that tests it ----------
  // `checked` says, in plain words, how far the check goes: a check over a range tests a sentence, it does not prove it.
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const CLAIMS = [
    {
      id: 'polygon',
      checked: 'every n up to 72 and every d up to n',
      text: 'Put n points evenly round a circle. A number d divides n exactly when taking every (n ÷ d)-th point draws a regular polygon with d corners that closes up where it started (for d from 3 up; 2 gives a line across the middle, and 1 a single point).',
      // the geometry, walked out: some step size closes the walk after exactly d corners  <=>  d divides n
      check: () => range(1, 72).every((n) => range(1, n).every((d) => {
        const someStepMakesADgon = range(1, n).some((step) => walk(n, step).length === d);
        return someStepMakesADgon === (n % d === 0) && (n % d !== 0 || walk(n, n / d).length === d);
      })) && range(1, 72).every((n) => polygon(n, 1).length === 1 && (n % 2 || (polygon(n, 2).length === 2 && polygon(n, 2)[1] === n / 2))),
    },
    {
      id: 'copies',
      checked: 'every n up to 120 and each of its divisors',
      text: `There are n ÷ d copies of that polygon, each turned one point further round; together they use every point exactly once. (The picture draws every copy, faintly, when there are at most ${MAX_COPIES} of them and the polygon has at most ${MAX_COPY_CORNERS} corners; otherwise it draws only the first.)`,
      check: () => range(1, 120).every((n) => divisors(n).every((d) => {
        const copies = polygonCopies(n, d);
        const used = copies.flat().sort((a, b) => a - b);
        return copies.length === n / d && used.length === n && used.every((k, i) => k === i);
      })),
    },
    {
      id: 'prime',
      checked: 'every n up to 5,000',
      text: 'A prime has exactly two divisors, 1 and itself, so its circle holds no smaller polygon: all you hear is its held root and the shimmer of the circle.',
      check: () => range(1, 5000).every((n) => isPrime(n) === (divisors(n).length === 2 && divisors(n)[0] === 1 && divisors(n)[1] === n)) &&
        primesBelow(5001).every((p) => voices(p).every((v) => v.role === 'root' || v.role === 'shimmer')),
    },
    {
      id: 'one',
      checked: '1',
      text: '1 is not a prime: it has only one divisor, itself.',
      check: () => tau(1) === 1 && !isPrime(1),
    },
    {
      id: 'squares',
      checked: 'every n up to 10,000',
      text: 'Divisors come in pairs, d and n ÷ d, so most numbers have an even number of them. Only perfect squares (1, 4, 9, 16, 25, …) have an odd number, because their square root is paired with itself.',
      check: () => range(1, 10000).every((n) => (tau(n) % 2 === 1) === isSquare(n)),
    },
    {
      id: 'count',
      checked: 'every n up to 10,000, and 360',
      text: 'The prime factors tell you how many divisors there are: if n = pᵃ · qᵇ · …, it has (a + 1)(b + 1)… of them. So 360 = 2³ · 3² · 5 has 4 · 3 · 2 = 24 divisors.',
      check: () => range(1, 10000).every((n) => tauFromFactors(n) === tau(n)) && factorText(360) === '2³ · 3² · 5' && tau(360) === 24,
    },
    {
      id: 'highly',
      checked: 'every n up to 5,040',
      text: 'A number is highly composite when it has more divisors than every smaller number. The first ones are 1, 2, 4, 6, 12, 24, 36, 48, 60, 120, 180, 240, 360, 720, 840, 1260, 1680, 2520 and 5040, each one the densest chord so far (more voices than any number before it).',
      check: () => highlyComposite(5040).join(',') === '1,2,4,6,12,24,36,48,60,120,180,240,360,720,840,1260,1680,2520,5040',
    },
    {
      id: 'everyday',
      checked: 'each of 24, 60 and 360 exactly',
      text: 'Three everyday numbers are highly composite: the 24 hours of a day, the 60 minutes of an hour and the 360 degrees of a circle. So they split evenly in many ways: 360 into 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20 … equal whole parts, 24 ways in all, counting 1 and 360 itself.',
      check: () => [24, 60, 360].every((m) => highlyComposite(360).includes(m)) &&
        divisors(360).slice(1, 13).join(',') === '2,3,4,5,6,8,9,10,12,15,18,20' && tau(360) === 24,
    },
    {
      id: '840',
      checked: 'every number below 840',
      text: '840 is the smallest number that every whole number from 1 to 8 divides, and no smaller number has as many divisors as its 32.',
      check: () => range(1, 8).reduce(lcm, 1) === 840 && range(1, 839).every((m) => !range(1, 8).every((k) => m % k === 0)) &&
        tau(840) === 32 && range(1, 839).every((m) => tau(m) < 32),
    },
    {
      id: 'perfect',
      checked: 'every n below 10,000',
      text: 'A perfect number is the sum of its other divisors: 6 = 1 + 2 + 3 and 28 = 1 + 2 + 4 + 7 + 14. Below 10,000 there are only four: 6, 28, 496 and 8128.',
      check: () => range(1, 9999).filter(isPerfect).join(',') === '6,28,496,8128' &&
        divisors(6).slice(0, -1).reduce((s, d) => s + d, 0) === 6 && divisors(28).slice(0, -1).join('+') === '1+2+4+7+14',
    },
    {
      id: 'stars',
      checked: 'every n up to 150 and every step',
      text: 'Walk round the n points taking any fixed step s. You come back to the start after n ÷ gcd(n, s) corners, where gcd is the greatest common divisor, and the corners you visit are exactly those of the polygon for the divisor n ÷ gcd(n, s), in some order. So when s and n share no factor, the walk visits every point: with step 1 or n − 1 that is the plain n-cornered polygon (from 3 points up), and with any other such step (from 5 points up) it is a star, like the pentagram of 5 points with step 2 or the twelve-pointed star of 12 points with step 5.',
      check: () => range(1, 150).every((n) => range(1, n).every((st) => {
        const w = walk(n, st);
        const same = [...w].sort((a, b) => a - b).join(',') === [...polygon(n, n / gcd(n, st))].sort((a, b) => a - b).join(',');
        // a star: consecutive corners are not neighbours on the circle (the path jumps across)
        const isStar = w.length >= 5 && w.every((k, i) => { const nxt = w[(i + 1) % w.length], dd = Math.abs(nxt - k); return Math.min(dd, n - dd) > 1; });
        const coprime = gcd(n, st) === 1;
        return w.length === n / gcd(n, st) && same && (!coprime || new Set(w).size === n) &&
          (!coprime || n < 3 || ((st === 1 || st === n - 1) ? !isStar && w.length === n : isStar));
      })) && walk(5, 2).join(',') === '0,2,4,1,3' && walk(12, 5).length === 12,
    },
    {
      id: 'shared',
      checked: 'every pair of numbers up to 150, and 12 and 18',
      text: 'Two numbers share exactly the polygons of their common divisors, and the shared polygon with the most corners belongs to their greatest common divisor. The common divisors of 12 and 18 are 1, 2, 3 and 6, so they share a line, a triangle and a hexagon.',
      check: () => range(1, 150).every((a) => range(1, 150).every((b) => {
        const common = divisors(a).filter((d) => b % d === 0);
        return common.join(',') === divisors(gcd(a, b)).join(',') && common[common.length - 1] === gcd(a, b);
      })) && divisors(12).filter((d) => 18 % d === 0).join(',') === '1,2,3,6',
    },
    {
      id: 'euclid',
      checked: 'every pair of numbers up to 300, and 12 and 18',
      text: 'You can find the greatest common divisor without listing any divisors, by Euclid’s method: divide the larger number by the smaller, keep the remainder, and repeat with the smaller number and that remainder; when the remainder is 0, the last number you divided by is the answer. For 18 and 12: 18 = 1 × 12 + 6, then 12 = 2 × 6 + 0, so it is 6.',
      check: () => range(1, 300).every((a) => range(1, 300).every((b) => {
        const e = euclidSteps(a, b), brute = Math.max(...divisors(a).filter((d) => b % d === 0));
        return e.gcd === brute && e.steps.every((st) => st.a === st.q * st.b + st.r && st.r < st.b);
      })) && euclidSteps(18, 12).steps.map((x) => `${x.a} = ${x.q} × ${x.b} + ${x.r}`).join('; ') === '18 = 1 × 12 + 6; 12 = 2 × 6 + 0',
    },
    {
      id: 'many-primes',
      checked: 'the three counts exactly; and Euclid’s step for the first 10 primes',
      text: 'Primes thin out but never stop: there are 25 below 100, 168 below 1,000 and 1,229 below 10,000. Euclid showed why they never stop, about 2,300 years ago: multiply any list of primes together and add 1, and the result has a prime factor that is not on the list.',
      check: () => primesBelow(100).length === 25 && primesBelow(1000).length === 168 && primesBelow(10000).length === 1229 &&
        range(1, 10).every((k) => {
          const list = primesBelow(30).slice(0, k), product = list.reduce((a, b) => a * b, 1);
          const smallest = factorize(product + 1)[0][0];
          return !list.includes(smallest);
        }),
    },
    {
      id: 'octave',
      checked: 'every divisor up to 2,000',
      text: 'Each voice’s note comes from its divisor with the factors of 2 taken out; each factor of 2 lifts it one octave (twice the frequency), up to three octaves. So 3, 6 and 12 play the same note in three registers, and 1, 2, 4 and 8 are the root; 16, 32 and beyond stay with 8, three octaves up.',
      check: () => range(1, 2000).every((d) => (twos(d) >= MAX_OCTAVES
        ? Math.abs(voiceFrequency(2 * d) - voiceFrequency(d)) < 1e-9        // at the cap: no higher
        : Math.abs(voiceFrequency(2 * d) - 2 * voiceFrequency(d)) < 1e-9)) && // below it: one octave up
        [16, 32, 64].every((d) => Math.abs(voiceFrequency(d) - voiceFrequency(8)) < 1e-9) &&
        Math.abs(voiceFrequency(6) / voiceFrequency(3) - 2) < 1e-9 && Math.abs(voiceFrequency(12) / voiceFrequency(3) - 4) < 1e-9 &&
        [1, 2, 4, 8].every((d) => Math.abs(voiceFrequency(d) - ROOT_HZ * d) < 1e-9),
    },
  ];

  // what the picture and the sound mean: the page's "How to read it" box, checked like the claims
  const HOW = [
    {
      id: 'how-divisor',
      checked: 'every n up to 2,000 and every d up to n',
      text: 'A divisor of a number is a whole number that goes into it exactly, with nothing left over: 3 is a divisor of 12, because 12 things make 3 equal groups of 4, but 5 is not, because 12 things make 2 groups of 5 with 2 left over. Every number has 1 and itself as divisors.',
      check: () => range(1, 2000).every((n) => range(1, n).every((d) => (divisors(n).includes(d)) === (Number.isInteger(n / d) && d * (n / d) === n)) &&
        divisors(n)[0] === 1 && divisors(n)[divisors(n).length - 1] === n) &&
        12 === 3 * 4 && divisors(12).includes(3) && !divisors(12).includes(5) && 12 === 2 * 5 + 2,
    },
    {
      id: 'how-shape',
      checked: 'every n up to 300, every pair of divisors up to 300',
      text: `The circle holds as many evenly spaced points as the number itself (above ${MAX_POINTS} they merge into a plain ring). Each divisor other than 1 and the number itself draws its polygon in a colour that follows its note, so divisors that sound the same note share a colour: 2 draws a line across the middle, 3 a triangle, 4 a square, and so on.`,
      check: () => range(1, 300).every((n) => (n % 2 !== 0 || polygon(n, 2).length === 2 && polygon(n, 2)[1] === n / 2) &&
        (n % 3 !== 0 || polygon(n, 3).length === 3) && (n % 4 !== 0 || polygon(n, 4).length === 4)) &&
        // same colour exactly when the same note (the same odd part, octaves apart)
        range(1, 300).every((d) => range(d, 300).every((e) => (voiceHue(d) === voiceHue(e)) === (oddPart(d) === oddPart(e)))),
    },
    {
      id: 'how-sound',
      checked: 'every n up to 3,000',
      text: `Each divisor is also a voice. 1 is the low held root under everything. Every other divisor below the number ticks that many times, evenly, in one bar (3 ticks three times, 4 four times), so a number with many divisors is a dense polyrhythm. Divisors above ${MAX_TICKS} hum a soft held note instead of ticking, and the number itself is a quiet shimmer: the circle.`,
      check: () => range(1, 3000).every((n) => voices(n).every((v) =>
        v.d === 1 ? v.role === 'root' && v.hz === Math.min(...voices(n).map((x) => x.hz)) :
        v.d === n ? v.role === 'shimmer' :
        v.d <= MAX_TICKS ? v.role === 'ticks' && v.ticks === v.d : v.role === 'hum' && v.ticks === 0)),
    },
    {
      id: 'how-tuning',
      text: 'The notes are the overtones of the root, brought down into one octave: an odd divisor 3 sounds a fifth above the root (3 : 2), 5 a major third (5 : 4), 7 a seventh a little flatter than a piano’s (7 : 4), and 9 a whole tone (9 : 8). A number made only of 2s and 3s plays only notes from the chain of fifths (3, 9, 27, …); the primes 7, 11 and 13 themselves sound notes more than 30 cents (almost a third of a semitone) away from every piano key.',
      checked: 'the named intervals exactly; numbers up to 5,000 for the chain of fifths',
      check: () => {
        const r = (d) => voiceFrequency(d) / ROOT_HZ;
        const near = (a, b) => Math.abs(a - b) < 1e-9;
        return near(r(3), 3 / 2) && near(r(5), 5 / 4) && near(r(7), 7 / 4) && near(r(9), 9 / 8) &&
          7 / 4 < 2 ** (10 / 12) &&                                   // flatter than an equal-tempered minor seventh
          range(1, 999).filter((d) => d % 2).every((d) => r(d) >= 1 && r(d) < 2) &&  // every odd divisor folds into one octave
          // 2s and 3s only: every divisor's odd part is a power of 3
          range(1, 5000).filter((n) => factorize(n).every(([p]) => p <= 3)).every((n) => divisors(n).every((d) => /^1(?:0*)$/.test(oddPart(d).toString(3)))) &&
          // 7, 11, 13: more than 30 cents from the nearest equal-tempered note
          [7, 11, 13].every((p) => { const c = 1200 * Math.log2(r(p)); return Math.abs(c - 100 * Math.round(c / 100)) > 30; });
      },
    },
    {
      id: 'how-landscape',
      checked: 'every n up to 3,000',
      text: 'In the landscape below, each column is a number and its height is how many divisors it has. Primes are the low pink teeth: every number above 1 has at least two divisors, so only the column for 1 is lower. The gold columns are the highly composite numbers, each taller than every column before it; 2 is both, and is drawn gold.',
      check: () => tau(1) === 1 && range(2, 3000).every((m) => tau(m) >= 2 && (tau(m) === 2) === isPrime(m)) &&
        highlyComposite(3000).every((h) => range(1, h - 1).every((m) => tau(m) < tau(h))) &&
        isPrime(2) && highlyComposite(10).includes(2) && highlyComposite(3000).filter(isPrime).join(',') === '2',
    },
  ];

  const api = {
    divisors, tau, sigma, isPrime, factorize, tauFromFactors, factorText, gcd, lcm, isSquare, isPerfect,
    highlyComposite, primesBelow, walk, polygon, polygonCopies, voiceFrequency, voices, oddPart, twos, noteName, describeSound, voiceHue, MAX_POINTS, euclidSteps, MAX_COPIES, MAX_COPY_CORNERS, MAX_STEP,
    ROOT_HZ, MAX_OCTAVES, MAX_TICKS, CLAIMS, HOW,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Numbers = api;
})(typeof window !== 'undefined' ? window : globalThis);
