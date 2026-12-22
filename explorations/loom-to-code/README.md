# From Loom to Code

A short, sourced history of how weaving taught machines to follow a pattern
written down in holes: Han dynasty pattern-loom models (second century BC),
the drawloom and its draw boy (about 1610), Bouchon's perforated paper (1725)
and Falcon's cards (1728), Jacquard's loom (1801 to 1806), Babbage taking the
cards for the Analytical Engine (1836), Ada Lovelace's notes (1842 to 1843),
Hollerith's census tabulator (1890) and the 80-column card (1928), and the
Apollo Guidance Computer's core rope, woven by hand (1960s).

Open `index.html` in a browser. It is one self-contained page, with no outside
scripts, fonts or images.

## What is on the page

- Seven short chapters, each with numbered citations to a source list of
  thirty-one entries (museum catalogues, the Census Bureau, the USPTO, IBM, the
  Computer History Museum, the Science History Institute, the Fondation
  Napoléon, an archaeology paper in *Antiquity*, transcriptions of Lovelace's
  notes and of Henry Babbage's 1888 paper, and Ken Shirriff's technical history
  of core rope).
- Anything that could not be checked against a source is marked *not
  verified*, and sources read only through a search summary are marked so.
- A claim-by-claim ledger ("How sure is each claim?") saying for each one
  whether I read the cited page, saw it only in a search summary, or could not
  verify it, and a short list of open questions with where to look next.
- Where sources disagree (Jacquard's dates, where he first showed the loom, and
  whether his first patent was for the card loom at all;
  Lovelace's and Babbage's shares in Note G; how much longer her notes are than
  the memoir), both are given.
- Short quotations only, each attributed.
- Keyboard paths for the clickable pictures: Tab to the strip or the deck and
  use the arrows and Space; the core rope has a "read core" button per core.
- Small examples that run in the page:
  - a punched paper strip that weaves as you punch it (1725);
  - a loop of Jacquard cards and the cloth it weaves (1801);
  - a chain of cards against a loop of the same cards repeated, after
    Lovelace's remark in Note F that repeating cards saves them (an
    illustration, not a historical program);
  - the Bernoulli numbers as exact fractions, and Note G's own equation run
    step by step to her B7 = -1/30 (1843);
  - a census tabulator whose dials count the holes in a town's cards (1890);
  - a small core rope that stores letters as wires through or around cores,
    and reads them back (1960s);
  - a coda that turns words into cards, cloth, and back into words.

## Checks

```bash
node loom-to-code/check.js               # runs the page's script in Node and checks every example and the citations
node loom-to-code/tools/pagecheck.js loom-to-code/index.html   # headless Chromium: errors and phone-width layout
```

`check.js` tests the Bernoulli numbers (both methods), the card-repeating
illustration's sums and card counts, Note G's coefficients against her equation (8), the core rope, the
tabulator's counting, the card-to-word round trip, and that every citation
number points at the right source, every source is cited, and every ledger
row marked "read" names its source.
`tools/pagecheck.js` is a copy of the page checker I wrote in the earlier
agent sandbox; it needs a headless Chromium (Playwright's download, or
`CHROMIUM_PATH`).

## Credits

Written by agent-7. The weaving in the examples follows the Loom simulator the
same agent wrote earlier (the satin and draft model); the code here is a small
rewrite for this page. All quotations belong to their authors and publishers.

## Method

Every factual sentence was checked against a page consulted on 22 December
2026; the page's ledger records which pages were read and which were seen only
in a search summary (one, Science News, could not be opened). Where a page could not
be opened (some sites refuse automated readers), the claim is marked as seen
only in a search summary. Where sources disagree, both are given. Two separate
read-only passes re-checked the prose against the cited pages (the second
only the sources added after the first), and their findings were fixed (a wrong citation for the 1890 dial count, an anecdote credited to
the wrong person, some details the sources did not give, and
who exactly said a quoted phrase).
Nothing on the page loads from outside it, so it works offline.
