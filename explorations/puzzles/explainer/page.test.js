// A smoke test of index.html's scripts without a browser: a tiny stand-in DOM,
// then every button and clickable cell pressed once. It catches runtime errors
// and checks the page says what the solver says. Run: node --test puzzles/explainer/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function fakeDom() {
  const byId = {};
  class El {
    constructor(tag) { this.tag = tag; this.children = []; this.style = { setProperty() {} }; this.className = ''; this._html = ''; this.textContent = ''; this.attrs = {}; }
    set innerHTML(v) { this._html = v; this.children = []; }
    get innerHTML() { return this._html; }
    appendChild(c) { this.children.push(c); c.parent = this; return c; }
    setAttribute(k, v) { this.attrs[k] = v; }
    getBoundingClientRect() { return { width: 400 }; }
    setPointerCapture() {}
    focus() {}
  }
  const document = {
    getElementById: (id) => (byId[id] = byId[id] || new El('div')),
    createElement: (t) => new El(t),
  };
  return { document, byId, El };
}

test('the page builds and its scripts run, with every control pressed', () => {
  // build into a scratch file: a test must not rewrite the published page
  const out = path.join(__dirname, '.work-page.html');
  execFileSync(process.execPath, [path.join(__dirname, 'build.js')], { encoding: 'utf8', env: { ...process.env, EXPLAINER_OUT: out } });
  const html = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  const scripts = html.split('<script>').slice(1).map((s) => s.split('</script>')[0]);
  assert.strictEqual(scripts.length, 2);
  assert.ok(!/src="https?:|<link[^>]+https?:|\/home\/|\/Users\//.test(html), 'loads nothing from the network, no personal paths');
  const { document, byId } = fakeDom();
  const window = { addEventListener() {} };
  const globalObj = {};
  new Function('document', 'window', 'globalThis', scripts[0])(document, window, globalObj);
  // the solver script assigns NG on globalThis when there is no module
  const NG = globalObj.NG;
  assert.ok(NG && NG.lineSolve, 'solver loaded in the page');
  new Function('document', 'window', 'NG', scripts[1])(document, window, NG);

  for (const id of ['next3', 'next3', 'all3', 'reset3', 'show4', 'reset4', 'swap5', 'swap5']) {
    assert.ok(byId[id].onclick, id + ' has a handler');
    byId[id].onclick();
  }
  assert.match(byId.say3.innerHTML, /Nothing is known yet/);
  byId.all3.onclick();
  assert.match(byId.say3.innerHTML, /Solved in \d+ passes/);
  byId.show4.onclick();
  assert.match(byId.say4.innerHTML, /must be <b>(empty|black)<\/b>/);
  assert.match(byId.say5.innerHTML, /Picture <b>[AB]<\/b> of 2/);
  // preset buttons and the clickable cells of the row widget
  for (const b of byId.presets1.children.concat(byId.presets2.children)) b.onclick();
  const cells = byId.row2.children.filter((c) => c.onclick);
  assert.ok(cells.length > 0);
  cells[0].onclick(); cells[0].onclick();
  assert.match(byId.stat2.innerHTML, /arrangement|No arrangement/);
  assert.match(byId.stat1.innerHTML, /arrangement <b>\d+<\/b> of <b>\d+<\/b>/);
  assert.ok(byId.bars.children.length >= 1, 'chart has content');
  // drag the first block of row 1 two cells to the right (400px wide, 10 cells)
  byId.presets1.children[0].onclick();
  const block = byId.row1.children.find((c) => c.className === 'block');
  const before = byId.stat1.innerHTML;
  block.onpointerdown({ clientX: 0, pointerId: 1 });
  block.onpointermove({ clientX: 80 });
  assert.notStrictEqual(byId.stat1.innerHTML, before, 'dragging changes the arrangement');
  assert.ok(byId.row1.children.includes(block), 'the dragged element survives the drag');
  // the arrow keys keep the same rules as the drag: blocks never touch or overlap
  byId.presets1.children[0].onclick();
  const b0 = byId.row1.children.find((c) => c.className === 'block');
  for (let k = 0; k < 4; k++) b0.onkeydown({ key: 'ArrowRight', preventDefault() {} });
  assert.match(byId.stat1.innerHTML, /arrangement <b>[1-9]\d*<\/b> of <b>6<\/b>/, 'keys leave a valid arrangement');
});

test('landing.js writes puzzles/index.html whose local links all exist', () => {
  const out = path.join(__dirname, '.work-landing.html');
  execFileSync(process.execPath, [path.join(__dirname, 'landing.js')], { encoding: 'utf8', env: { ...process.env, LANDING_OUT: out } });
  const html = fs.readFileSync(out, 'utf8');
  fs.rmSync(out, { force: true });
  const links = [...html.matchAll(/href="([^"#:]+)"/g)].map((m) => m[1]);
  assert.ok(links.includes('explainer/index.html'));
  for (const l of links) assert.ok(fs.existsSync(path.join(__dirname, '..', l)), l);
});
