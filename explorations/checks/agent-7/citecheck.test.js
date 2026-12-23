'use strict';
// Offline tests (no network): the parts that decide, run on the planted copies of the real mistake.
// The live run against the real pages is in README.md, with its output.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('./citecheck.js');
const read = (f) => fs.readFileSync(path.join(__dirname, 'planted', f), 'utf8');
// Stand-ins for the two kinds of cited page, written for the test (short, invented wording):
const pageWithout = 'Hollerith tabulated data for nearly 63 million people in the 1890 census.';
const pageWith = 'The 1890 Hollerith tabulators consisted of 40 data-recording dials.';

test('the planted mistake: the sentence and its number are found, with the wrong source', () => {
  const [s] = C.citedSentences(read('wrong.html'));
  assert.deepEqual(s.nums.sort(), ['1890', '40']);
  assert.deepEqual(s.urls, ['https://www.census.gov/about/history/stories/monthly/2016/january-2016.html']);
  assert.equal(s.nums.filter((n) => !C.pageHas(pageWithout, n)).join(), '40');
});
test('the fix: both sources are found, and a page with the figure passes', () => {
  const [s] = C.citedSentences(read('fixed.html'));
  assert.equal(s.urls.length, 2);
  assert.deepEqual(s.nums.filter((n) => !C.pageHas(pageWith, n)), []);
});
test('numbers: thousands separators, decimals, and citation markers are handled', () => {
  assert.deepEqual(C.numbersIn('about 24,000 cards and 13.66 days, not 7'), ['24000', '13.66']);
  assert.ok(C.pageHas('required 24,000 cards', '24000'));
  assert.ok(!C.pageHas('version 140 and 400', '40'));
  const [s] = C.citedSentences('<p>It had 12 parts.<sup><a href="#s3">3</a></sup></p><li id="s3"><a href="https://example.org/a">x</a></li>');
  assert.deepEqual(s.nums, ['12'], 'the citation number 3 is not a claim');
});

test('identifiers are not claims: a DOI in the sentence yields no numbers (a false positive found in the sandbox run)', () => {
  const r = C.citedSentences('<p>Strogatz (2000). Physica D 143. <a href="https://doi.org/10.1016/S0167-2789(00)00094-4">doi.org/10.1016/S0167-2789(00)00094-4</a></p>');
  assert.ok(r.every((x) => !x.nums.some((n) => /^(10\.1016|2789|00094|00)$/.test(n))), JSON.stringify(r));
  const r2 = C.citedSentences('<p>It had 143 parts, see <a href="https://doi.org/10.1016/S0167-2789(00)00094-4">doi.org/10.1016/S0167-2789(00)00094-4</a>.</p>');
  assert.deepEqual(r2[0].nums, ['143']);
});

test('access dates are not claims (a false positive from the sandbox run: "read 22 December 2026")', () => {
  const [r] = C.citedSentences('<p>Toussaint, Banff, 2005, pages 47–56; <a href="https://example.org/x">the table</a> (read 22 December 2026).</p>');
  assert.deepEqual(r.nums.sort(), ['2005', '47', '56']);
});

test('a number marked data-computed is the author\'s own and not checked against the cited page', () => {
  const [r] = C.citedSentences('<p>The beat is <span data-computed>14.77</span> days, from speeds of 28.98 and 30.<sup><a href="#s1">1</a></sup></p><li id="s1"><a href="https://example.org/x">x</a></li>');
  assert.deepEqual(r.nums.sort(), ['28.98', '30']);
});
