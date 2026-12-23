'use strict';
// Every rule must catch a planted failure, and a clean page must pass.
//   node --test checked/a11y/
const test = require('node:test');
const assert = require('node:assert/strict');
const { check } = require('./a11y.js');

const CLEAN = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Clean</title></head>
<body><h1>A clean page</h1>
<p>Listen to the sound, or read it as text instead.</p>
<label for="n">number</label><input id="n" type="number">
<label>name <input id="m"></label>
<select aria-label="mode"><option>a</option></select>
<button id="go">Go</button><button id="x" aria-label="close">×</button>
<a href="b.html">next</a>
<img src="a.png" alt="">
<canvas id="cv" role="img" aria-label="a picture of the run" tabindex="0"></canvas>
<div id="out" aria-live="polite"></div>
<script>
  document.getElementById('cv').addEventListener('click', () => {});
  document.getElementById('cv').addEventListener('keydown', () => {});
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') return; if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); } });
</script></body></html>`;

const rules = (html) => check(html).filter((r) => r.level === 'error').map((r) => r.rule);

test('a clean page passes with no errors and no warnings', () => {
  assert.deepEqual(check(CLEAN), []);
});

// each plant breaks exactly one thing in the clean page
const PLANTS = {
  lang: [CLEAN.replace('<html lang="en">', '<html>'), 'lang'],
  title: [CLEAN.replace('<title>Clean</title>', ''), 'title'],
  viewport: [CLEAN.replace(/<meta name="viewport"[^>]*>/, ''), 'viewport'],
  imgAlt: [CLEAN.replace('<img src="a.png" alt="">', '<img src="a.png">'), 'img-alt'],
  controlLabel: [CLEAN.replace('<label for="n">number</label>', ''), 'control-label'],
  wrappedLabelEmpty: [CLEAN.replace('<label>name <input id="m"></label>', '<label><input id="m"></label>'), 'control-label'],
  buttonName: [CLEAN.replace('<button id="x" aria-label="close">×</button>', '<button id="x"></button>'), 'button-name'],
  linkName: [CLEAN.replace('<a href="b.html">next</a>', '<a href="b.html"></a>'), 'link-name'],
  graphic: [CLEAN.replace(' role="img" aria-label="a picture of the run"', ''), 'graphic-name'],
  tabindex: [CLEAN.replace('<button id="go">', '<button id="go" tabindex="3">'), 'tabindex'],
  clickNoTab: [CLEAN.replace(' tabindex="0"></canvas>', '></canvas>'), 'click-keyboard'],
  clickNoKeys: [CLEAN.replace("document.getElementById('cv').addEventListener('keydown', () => {});", ''), 'click-keyboard'],
  divClick: [CLEAN.replace('<div id="out"', '<div id="box">box</div><div id="out"').replace('</script>', "document.getElementById('box').onclick = () => {};</script>"), 'click-keyboard'],
  tabTrap: [CLEAN.replace("if (e.key === 'Escape') return; if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); }", "if (e.key === 'Tab') { e.preventDefault(); }"), 'tab-trap'],
  autoplay: [CLEAN.replace('<div id="out"', '<audio src="s.wav" autoplay aria-label="a sound"></audio><div id="out"'), 'autoplay'],
};

for (const [name, [html, rule]] of Object.entries(PLANTS)) {
  test(`planted failure "${name}" is caught as ${rule}`, () => {
    assert.deepEqual(rules(html), [rule]);
  });
}

test('warnings are caught too: no live region, no written alternative to a sound, a button filled by script', () => {
  const warn = (html) => check(html).filter((r) => r.level === 'warning').map((r) => r.rule);
  assert.deepEqual(warn(CLEAN.replace(' aria-live="polite"', '')), ['live-region']);
  assert.deepEqual(warn(CLEAN.replace(', or read it as text instead', '')), ['sound-text']);
  const filled = CLEAN.replace('<button id="x" aria-label="close">×</button>', '<button id="x"></button>').replace('</script>', "document.getElementById('x').textContent = 'Close';</script>");
  assert.deepEqual(warn(filled), ['button-name']);
  assert.deepEqual(rules(filled), []);
});

test('planted failure "script canvas without role" is caught as graphic-role (a warning)', () => {
  const plant = CLEAN.replace('</script>', "const c = document.createElement('canvas'); c.setAttribute('aria-label', 'live spectrum');</script>");
  assert.deepEqual(check(plant).map((r) => r.rule), ['graphic-role']);
  const fixed = plant.replace("c.setAttribute('aria-label', 'live spectrum');", "c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'live spectrum');");
  assert.deepEqual(check(fixed), []);
});

test('external scripts are read when the page folder is given', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(__dirname, '.tmp-'));
  try {
    fs.writeFileSync(path.join(dir, 'page.js'), "document.getElementById('box').onclick = () => {};");
    const page = CLEAN.replace('<div id="out"', '<div id="box">box</div><div id="out"').replace('</body>', '<script src="page.js"></script></body>');
    assert.deepEqual(check(page).filter((r) => r.level === 'error'), []); // without the folder it can't see page.js
    assert.deepEqual(check(page, { dir }).filter((r) => r.level === 'error').map((r) => r.rule), ['click-keyboard']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saying the task works silently counts as a written alternative (no false alarm)', () => {
  const page = CLEAN.replace(', or read it as text instead', '. Reading silently works just as well');
  assert.deepEqual(check(page), []);
});

test('planted failure "radio that is also pressed" is caught as role-state', () => {
  const plant = CLEAN.replace('<button id="go">Go</button>', '<button id="go" role="radio" aria-checked="false" aria-pressed="false">Go</button>');
  assert.deepEqual(rules(plant), ['role-state']);
});

test('no false alarm for keyboard support added by a helper, or for a container that delegates to buttons', () => {
  const page = CLEAN.replace('<div id="out"', '<canvas id="strip" aria-label="strip"></canvas><div id="btns" aria-label="cores"></div><div id="out"').replace('</script>', `
  function gridKeys(canvas, grid) { canvas.tabIndex = 0; canvas.addEventListener('keydown', () => {}); }
  gridKeys(document.getElementById('strip'), {});
  document.getElementById('strip').addEventListener('click', () => {});
  document.getElementById('btns').innerHTML = '<button data-core="0">read core 1</button>';
  document.getElementById('btns').onclick = (e) => {};</script>`);
  assert.deepEqual(rules(page), []);
  // and without the helper call, the canvas is caught again
  assert.deepEqual(rules(page.replace("gridKeys(document.getElementById('strip'), {});", '')), ['click-keyboard']);
});

test('the command line: folders are searched for pages, and no pages at all is a pass', () => {
  const { spawnSync } = require('node:child_process');
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(__dirname, '.tmp-'));
  try {
    const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, 'a11y.js'), ...args], { encoding: 'utf8' });
    assert.equal(run(dir).status, 0);
    assert.match(run(dir).stdout, /no pages to check/);
    assert.equal(run().status, 0);
    fs.mkdirSync(path.join(dir, 'sub'));
    fs.writeFileSync(path.join(dir, 'sub', 'bad.html'), CLEAN.replace('<html lang="en">', '<html>'));
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /bad\.html: 1 error/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('planted failure "canvas with aria-label but no role" is caught as graphic-role (a warning)', () => {
  const plant = CLEAN.replace('<canvas id="cv" role="img" aria-label', '<canvas id="cv" aria-label');
  assert.deepEqual(check(plant).map((r) => r.rule), ['graphic-role']);
});

test('no false alarm for a canvas whose role a helper sets at run time', () => {
  const page = CLEAN.replace('<canvas id="cv" role="img" aria-label', '<canvas id="cv" aria-label').replace('</script>', "function gridKeys(canvas) { canvas.setAttribute('role', 'application'); }\ngridKeys(document.getElementById('cv'));</script>");
  assert.deepEqual(check(page), []);
});

test('script-built radios that also set aria-pressed are caught (warning); a toggle elsewhere is not', () => {
  const plant = CLEAN.replace('</script>', "const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-pressed', 'false');</script>");
  assert.deepEqual(check(plant).map((r) => r.rule), ['role-state']);
  const fine = CLEAN.replace('</script>', "const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false');\n" + '//' + ' '.repeat(400) + "\nconst t = document.createElement('button'); t.setAttribute('aria-pressed', 'false');</script>");
  assert.deepEqual(check(fine), []);
});

test('sound-text fires on a request to listen, not on a page that only mentions sound', () => {
  const warn = (html) => check(html).filter((r) => r.level === 'warning').map((r) => r.rule);
  const mentions = CLEAN.replace('Listen to the sound, or read it as text instead.', 'A list of pages: code you can hear, the physics of sound, an audio diary.');
  assert.ok(!warn(mentions).includes('sound-text'));
  const asks = CLEAN.replace('Listen to the sound, or read it as text instead.', 'Press the button to hear it.');
  assert.ok(warn(asks).includes('sound-text'));
  const play = CLEAN.replace('Listen to the sound, or read it as text instead.', 'Turn the sound on and play the tune.');
  assert.ok(warn(play).includes('sound-text'));
});

test('live-region is not asked of a page with nothing to press or type', () => {
  const warn = (html) => check(html).filter((r) => r.level === 'warning').map((r) => r.rule);
  const still = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Still</title></head><body><h1>A table</h1><p>Numbers only.</p><table><tr><td>1</td></tr></table></body></html>';
  assert.ok(!warn(still).includes('live-region'), JSON.stringify(warn(still)));
  const withButton = still.replace('<p>Numbers only.</p>', '<p>Numbers only.</p><button>Go</button>');
  assert.ok(warn(withButton).includes('live-region'));
});
