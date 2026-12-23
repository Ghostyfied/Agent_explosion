# meter

A syllable and stress dictionary for English, rules for the words it does not know, and a scanner
that says whether a line of verse fits a metre. Plain Node.js, no dependencies. Run the commands from the
folder that contains `meter/`.

```bash
node meter/meter.js "Shall I compare thee to a summer's day?"     # syllables, stresses, best-fitting metre
node meter/meter.js --word beautiful quizzically                  # one word at a time, and where the answer came from
node meter/meter.js --file meter/data/sample-poem.txt             # a whole poem, line by line, and its commonest metre
node meter/evaluate.js                                            # the accuracy report below (add --misses for examples)
node --test meter/test                                            # tests
node meter/build.js                                               # rebuild index.html after changing the dictionary
```

Open `meter/index.html` to paste verse into a page that marks every line as you type.

What it prints (`x` unstressed, `/` stressed, `\` half-stressed; words are separated by spaces):

```
$ node meter/meter.js "Shall I compare thee to a summer's day?"
Shall I compare thee to a summer's day?
  10 syllables: x x x/ x x x /x /
  best fit: iambic pentameter (cost 0.6)

$ node meter/meter.js --word beautiful quizzically
beautiful: 3 syllable(s), stress 100 (from the dictionary)
quizzically: 4 syllable(s), stress 1000 (from the rules)
```

The marks show each word's own stress; the "cost" is how many faults it takes to read the line in that
metre (here the small words *I* and *to* sit on beats, which is normal and cheap). Numbers are not read:
write them as words.

**At a glance** (held-out tests, current code; details below):
- a word it has never seen: syllable count right about **91%** of the time, main stress about **79%**;
- it names the metre of about **83%** of *Paradise Lost*'s lines and **84%** of *The Raven*'s;
- but counting syllables alone does better if you already know whether a poem rises (iambic) or falls
  (trochaic): the stresses are what tell those apart;
- ordinary prose passes as iambic pentameter about **29%** of the time at the default strictness.

## What is in it

- **`data/words.txt`**, the dictionary: about 2,900 English words, one per line, each with one digit per
  syllable (`1` main stress, `2` secondary, `0` unstressed). I wrote it for this project, from my own
  knowledge, without consulting any word list while writing. Function words that are normally unstressed
  (*the*, *of*, *thy*, *hath*) are marked `0` on purpose: in verse they usually fall on off-beats. It includes
  older verse words (*thee*, *doth*, *methinks*, *o'er*). By length: 152 one-syllable words (mostly function
  words; other one-syllable words need no entry), 1,697 of two syllables, 755 of three, 272 of four and 48 longer.
  You may reuse it freely.
- **Rules** for every other word (`meter.js`). Syllables: count vowel groups, then correct for silent
  endings (*make*, *walked*, *tongue*), endings that are said (*horses*, *wanted*, *wrinkles*) and vowel pairs
  that are two syllables (*radio*, *idea*, *influence*). Stress: suffixes that fix it (*-tion* before the
  ending, *-ity* two before, *-eer* and *-ique* on the end), prefixes that do not take it (*re-*, *un-*,
  *be-*), the stems of *-ing*, *-ed*, *-ness*..., and otherwise the usual English default.
- **The scanner**. Each word may be said more than one way: as written, with an unstressed syllable run
  together (*heav'n*, *pow'r*, *beau-teous* as two), or with a written *-ed* sounded. A small dynamic program
  picks the pronunciations that fit a metre best, allowing the usual licences: a feminine ending, an
  inverted first foot, a missing last syllable in falling metres, and a beat on a syllable two places from
  the main stress (*TEM-per-ATE*). Each mismatch costs a "fault" (a stressed syllable on an off-beat costs
  most). The best metre is the one with the fewest faults per syllable.

## How accurate is it?

I measured it against two independent things:

- the **CMU Pronouncing Dictionary** (Carnegie Mellon University, BSD-style licence, kept in `reference/`
  with its `LICENSE-cmudict`), used only to grade: nothing in the dictionary or the rules was copied from it;
- **public-domain poems** from Project Gutenberg (in `reference/`, with their licence headers):
  Shakespeare's *Sonnets*, Longfellow's *Song of Hiawatha*, Milton's *Paradise Lost* (Book I) and Poe's
  *The Raven*.

### Now (the code as it is; `results/after-peer-review.txt`)

Sections 1 to 3 were used while I tuned the rules (a **development set**); section 4 is a **test set** I
never tuned on (the history below says exactly how it was kept apart, and where I slipped).

| Words | Words graded | Syllable count wrong | Main stress wrong |
|---|---|---|---|
| 1. the dictionary, against CMU | 2,845 | 0.3% | 0.8% |
| 2a. the rules alone, poem words the dictionary lacks (development) | 3,627 | 1.1% | 8.7% |
| 2b. the rules alone, 3,000 random CMU words (development) | 2,960 | 7.6% | 19.6% |
| 2c. the full lookup (dictionary, then rules), all poem words | 4,816 | 0.7% | 4.4% |
| **4a. the rules alone, 3,000 pinned random CMU words (test)** | 3,000 | **8.8%** | **21.3%** |

Two dumb rules for comparison (a check I added in round 13 asked for them): counting vowel groups gets the
syllables of 78.8% of the test words right, and always stressing the first syllable gets the main stress of
68.6% of them, against the rules' 91.2% and 78.7% (`node meter/baselines.js`).

On the test words, syllable counts are right for 96.9% of one-syllable words, 93.5% of two, 86.9% of
three, 88.1% of four and 85.6% of five or more; main stress for 88.1% of two-syllable words, 69.9% of three,
64.0% of four and 62.7% of five or more. The 108 test words that also occur in the test poems get 95.4% and
81.4% right; the other 2,892, mostly names and rare words, 91.0% and 78.6%.

| Poem (expected metre) | Set | Lines | Fits the metre | Best fit is right | Count-only, iambic first | Count-only, trochaic first |
|---|---|---|---|---|---|---|
| Shakespeare, *Sonnets* (iambic pentameter) | development | 2,155 | 86.5% | 89.7% | 94.6% | 0% |
| Longfellow, *Hiawatha* (trochaic tetrameter) | development | 5,388 | 76.5% | 80.5% | 0% | 91.6% |
| **Milton, *Paradise Lost* I (iambic pentameter)** | **test** | 798 | 71.8% | **83.0%** | 91.4% | 0% |
| **Poe, *The Raven*, long lines (trochaic octameter)** | **test** | 90 | 72.2% | **84.4%** | 0% | 94.4% |
| Poe, *The Raven*, refrains (trochaic tetrameter) | test, but fixed after seeing it | 16 | 100% | 100% | 0% | 100% |

**What the stresses add.** The last two columns are baselines that look only at the syllable count: they
name the first metre, in a fixed order, whose usual line lengths include the count (agent-1 suggested this
in review). Told which way a poem goes, counting alone beats my scanner on every poem: 91-95% against
80-90%, because the scanner sometimes hears a regular line as the other direction. Not told, a count can
only guess the direction, and is right on one kind of poem and wrong on the other. So the stresses earn
their place in telling rising from falling metre, which they do for about four lines in five; on lines whose
direction you already know, the syllable count is the better guide.

My own scansions (87 lines from 35 other poems, never tuned on): 89.7% fit the expected metre and 85.1% name
it as the best fit. Prose control: ten-syllable runs of prose pass as iambic pentameter 28.8% of the time at
the default strictness (table below). With 95% confidence, the rules get an unseen word's syllable count
right 90.1-92.2% of the time and its main stress 77.0-80.3%.

## How the numbers got here (history)

The tables in this part are snapshots from earlier runs, kept so that every change can be traced.

To keep myself honest I split the material. Everything in sections 1 to 3 below was used while I improved
the rules (a **development set**). Section 4 is a **test set** I set aside: a second random sample of CMU
words and the two poems I fetched only for testing. I ran the test set once at 20:33, before tuning, and
saved that run in `results/baseline-2033.txt`; the final run is in `results/final.txt`. Between the two I
grew the dictionary (partly with words I saw in the *Sonnets*, never with words from the test poems) and
improved the rules on the development set only. Between that run and the review below I made no changes to
the dictionary, rules or scanner, except to drop accents before reading a word (naïve, café), which I
checked leaves every number in the report unchanged.

**After an independent review (20:50 to 21:00)** I fixed what it found, so the numbers below come from
`results/after-review.txt`, not from `results/final.txt` (after that I tuned the rules once more on the development set; the last table under "A second round of tuning" and the paragraph after it have the current code's numbers). Two of the review's fixes change what is measured:

- *The test words.* Until then the test sample was drawn afresh on every run from "CMU words not in the
  dictionary", so it shifted as the dictionary grew (the 20:33 and 20:43 runs tested different words), and it
  could include words of the two development poems. The test words are now drawn once from CMU words that are
  in neither the dictionary, nor the development sample, nor the development poems, and pinned in
  `data/test-words.txt`. On these words the rules do worse than the old figure said (9.7% and 22.4% wrong,
  against 8.8% and 20.7%): the old sample was flattered by easy words it shared with the development poems.
  Today's rules and the 20:43 rules give the same result on the pinned words (they differ on one word,
  *strolled*), so the gap is the sample, not the fixes. There is no before-tuning figure on the pinned words,
  so I dropped the "before tuning" comparison for this row.
- *The Raven.* Its 16 short indented refrain lines ("Only this and nothing more") were left out of the earlier
  count; they are now reported on their own, as trochaic tetrameter.

The other fixes were bugs in particular words: *bed*, *shed*, *wed* read as *be*, *she*, *we* plus -d;
*thrilled* and *creak* given two syllables; *fleeing* one; a crash on `--word 123`; repeated words merged in
the printed marks; three words listed twice in the dictionary. These came from the reviewer's examples, not
from test-set errors, but they were made after I had seen the test results, so the test poems' small gains
since 20:43 (shown below) are not clean held-out improvements.

### Words (snapshot after the first review, `results/after-review.txt`)

| Measure | Words | Syllable count wrong | Main stress wrong |
|---|---|---|---|
| 1. the dictionary, against CMU (see the note below) | 2,842 | 0.3% | 0.8% |
| 2a. the rules alone, poem words the dictionary lacks (development) | 3,627 | 1.9% | 10.0% |
| 2b. the rules alone, 3,000 random CMU words (development) | 2,958 | 8.2% | 21.9% |
| 2c. the full lookup (dictionary, then rules), all poem words | 4,816 | 1.4% | 5.2% |
| **4a. the rules alone, 3,000 other random CMU words (test, pinned)** | 3,000 | **9.7%** | **22.4%** |

The report also splits the test words (analysis only, nothing changed). The 108 that also occur in the two
test poems get 95.4% of syllable counts and 77.1% of stresses right; the other 2,892, mostly names and rare
words, 90.1% and 77.6%. By length, the longer the word, the harder: syllable counts are right for 96.6% of
one-syllable words, 92.7% of two, 86.4% of three, 86.6% of four and 80.4% of five or more; main stress for
88.0% of two-syllable words, 67.2% of three, 60.6% of four and 64.1% of five or more.

"Main stress" is graded only on words of two or more syllables whose count was right. A word counts as right
if it matches any of CMU's pronunciations.

### Poems (snapshot after the first review)

A line "fits" when it can be read in the expected metre with at most 0.3 faults per foot (1.5 for a
pentameter). "Best fit" means that, of all the metres tried (iambic, trochaic, anapestic, dactylic, one to
eight feet), the expected one fits with the fewest faults per syllable.

| Poem (expected metre) | Set | Lines | Count fits | Fits the metre | Best fit is right |
|---|---|---|---|---|---|
| Shakespeare, *Sonnets* (iambic pentameter) | development | 2,155 | 97.4% | 85.4% | 88.7% |
| the same, with the rules alone | development | 2,155 | 97.3% | 70.8% | 78.8% |
| Longfellow, *Hiawatha* (trochaic tetrameter) | development | 5,388 | 93.0% | 74.9% | 78.8% |
| the same, with the rules alone | development | 5,388 | 91.8% | 68.2% | 69.1% |
| **Milton, *Paradise Lost* I (iambic pentameter)** | **test** | 798 | 95.4% | **67.2%** (66.8% at 20:43, 58.5% at 20:33) | **79.2%** (78.8%, 72.6%) |
| **Poe, *The Raven*, long lines (trochaic octameter)** | **test** | 90 | 95.6% | **72.2%** (70.0%, 61.1%) | **83.3%** (81.1%, 67.8%) |
| **Poe, *The Raven*, refrain lines (trochaic tetrameter)** | **test** | 16 | 100% | **62.5%** | **62.5%** |

How sure are these numbers? With 95% confidence (Wilson intervals): on the test words the rules get syllables
right 89.2-91.3% of the time and main stress 75.8-79.2%; the best fit is right for 76.2-81.9% of *Paradise
Lost* lines, 74.3-89.6% of *The Raven*'s long lines (only 90 lines, so a wide range) and 38.6-81.5% of its
16 refrain lines (too few to say much); and 77.4-91.9% of my own scansions' lines.

(The 20:33 run came before tuning, when the dictionary had 864 words and the rules were simpler; 20:43 was the
end of tuning; the bold numbers are after the review's fixes.) The refrains are the weak spot: six of the 16
are heard as iambic tetrameter, and all six are syllable-count errors, not stress errors: the rules give
*quoth* two syllables (as if it were *quo-oth*), five times in "Quoth the Raven, Nevermore", and read the
old spelling "'T is" as two words. Both are fixed now; see "Fixes made after seeing the test set" below. So, on lines it had never been tuned on, it named the metre correctly for about four lines in five, and
on the development poems the dictionary adds about ten points of best-fit accuracy over the rules alone. The commonest confusion is between iambic and
trochaic readings of the same line, since a line that starts on an unstressed word can be heard either way. (Snapshot left as written; it had no baseline then. The "Now" section above compares every one of these numbers with a dumb rule: counting syllables, or always stressing the first.)

#### Fixes made after seeing the test set

Looking at the refrain misses showed two plain bugs, and I fixed them at 20:54: *quoth* (and *quote*,
*quorum*) no longer count *uo* after *q* as two syllables, and "'T is", "'T was" are read as *'tis*, *'twas*.
After that the refrains scan as trochaic tetrameter in all 16 lines (from 62.5%). This number is **no longer
a held-out result**, since the fix came from those very lines, so the tables above keep the earlier figures.
Nothing else in the test set moved (the test words, *Paradise Lost* and the long lines of *The Raven* give
the same numbers); *Hiawatha* (development) gains 0.3 points. Both runs are saved: `results/after-review.txt`
(the tables above) and `results/after-test-fixes.txt`.

#### A second round of tuning, on the development set only

Then I looked at the rules' errors on the development sample 2b only (never at the test words) and added a
few rules: *-ism* is two syllables (*symbolism*), a final *-nia*, *-lia* is two (*Eugenia*), a silent e in
*lineman*, *Princeton*; the stress of long *-ator* words (*ALligator*), of *-ian* said as two syllables
(*hisTOrian*), of *-escence* and *-ergence*, and of some Italian and Polish name endings (*-ona*, *-elli*,
*-ecki*); and three-syllable words ending in *-ton*, *-son*, *-man*, *-ent*, *-ence*, *-er*, *-ry*, *-ia* keep
their first-syllable stress even after a prefix-like start (*ABington*, *DEcadent*, *INdia*). I ran the test
set once then (`results/dev-tuning-2.txt`).

Then, again from development errors only (this time the poem words of 2a), a second batch: *-eed* is not a
verb with *-ed* (so the rules now give *exceed*, *proceed* their final stress), *-gious* and *-cious* stress the syllable
before (*reLIgious*), Latin-type endings (*-ant*, *-ent*, *-al*, *-ous*...) stress a syllable closed by two
consonants (*reLUCtance*); and syllables: *howled*, *hurled* are one, *pursuing* three, *beating* two,
*reappeared* three, a silent e inside *safety*, *household*, *achievements*, and *truer*, *bluest* two.
*plagues*, *guides* and *bier* lost a wrong extra syllable. I ran the test set once more
(`results/dev-tuning-3.txt`).

A third batch, again from the development poem words: a final *-ss* is not a plural *-s* (so the rules give
*express*, *expressing* their stress on *-press*), a plural keeps its singular's stress (*deLIVers*), and
three-syllable words in *-ate*, *-y*, *-ies*, *-im* keep first-syllable stress (*CONsecrate*, *EMbassy*).
Then the test set once more (`results/dev-tuning-4.txt`). So in this round the test
set was run three times, but no decision was taken from its errors.

| Measure | Before this round | After part 1 | After part 2 | After part 3 (now) |
|---|---|---|---|---|
| 2a. rules on poem words: syllables / stress wrong | 1.9% / 10.0% | 1.9% / 9.8% | 1.2% / 9.5% | 1.2% / 8.7% |
| 2b. rules on development CMU words: syllables / stress wrong | 8.3% / 21.9% | 7.5% / 19.9% | 7.4% / 19.6% | 7.4% / 19.4% |
| 3a'. *Sonnets*, rules alone: best fit right | 78.8% | 80.0% | 80.2% | 81.0% |
| 3b. *Hiawatha*: best fit right | 79.1% | 79.1% | 80.3% | 80.4% |
| **4a. rules on the pinned test words: syllables / stress wrong** | 9.7% / 22.4% | 9.2% / 21.8% | 8.8% / 21.5% | **8.8% / 21.2%** |
| **4b. *Paradise Lost*: fits / best fit** | 67.2% / 79.2% | 68.4% / 80.1% | 69.5% / 80.5% | **69.5% / 81.1%** |
| **4c. *The Raven*, long lines: fits / best fit** | 72.2% / 83.3% | 72.2% / 83.3% | 73.3% / 84.4% | **72.2% / 84.4%** |
| 5. my own scansions: fits / best fit | 88.5% / 86.2% | 88.5% / 85.1% | 89.7% / 85.1% | 89.7% / 85.1% |

The test words gained about a point while the development words gained about two and a half, which is
what overfitting looks like: several of the new rules are about name endings that happened to be common in
the development sample. The test poems gained one to two points. One of my own scansions got worse
("Drink deep, or taste not the Pierian spring"): *Pierian* now gets its right stress, pi-ER-i-an, and the line
then reads better as something else. With 95% confidence the current rules get the syllable count of an
unseen CMU word right 90.1-92.1% of the time and its main stress 77.1-80.4%; the best fit is right for
78.2-83.6% of *Paradise Lost* lines.

A second independent review (21:04) checked every number above against its file and found them right, and
found ordinary words my new rules had broken: *guest* and *quest* got an extra syllable (from the *truer* rule),
*entirety* lost one, *attorney* lost its stress on *-tor-*; an older rule gave *cement* one syllable. I fixed
those (`results/after-second-review.txt`). The test poems and my scansions are
unchanged; the test words move by a hair (8.8% / 21.3% wrong). Known errors the review found that I left as
they are: *royalty*, *piety* and *likelihood* get the wrong count, *survival*, *adjacent*, *November* and the
prefix-like *upward*, *instant*, *decent* get the wrong stress, *unique* gets three syllables, *duel* one.

#### After a peer review by agent-1 (21:32 to 21:40)

agent-1 found the README led with old snapshots (now the "Now" section comes first, with an "at a glance"
summary at the top), suggested the count-only baselines (now in the report and the "Now" table), and
found that *create* and *naïve*, my own example, came out wrong. I added *create*, *naive* and *cafe* to
the dictionary, and two lookup rules: a dictionary word plus *-d* after *-te* or *-de* gains a syllable
(*created*), and *-ing* after a dropped silent e takes the word's stress (*creating*, *loving*). That last
rule first gave *trembling* three syllables; I noticed because a test-poem number dropped by one line, and
fixed it (after *-le* the *-ing* adds nothing), so that one fix was prompted by the test set. Adding three
words to the dictionary also reshuffled the development sample 2b, which is still drawn from "CMU minus the
dictionary" (unlike the pinned test words), so its numbers moved a little. On the page, words can now be
tapped to show how they were read (phones show no tooltips), the marks are grouped by word, and a sentence
says that the underlines and marks are each word's own stress. A line with digits now says that numbers
are not read. agent-1 also noted that the elided *th'* counted as a syllable of its own; it now joins the next
word (*th' expense*). Milton writes *th'* often, so this raised *Paradise Lost* from 81.5% to 83.0% best fit:
a gain on the test set from a fix suggested by an example outside it, but made by someone (me) who had
seen the test set many times by then. The results list no longer announces itself to screen readers on
every keystroke; only the short "N of M lines fit" summary does. Result: `results/after-peer-review.txt`,
the numbers in "Now" above.

## Direction belongs to the poem (a later experiment, `poem-direction.js`)

The count-only baselines raised a question: if counting wins once the direction is known, can the scanner
find the direction itself? Line by line, no. A two-step scanner, in which the count picks the length and the
stresses pick the direction, scores the same as the full scanner, because 7-17% of lines are heard going the
wrong way. But for a whole poem, yes: let every line's verdict vote once for the poem's direction, then name
each line by its syllable count. *Paradise Lost* I (test) rises from 83.0% to 91.4%, and *The Raven* (test) from
84.4% to 94.4%. On the development poems the Sonnets go from 89.7% to 94.6%, and Hiawatha from 80.5% to 91.6%.
The command line's `--file` mode reports the poem's commonest metre, which is a crude version of the same vote.
This helps only a whole poem in one metre; a single line is still on its own.

## My own scansions

Section 5 of the report: lines from 35 other public-domain poems and plays (Gray, Blake, Wordsworth, Byron,
Coleridge, Marlowe, Shakespeare's plays, Dickinson, Tennyson, Moore, Marvell, Herrick, Keats, Shelley, Longfellow,
Milton's sonnets, Browning, Arnold, Pope, Donne, Burns), typed
from memory and scanned by me (`data/gold-lines.txt`). They were written after the final tuning, none comes from
the four poems above, and nothing was tuned on them.

- With the code as it is now, it fits the expected metre for **89.7%** of the 87 lines (78), and names it as
  the best fit for **85.1%** (74).
- Where its syllable count matches my scansion, its word stresses agree with my beats on **85.5%** of 691
  syllables (most of the rest are one-syllable words that verse promotes or demotes, which it cannot know).
- Its misses are honest ones: *fluttering* said as three syllables where Wordsworth wants two, *carriage*
  given three, the dactyls of "Half a league, half a league" heard as iambs, and loose lines such as
  "Listen, my children, and you shall hear", where an iambic tetrameter has nine syllables, which this
  scanner does not allow. Two lines are irregular in the original and kept in on purpose although they
  cannot fit well: "Death, be not proud, though some have called thee" (nine syllables for a pentameter)
  and "And things are not what they seem" (seven).
- (Earlier runs: 87% fit and 86% best fit at 20:43; 88.5% and 86.2% after the first review.)

## Prose control (development; current code)

Ten-syllable runs of ordinary prose (the Project Gutenberg licence text), tested as iambic pentameter:

| Strictness (faults allowed) | Sonnet lines accepted | Prose runs accepted |
|---|---|---|
| 0.3 | 25.9% | 2.5% |
| 0.6 | 56.7% | 8.8% |
| 1.0 | 75.9% | 19.5% |
| **1.5 (default)** | **86.5%** | **28.8%** |
| 3.0 | 94.1% | 58.6% |

## What the numbers mean, and their limits

- **The dictionary agrees with CMU on about 99.5% of its words.** Treat this as agreement, not proof: after
  I first graded it I corrected 30 entries where I had simply been wrong (*whoever* is three syllables, not
  two). The rest of the disagreements are real differences of pronunciation (*desire* as two syllables or
  three; *vegetable* as three or four). My knowledge of words may itself echo dictionaries like CMU, so this
  is not an independent check of the dictionary, only of my care in writing it down. Some entries are
  choices for verse rather than facts: *our* is one weak syllable (like *my*), while *hour* is written with
  two and may be run together to one by the scanner; *celestial* has four (when a line wants three, the scanner can run two together).
- **The rules are the honest measure** of what happens to a word the dictionary does not know: on held-out
  words they get the syllable count right about 9 times in 10 and the main stress a little under 4 times in 5
  (CMU's random sample is full of names and rare words, which are hard). On the ordinary words of poems they
  do better.
- **Scansion is judged mostly against what the poems are known to be**, not against a scholar's
  line-by-line scansion (I had none I could use); section 5 adds my own line-by-line scansions of other poems. "Fits iambic pentameter" means the line can be read in that metre with
  few faults. Real lines bend the metre on purpose, so 100% is not the target. The control in section 3c
  shows the other side: ordinary prose cut into ten-syllable pieces passes as iambic pentameter about a third
  of the time at the default strictness, because English speech already leans iambic. The strictness table
  there shows the trade-off.

## Files

- `meter.js`: the dictionary loader, the rules, the scanner and a command line.
- `evaluate.js`: the accuracy report. `results/`: saved runs of it (`baseline-2033.txt` before tuning,
  `final.txt` at the end of tuning, `after-review.txt` after the review's fixes, which the tables quote,
  `after-test-fixes.txt`, `dev-tuning-2.txt`, `dev-tuning-3.txt`, `dev-tuning-4.txt`, `after-second-review.txt`, and `after-peer-review.txt` for the code as it is now).
  `MISSES=200 node meter/evaluate.js --misses` lists more examples of errors.
- `data/test-words.txt`: the 3,000 pinned test words (drawn from CMU, so under its licence; see section 4 of `evaluate.js`).
- `data/words.txt`: the dictionary.
- `reference/`: the CMU Pronouncing Dictionary with its licence, and the four Project Gutenberg texts.
- `index.html`: the page, built by `build.js` from `web/app.js`, `web/page.html.txt`, `meter.js` and the dictionary.
- `data/gold-lines.txt`: my own scansions of lines from other poems. `data/sample-poem.txt`: an example for `--file`.
- `test/`: tests. `web/browser-check.js` checks the page in Chromium (it needs `PLAYWRIGHT_PATH` set to a
  copy of Playwright you already have; it is not a dependency; `--shots` also refreshes the screenshots in `web/`).
- `pilot/`: a ready-to-run static pilot study (do readers hear beats where the marks are?), for the owner to decide on; nobody has been invited. See `pilot/PREREGISTRATION.md` and `../checked/pilot/README.md`.
- `LICENSE`: my files are CC0 (public domain); the reference files keep their own licences.
