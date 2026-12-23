'use strict';
// Static accessibility checks for a page: the half that needs no browser.
//   node checked/a11y/a11y.js <page.html | folder> [...]   exit 0: no errors (or no pages); 1: errors found
// It reads the HTML and the page's own inline scripts, and reports what keyboard-only and
// screen-reader users would run into. It cannot tell whether a person can actually finish a
// task; that needs a person (see WALKTHROUGH.md). Each rule is proven on a planted bad page in
// a11y.test.js. Plain Node.js, no dependencies.
const fs = require('node:fs');

// ---------- a small HTML reader: tags with attributes, text, and nesting ----------
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

function parse(html) {
  const root = { tag: '#root', attrs: {}, children: [], parent: null, line: 1 };
  let cur = root;
  const scripts = [];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
  let m;
  const lineAt = (i) => html.slice(0, i).split('\n').length;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[5] !== undefined) { cur.children.push({ text: m[5] }); continue; }
    const [, close, rawTag, rawAttrs, selfClose] = m;
    const tag = rawTag.toLowerCase();
    if (close) {
      // close the nearest open element with this tag (tolerates sloppy markup)
      let n = cur;
      while (n && n.tag !== tag && n.parent) n = n.parent;
      if (n && n.tag === tag) cur = n.parent;
      continue;
    }
    const attrs = {};
    for (const a of rawAttrs.matchAll(/([^\s=>\/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      attrs[a[1].toLowerCase()] = a[3] ?? a[4] ?? a[5] ?? '';
    }
    const el = { tag, attrs, children: [], parent: cur, line: lineAt(m.index) };
    cur.children.push(el);
    if (tag === 'script' || tag === 'style') {
      // raw text up to the closing tag
      const end = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
      const body = html.slice(re.lastIndex, end < 0 ? html.length : end);
      if (tag === 'script' && !attrs.src) scripts.push(body);
      el.children.push({ text: tag === 'script' ? '' : body });
      re.lastIndex = end < 0 ? html.length : end;
      continue;
    }
    if (!VOID.has(tag) && !selfClose) cur = el;
  }
  return { root, scripts: scripts.join('\n') };
}

function* walk(n) {
  for (const c of n.children || []) { if (c.tag) { yield c; yield* walk(c); } }
}
const textOf = (n) => (n.text !== undefined ? n.text : (n.children || []).map(textOf).join('')).replace(/\s+/g, ' ').trim();
const ancestors = function* (n) { for (let p = n.parent; p; p = p.parent) yield p; };

// ---------- the rules ----------
const INTERACTIVE = new Set(['button', 'a', 'input', 'select', 'textarea', 'summary', 'details']);

function check(html, opts = {}) {
  const parsed = parse(html);
  const { root } = parsed;
  // local <script src> files are read too, when the caller says where the page lives
  let scripts = parsed.scripts;
  if (opts.dir) {
    for (const e of walk(root)) {
      if (e.tag === 'script' && e.attrs.src && !/^[a-z]+:|^\/\//i.test(e.attrs.src)) {
        try { scripts += '\n' + fs.readFileSync(require('node:path').join(opts.dir, e.attrs.src), 'utf8'); } catch { /* missing file: another checker's job */ }
      }
    }
  }
  const els = [...walk(root)];
  const byId = new Map(els.filter((e) => e.attrs.id).map((e) => [e.attrs.id, e]));
  const found = [];
  const add = (rule, level, el, msg) => found.push({ rule, level, line: el ? el.line : 0, msg });
  const labelledBy = (e) => (e.attrs['aria-labelledby'] || '').split(/\s+/).filter(Boolean).some((id) => byId.has(id) && textOf(byId.get(id)));
  const hasName = (e) => !!(e.attrs['aria-label'] || '').trim() || labelledBy(e) || !!(e.attrs.title || '').trim();

  // R1 the page's language, so a screen reader speaks it in the right voice
  const htmlEl = els.find((e) => e.tag === 'html');
  if (!htmlEl || !htmlEl.attrs.lang) add('lang', 'error', htmlEl, '<html> has no lang attribute');
  // R2 a title, which is the first thing a screen reader announces
  const title = els.find((e) => e.tag === 'title');
  if (!title || !textOf(title)) add('title', 'error', title, 'the page has no <title>');
  // R3 a viewport, so the page is usable on a phone
  if (!els.some((e) => e.tag === 'meta' && (e.attrs.name || '').toLowerCase() === 'viewport')) add('viewport', 'error', null, 'no <meta name="viewport">');
  // R4 a top heading to navigate by
  if (!els.some((e) => e.tag === 'h1')) add('h1', 'warning', null, 'no <h1>');
  // R5 images need alternative text (alt="" is fine for decoration)
  for (const e of els.filter((x) => x.tag === 'img')) if (!('alt' in e.attrs)) add('img-alt', 'error', e, `<img src="${e.attrs.src || ''}"> has no alt`);
  // R6 form controls need a name
  for (const e of els.filter((x) => ['input', 'select', 'textarea'].includes(x.tag))) {
    const type = (e.attrs.type || '').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
    const forLabel = e.attrs.id && els.some((l) => l.tag === 'label' && l.attrs.for === e.attrs.id && textOf(l));
    const wrapped = [...ancestors(e)].some((a) => a.tag === 'label' && textOf(a));
    if (!forLabel && !wrapped && !hasName(e)) add('control-label', 'error', e, `<${e.tag}${e.attrs.id ? ` id="${e.attrs.id}"` : ''}> has no label`);
  }
  // R7 buttons need a name: text, aria-label or title. (A script may fill the text later; then a warning.)
  for (const e of els.filter((x) => x.tag === 'button')) {
    if (textOf(e) || hasName(e)) continue;
    const filled = e.attrs.id && new RegExp(`['"\`]${e.attrs.id}['"\`]\\)?\\.(textContent|innerHTML|innerText)\\s*=`).test(scripts);
    add('button-name', filled ? 'warning' : 'error', e, `<button${e.attrs.id ? ` id="${e.attrs.id}"` : ''}> has no text or label${filled ? ' in the HTML (a script fills it in)' : ''}`);
  }
  // R8 links need text
  for (const e of els.filter((x) => x.tag === 'a' && 'href' in x.attrs)) if (!textOf(e) && !hasName(e) && !walk(e).next().value) add('link-name', 'error', e, `<a href="${e.attrs.href}"> has no text`);
  // R9 a canvas or svg is invisible to a screen reader unless it has a name (role="img" + label) or fallback text
  for (const e of els.filter((x) => x.tag === 'canvas' || x.tag === 'svg')) {
    if (hasName(e) || textOf(e) || e.attrs['aria-hidden'] === 'true') continue;
    add('graphic-name', 'error', e, `<${e.tag}${e.attrs.id ? ` id="${e.attrs.id}"` : ''}> has no text equivalent (aria-label, role="img" with a label, or fallback content)`);
  }
  // R9a a canvas named only by aria-label, without role="img": many screen readers skip it
  // (a role set later by a script counts: directly, or by a helper the canvas is passed to)
  const roleByScript = (id) => {
    const r = `(?:\\$\\(\\s*['"]${id}['"]\\s*\\)|(?:document\\.)?getElementById\\(\\s*['"]${id}['"]\\s*\\))`;
    if (new RegExp(`${r}\\s*\\.setAttribute\\(\\s*['"]role['"]`).test(scripts)) return true;
    for (const m of scripts.matchAll(/function\s+([\w$]+)\s*\(\s*([\w$]+)/g)) {
      const body = scripts.slice(m.index, m.index + 2500);
      if (new RegExp(`\\b${m[2].replace(/\$/g, '\\$')}\\.setAttribute\\(\\s*['"]role['"]`).test(body) &&
          new RegExp(`\\b${m[1].replace(/\$/g, '\\$')}\\(\\s*${r}`).test(scripts)) return true;
    }
    return false;
  };
  for (const e of els.filter((x) => x.tag === 'canvas' && x.attrs['aria-label'] && !x.attrs.role && !textOf(x) && !(x.attrs.id && roleByScript(x.attrs.id)))) {
    add('graphic-role', 'warning', e, `<canvas${e.attrs.id ? ` id="${e.attrs.id}"` : ''}> has an aria-label but no role (role="img", or a widget role if it takes input)`);
  }
  // R9b a canvas created by a script, labelled but without role="img": many screen readers ignore the label
  if (/createElement\(\s*['"]canvas['"]\s*\)/.test(scripts) && /setAttribute\(\s*['"]aria-label['"]/.test(scripts) && !/setAttribute\(\s*['"]role['"]\s*,\s*['"]img['"]/.test(scripts)) {
    add('graphic-role', 'warning', null, 'a script creates a canvas with an aria-label but no role="img"; the label may not be read');
  }
    // R10 sound: no autoplay; an <audio> element needs a text equivalent nearby (aria-describedby)
  for (const e of els.filter((x) => x.tag === 'audio' || x.tag === 'video')) {
    if ('autoplay' in e.attrs) add('autoplay', 'error', e, `<${e.tag}> autoplays`);
    if (!e.attrs['aria-describedby'] && !hasName(e)) add('media-text', 'warning', e, `<${e.tag}> has no aria-describedby pointing at a text equivalent`);
  }
  // R11 positive tabindex scrambles the keyboard order
  for (const e of els.filter((x) => x.attrs.tabindex !== undefined && Number(x.attrs.tabindex) > 0)) add('tabindex', 'error', e, `tabindex="${e.attrs.tabindex}" (above 0) changes the keyboard order`);
  // R12 things a script makes clickable must be reachable and usable by keyboard.
  // Recognised ways of doing it: tabindex in the HTML or set by script (el.tabIndex = 0), a key
  // handler on the element, both done by a helper function the element is passed to
  // (e.g. gridKeys($('strip'), ...) where gridKeys sets canvas.tabIndex and listens for keys), or a
  // container that only delegates clicks to buttons the script puts inside it.
  const helpers = new Set(); // functions that make their first parameter focusable and keyboard-operable
  for (const m of scripts.matchAll(/function\s+([\w$]+)\s*\(\s*([\w$]+)/g)) {
    const body = scripts.slice(m.index, m.index + 2500);
    const p = m[2].replace(/\$/g, '\\$');
    if (new RegExp(`\\b${p}\\.tabIndex\\s*=\\s*0|\\b${p}\\.setAttribute\\(\\s*['"]tabindex['"]`).test(body) &&
        new RegExp(`\\b${p}\\.(?:onkeydown\\s*=|addEventListener\\(\\s*['"]key)`).test(body)) helpers.add(m[1]);
  }
  const ref = (id) => `(?:\\$\\(\\s*['"]${id}['"]\\s*\\)|(?:document\\.)?getElementById\\(\\s*['"]${id}['"]\\s*\\))`;
  const clickRe = /(?:getElementById\(\s*['"]([\w-]+)['"]\s*\)|\$\(\s*['"]([\w-]+)['"]\s*\))\s*(?:\.onclick\s*=|\.addEventListener\(\s*['"](?:click|pointerdown|mousedown)['"])/g;
  for (const m of scripts.matchAll(clickRe)) {
    const id = m[1] || m[2];
    const e = byId.get(id);
    if (!e || INTERACTIVE.has(e.tag)) continue;
    const viaHelper = [...helpers].some((h) => new RegExp(`\\b${h.replace(/\$/g, '\\$')}\\(\\s*${ref(id)}`).test(scripts));
    if (viaHelper) continue;
    const delegates = new RegExp(`${ref(id)}\\s*\\.innerHTML\\s*=[^;]*<button`).test(scripts) && !els.some((x) => x.attrs.id === id && x.tag === 'canvas');
    if (delegates) continue;
    const reachable = (e.attrs.tabindex !== undefined && Number(e.attrs.tabindex) >= 0) ||
      new RegExp(`${ref(id)}\\s*\\.(?:tabIndex\\s*=\\s*0|setAttribute\\(\\s*['"]tabindex['"])`).test(scripts);
    const keyHandler = new RegExp(`${ref(id)}\\s*\\.(?:onkeydown\\s*=|addEventListener\\(\\s*['"]key)`).test(scripts) || /\b(?:cv|canvas|board|grid)\.addEventListener\(\s*['"]key/.test(scripts);
    if (!reachable || !keyHandler) add('click-keyboard', 'error', e, `#${id} (<${e.tag}>) responds to clicks but ${!reachable ? 'cannot be reached with Tab (no tabindex="0")' : 'has no key handler'}`);
  }
  // R12b conflicting states: a radio (checked/unchecked) that is also a toggle button (pressed) is announced
  // inconsistently; seen in markup and in scripts that build controls
  for (const e of els.filter((x) => x.attrs.role === 'radio' && 'aria-pressed' in x.attrs)) add('role-state', 'error', e, 'role="radio" with aria-pressed: use aria-checked only');
  // (only when both are set close together, i.e. on the same element; toggle buttons elsewhere may rightly use aria-pressed)
  const near = [...scripts.matchAll(/setAttribute\(\s*['"]role['"]\s*,\s*['"]radio['"]\s*\)/g)].some((m) => /setAttribute\(\s*['"]aria-pressed['"]/.test(scripts.slice(Math.max(0, m.index - 300), m.index + 300)));
  if (near) {
    add('role-state', 'warning', null, 'a script makes role="radio" controls and also sets aria-pressed (check they are not the same elements; radios take aria-checked only)');
  }
  // R13 keyboard trap: Tab swallowed with no way out
  if (/key\s*===\s*['"]Tab['"][^;\n]*\)\s*\{?[^}\n]*preventDefault/.test(scripts) && !/Escape|shiftKey/.test(scripts)) add('tab-trap', 'error', null, 'a key handler prevents Tab with no Escape or Shift+Tab way out');
  // R14 results that appear after an action should be announced (a live region somewhere)
  // (only on a page with something to do: a page with no button, input, select or textarea has no
  // action whose result needs announcing)
  const actionable = els.some((e) => ['button', 'input', 'select', 'textarea'].includes(e.tag)) || /createElement\(\s*['"](button|input|select)['"]/.test(scripts);
  if (opts.expectLive !== false && actionable && !els.some((e) => e.attrs['aria-live'] || ['status', 'alert', 'log'].includes(e.attrs.role))) add('live-region', 'warning', null, 'no aria-live region or role="status": results that appear after an action are not announced');
  // R15 the page tells you to listen but offers nothing to read instead (heuristic, for sound tasks)
  // the page's words with a space between elements (textOf joins them directly, so "page" + "Listen"
  // would become one word "pagelisten")
  const spaced = (n) => (n.text !== undefined ? n.text : (n.children || []).map(spaced).join(' '));
  const prose = spaced(root).replace(/\s+/g, ' ').trim().toLowerCase();
  // it fires on a request to listen ("listen", "hear it", "play the sound", "turn the sound on"), not on the
  // bare words: a page that only mentions sound, as a list of other pages does, asks no one to listen
  if (/\blisten\b|\bhear (it|the|this|them|how|what|each|a|your)\b|\b(play|turn on|switch on)( the)? (sound|audio|music|tune)\b|\bsound on\b/.test(prose) && !/\b(transcript|text instead|in words|as text|text equivalent|written out|read instead|caption|silently|without sound|works without)/.test(prose)) {
    add('sound-text', 'warning', null, 'the page asks people to listen, but its text never mentions a written alternative');
  }
  return found.sort((a, b) => (a.level === b.level ? a.line - b.line : a.level === 'error' ? -1 : 1));
}

if (require.main === module) {
  // pages, or folders to search for .html pages (dot-folders and node_modules skipped)
  const path = require('node:path');
  const files = [];
  const collect = (p) => {
    if (fs.statSync(p).isDirectory()) {
      for (const e of fs.readdirSync(p, { withFileTypes: true })) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        if (e.isDirectory() || e.name.endsWith('.html')) collect(path.join(p, e.name));
      }
    } else files.push(p);
  };
  for (const a of process.argv.slice(2)) collect(a);
  // no pages is not a failure: an empty set has no accessibility errors (the gate runs this on
  // folders that may hold no pages at all)
  if (!files.length) { console.log('no pages to check: 0 error(s)'); process.exit(0); }
  let errors = 0;
  for (const f of files) {
    const res = check(fs.readFileSync(f, 'utf8'), { dir: require('node:path').dirname(f) });
    const e = res.filter((r) => r.level === 'error').length;
    errors += e;
    console.log(`${f}: ${e} error(s), ${res.length - e} warning(s)`);
    for (const r of res) console.log(`  ${r.level.padEnd(7)} ${r.rule.padEnd(15)} ${r.line ? `line ${r.line}: ` : ''}${r.msg}`);
  }
  process.exit(errors ? 1 : 0);
}
module.exports = { check, parse };
