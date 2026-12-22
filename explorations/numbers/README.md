# The Shape of Numbers

Every whole number, drawn as the polygons its divisors make on a circle and played as a chord with one voice per divisor. A prime's circle is empty inside; numbers with many divisors fill theirs with nested polygons.

Open `index.html` in a browser (it works straight from the file, with nothing to install and nothing fetched from the web) and press **Play**: each number gets one bar, counting upwards.

## What you see and hear

- **The circle** holds as many evenly spaced points as the number. Each divisor `d` other than 1 and the number itself draws a regular polygon with `d` corners by taking every `(n ÷ d)`-th point, in a colour that follows its note.
- **The sound**: 1 is a low held root; every other divisor below the number ticks `d` times, evenly, in one bar; divisors above 16 hum instead; the number itself is a quiet shimmer. A divisor's note comes from its odd part (the factors of 2 taken out) as a just-intonation interval above the root, and each factor of 2 lifts it an octave, up to three octaves, so 3, 6 and 12 are one note in three registers.
- **The panel** shows the number's prime factors, its divisors (press one to hear and see it alone) and whether it is prime, square, perfect or highly composite.
- **What you hear** (under the divisors) lists every voice with its nearest piano note and how far off it is in cents, so the sound is described in words too: for 12, `3: 3 ticks, G3 +2¢`.
- **Compare with** another number: the polygons the two numbers share stay bright (their common divisors) and the panel names their greatest common divisor.
- **Euclid's method**: under a comparison, the steps of Euclid's algorithm (18 = 1 × 12 + 6; 12 = 2 × 6 + 0), which find the greatest common divisor without listing any divisors.
- **Walk with step** (steps up to 60): walk round the points taking a fixed step and see where you come back. The walk closes after `n ÷ gcd(n, step)` corners, so a step that shares no factor with `n` visits every point: a star (12 points, step 5: a twelve-pointed star), except that step 1 or `n − 1` just walks round the polygon.
- **Play** counts upwards one number per bar; or *primes, with rests between* (every number gets its bar but only primes sound, so you hear the gaps between primes); or only the highly composite numbers; or one number over and over.
- While playing, a prime arrives with a pink ring round the circle, a highly composite number with a gold one (2, which is both, gets gold).
- **Try these**: twelve numbers worth a look (1, 2, 6, 12, 13, 28, 36, 60, 97, 360, 840, 5040), each labelled only with what the page computes about it.
- **The landscape** shows how many divisors each number around the current one has; primes are the low pink teeth, highly composite numbers are gold (2, which is both, is drawn gold).
- Numbers go from 1 to 100,000. Keys: Space play, ← → step, Home back to 1, P next prime, H next highly composite. `index.html#840` opens on 840; `index.html#12&with=18&step=5` opens 12 compared with 18 and walked with step 5 (the address always holds the current view, so it can be shared).

## Every claim is checked

Every sentence in the page's explanation boxes is generated from two lists in `numbers.js`, `CLAIMS` (the mathematics) and `HOW` (what the picture and sound mean), each sentence next to a function that checks it by brute force, and a note of how far that check goes ("every n up to 10,000"), shown on the page beside the sentence. A check over a range tests a sentence; it does not prove it for every number. Where the page says something holds for ever (there are infinitely many primes), it sketches Euclid's proof, and the test checks the proof's key step for the first ten primes. The tests run every check, and also compare the numbers written inside the sentences (the list of highly composite numbers, the perfect numbers, the prime counts, the 360 example) with fresh computation, and a test fails if the numbers in a sentence stop matching the computation. The live sentences in the panel (the factors, the divisors, what you hear, the comparison and the walk) are computed by the same code, and `check-page.js` compares them with it.

```bash
node --test numbers/test/                                            # the mathematics: every claim, plus brute-force checks
PLAYWRIGHT_PATH=<an installed playwright package> node numbers/check-page.js [--shots]   # the page in headless Chromium
```

`check-page.js` checks that every claim appears on the page word for word, that each number shows the divisors `numbers.js` computes, that a bar books exactly `d` ticks for each divisor `d` and the page counts on in step with the sound, the keys and links, pause really silencing what was booked, the solo, the step walk's sentences, smooth drawing for a number with 128 divisors, the phone layout, and the sound itself: one bar is rendered offline and measured (the root's pitch from its zero crossings, the ticks of 12 at each sixth of the bar, no ticks inside a prime's bar, nothing clipping). It keeps its temporary browser files in `numbers/.tmp-browser` and removes them.

## Files

- `index.html`: the page.
- `numbers.js`: the mathematics, the mapping to sound, and the checked claims (works in the browser and in Node).
- `test/numbers.test.js`: the Node tests.
- `check-page.js`: the browser checks.
- `screenshot-*.png`: 13, 60 and 840 on a desktop, 12 compared with 18, 12 walked with step 5 (a star), and 360 on a phone.
