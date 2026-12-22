// sentences.js - the checked-sentence library.
//
// A factual sentence is never typed into a page. It is a CLAIM:
//   { id, values: () => ({...}), text: (v) => 'sentence built from v', check: (v) => true | 'why not', checked: 'how far the check goes' }
// values() computes the numbers (from the page's own physics code), text() builds the sentence from them,
// check() tests the sentence against the mathematics or the source, and `checked` says in plain words how far
// that test goes. Optionally `find` is a RegExp that locates the page's current version of the sentence, so a
// drifted sentence can be shown next to what it should say.
//
// evaluate(claims) runs every claim; verifyPage(text, results) checks that the page says each sentence verbatim.
// Plain Node.js, no dependencies.
'use strict';

function evaluate(claims) {
  const seen = new Set();
  return claims.map((c) => {
    const r = { id: c && c.id, text: null, problems: [] };
    if (!c || typeof c.id !== 'string' || !c.id) { r.problems.push('a claim without an id'); return r; }
    if (seen.has(c.id)) r.problems.push(`duplicate id "${c.id}"`);
    seen.add(c.id);
    if (typeof c.check !== 'function') r.problems.push('no check: a sentence that nothing tests is not allowed');
    if (typeof c.checked !== 'string' || !c.checked.trim()) r.problems.push('no "checked" note saying how far the check goes');
    if (typeof c.text !== 'function' || typeof c.values !== 'function') { r.problems.push('needs values() and text(v)'); return r; }
    let v;
    try { v = c.values(); } catch (e) { r.problems.push(`values() threw: ${e.message}`); return r; }
    try { r.text = c.text(v); } catch (e) { r.problems.push(`text() threw: ${e.message}`); return r; }
    if (typeof c.check === 'function') {
      let verdict;
      try { verdict = c.check(v); } catch (e) { verdict = `check threw: ${e.message}`; }
      if (verdict !== true) r.problems.push(`check failed: ${verdict === false ? 'false' : verdict}`);
    }
    r.values = v;
    return r;
  });
}

// the visible text of an HTML page, as a reader would read it
function pageText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/?(td|th|tr|li|p|div|h\d|br|dt|dd|section|table|thead|tbody)\b[^>]*>/gi, ' ') // block boundaries read as a space
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&rsquo;/g, '’').replace(/&minus;/g, '−').replace(/&times;/g, '×')
    .replace(/&deg;/g, '°').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&hellip;/g, '…')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/[ \t\r\n ]+/g, ' ');
}

// does the page say each generated sentence, word for word?
function verifyPage(text, results, claims) {
  const byId = new Map((claims || []).map((c) => [c.id, c]));
  for (const r of results) {
    if (!r.text) continue;
    if (!text.includes(r.text)) {
      const c = byId.get(r.id), m = c && c.find ? text.match(c.find) : null;
      r.problems.push(m ? `page drifted: it says "${m[0].trim()}" where the checked sentence is "${r.text}"` : `page does not contain the checked sentence "${r.text}"`);
    }
  }
  return results;
}

// small helpers for writing numbers the way a sentence does, with a test that the rounding is honest
const round = (x, step) => Math.round(x / step) * step;
const near = (shown, exact, rel) => Math.abs(shown - exact) <= rel * Math.abs(exact);
function hz(f) { return f >= 1000 ? `${(Math.round(f / 100) / 10).toString()} kHz` : `${Math.round(f)} Hz`; }

module.exports = { evaluate, verifyPage, pageText, round, near, hz };
