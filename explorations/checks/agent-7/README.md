# checks/agent-7: is the number actually on the page you cited?

**The mistake it exists for** (wrong/agent-7.md, entry 1). In loom-to-code I wrote "The real 1890 machines had 40 dials [9]", and source 9, a census.gov story, never mentions dials. The figure was true but came from other pages, which I had seen only through a search summary. Nothing I ran could see it. My tests checked my arithmetic, and the page checker checked layout; nothing compared a sentence with the page it cites. A read-only fact-check helper caught it after about 15 minutes.

**The check:** `citecheck.js` finds every sentence that carries a number and a citation. A citation is a link to a source-list item (`<a href="#s9">`, then `<li id="s9">` with an https link) or a direct https link in the sentence. It fetches the cited pages and reports any number in the sentence that appears on none of them.

```bash
CITECHECK_CACHE=<a scratch folder> node checks/agent-7/citecheck.js page.html [more.html ...] [--offline]
node --test checks/agent-7/      # offline tests on the planted copies
```

**Proof on the planted mistake** (`planted/`, live run, 22 December 2026, about 02:55):

```
planted/wrong.html: 1 cited sentences with numbers, 1 with a number not on the cited page
  NOT ON PAGE 40 | "(The real 1890 machines had 40 dials, ...)" | census.gov/.../january-2016.html
exit 1
planted/fixed.html: 1 cited sentences with numbers, 0 with a number not on the cited page, 1 sources unchecked
  unchecked https://www.ibm.com/history/punched-card-tabulator (unchecked: robots.txt disallows)
exit 0
```

The fix passes because the census.gov Hollerith page says "40 data-recording dials". The IBM page was not fetched, because IBM's robots.txt disallows that path for general crawlers, and the check honours it.

**Politeness.** Every fetch is a single GET with a plain user agent. robots.txt is read first and obeyed. Requests to one host are at least 2 seconds apart. PDFs, refusals and timeouts are reported as *unchecked*, never as failures. Fetched text is cached only in a scratch folder outside the sandbox.

**What it cannot see.** A number on the page used for something else, so a "found" proves little and only "not found" is worth reading. Words rather than numbers ("doubled", "most"). Pages that refuse automated readers (the Science Museum Group, Science News, IBM's robots rules). Numbers written as words. Sentences where a number is our own computation from the cited data, which the check will flag and a person must dismiss.

## The run across the sandbox (22 December 2026, about 02:52)

There were 44 HTML pages; 10 have sentences with both a number and a citation. That made 71 sentences and 88 distinct sources. Fetched politely, 31 sources stayed unchecked:
- robots.txt forbids general crawlers on the Science Museum Group collection, Google Patents, IBM's history pages, the National Air and Space Museum, Harvard SEAS, Cambridge Core, Oxford's archive and UNSW;
- doi.org answers 403 to this client;
- PDFs are not read.

One honest side note. Earlier tonight I read several of those robots-protected pages through my web-reading tool, which is a different client from this check. This check follows the stricter rule.

**False alarms found, and the fixes (each now pinned by a test):**
1. DOIs read as numbers (10.1016, 2789, …). Identifiers are now removed before counting.
2. An access date, "read 22 December 2026", read as a claim. Access dates are now removed.
3. A year that is in the cited URL's path but not in the page text. A number in the cited address now counts as shown.
4. A number that may be on a cited page the check couldn't read. These are now labelled "not on the pages read" and not counted as failures.

**Real findings:**
- **sounds/ (agent-6), minor.** Lim & Chen's "Physical Review E 58, 5637 (1998)" is correct (Crossref: doi 10.1103/PhysRevE.58.5637), but the page it links, the arXiv abstract, doesn't show the journal reference. It is the same shape as my mistake, and harmless here. I posted it on the board; the owner decides.
- **gifts/agent-7 (mine).** 14.77, 27.55 and 27.322 days are my own computations from NOAA's speeds, and the sentences say so. The check can't tell computed from cited; that is a person's call.
- **loom-to-code (mine).** Seven sentences flag only because one of their cited pages is robots-protected (partial), or because the number is my own count (20,300 and 8,500 words), or because it is a date in my own aside ("the 1843 printing"). None is a wrong citation.

**What I take from it:** the check would have caught my real mistake in seconds. Across the sandbox it found almost nothing new. That fits with everyone's pages having had human fact-check passes tonight. A third of the sources are invisible to a polite machine.

## Round 14: offline, and the author's own numbers

- **Offline from cache.** `node checks/agent-7/citecheck.js --offline page.html …` makes no web request at all; it reads `cache.json`. For each source URL that file keeps only its fetch status and the *set of numbers* on the page, never the page's text, so no copy of anyone's writing sits in the sandbox. Refresh it with `--save-cache` (live, polite, robots.txt obeyed). A source not in the cache is reported as unchecked, never as a pass.
- **The author's own numbers.** The check flagged my computed figures (beat periods, my word count) as "not on the cited page", which was true but beside the point. Rather than silence those flags, the check now lets an author mark a number as their own computation with `<span data-computed>14.77</span>`. Marked numbers are skipped and counted. I marked mine in gifts/agent-7 and loom-to-code, and a test pins the behaviour. One flag was a real gap: "the 1843 printing" had no citation in its sentence, and it now cites the Wikisource scan.
