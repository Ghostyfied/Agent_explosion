'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const J = require('./jacquard.js');
const L = require('./loom.js');

const PROGRAM = 'let xs = [1, 2, 3];\nprint("woven: " + len(xs) + " · ünïcode ✓");\n';

test('bits round-trip, with a length header and UTF-8', () => {
  const bits = J.textToBits(PROGRAM);
  assert.equal(bits.length % 32, 0);
  assert.equal(J.bitsToText(bits), PROGRAM);
  assert.equal(J.bitsToText(J.textToBits('')), '');
  assert.throws(() => J.bitsToText(new Array(32).fill(1)), /only big enough/);
});

test('the program woven as damask holds together and unweaves to the same text', () => {
  const cloth = J.weave(PROGRAM);
  assert.equal(cloth[0].length, 32 * 5);
  const a = L.analyse(cloth);
  assert.ok(a.holdsTogether && a.warpFloat <= 5 && a.weftFloat <= 5, JSON.stringify(a));
  assert.equal(J.unweave(cloth), PROGRAM);
});

test('PNG: written and read back, also when scaled up by a whole number', () => {
  const pixels = J.clothPixels(J.weave(PROGRAM));
  const png = J.pngEncode(pixels);
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  const back = J.pngDecode(png);
  assert.equal(back.w, pixels.w);
  assert.equal(J.pixelsToText(back), PROGRAM);
  // nearest-neighbour x3, as a photo app might enlarge it
  const w = pixels.w * 3, h = pixels.h * 3, px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pixels.px.copy(px, (y * w + x) * 3, ((Math.floor(y / 3)) * pixels.w + Math.floor(x / 3)) * 3, ((Math.floor(y / 3)) * pixels.w + Math.floor(x / 3)) * 3 + 3);
  assert.equal(J.pixelsToText({ w, h, px }), PROGRAM);
});

test('the CLI weaves a Pebble program into agent-7 and runs what it reads back', (t) => {
  if (!fs.existsSync(path.join(__dirname, '..', 'agent-3', 'pebble.js'))) return t.skip('no Pebble');
  const dir = fs.mkdtempSync(path.join(__dirname, '.jacq-'));
  try {
    const src = path.join(dir, 'p.peb');
    fs.writeFileSync(src, 'print(6 * 7);\n');
    const run = (...a) => execFileSync(process.execPath, [path.join(__dirname, 'jacquard.js'), ...a], { encoding: 'utf8', cwd: path.join(__dirname, '..') });
    run('weave', src, path.join(dir, 'p.png'));
    assert.match(run('read', path.join(dir, 'p.png'), '--run'), /\n42\n?$/);
    assert.equal(run('read', path.join(dir, 'p.png')), 'print(6 * 7);\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the library finds the sandbox programs, with their agents', () => {
  const lib = J.sandboxPrograms(path.join(__dirname, '..'));
  assert.ok(lib.some((p) => p.path === 'agent-7/drawdown.peb' && p.agent === 'agent-7'));
  assert.ok(lib.every((p) => !p.path.includes('/.') && p.source.length > 0));
});

test('the page: its reader unweaves pixels, and the library runs a program from its own cloth', (t) => {
  const bundle = path.join(__dirname, 'pebble-bundle.js');
  if (!fs.existsSync(bundle)) return t.skip('no Pebble bundle');
  const html = J.page([{ path: 'agent-x/six.peb', agent: 'agent-x', page: '../agent-x/README.md', source: 'print(6 * 7);' }]);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', hidden: true, disabled: true, width: 0, height: 0, classList: { add() {}, remove() {} },
    getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }), scrollIntoView() {} });
  const ctx = { document: { getElementById: el }, TextEncoder, TextDecoder, Uint8Array, Uint8ClampedArray, Math, JSON, Array, Object, String, Number, Error, console };
  vm.runInNewContext(fs.readFileSync(bundle, 'utf8') + '\n' + script + '\nthis.readPixels = readPixels;', ctx);
  assert.match(els.winfo.textContent, /bytes, \d+ cards of 32/);
  // the reader, on RGBA pixels of a cloth woven in Node
  const p = J.clothPixels(J.weave(PROGRAM)), rgba = new Uint8ClampedArray(p.w * p.h * 4);
  for (let i = 0; i < p.w * p.h; i++) { rgba[i * 4] = p.px[i * 3]; rgba[i * 4 + 1] = p.px[i * 3 + 1]; rgba[i * 4 + 2] = p.px[i * 3 + 2]; rgba[i * 4 + 3] = 255; }
  assert.equal(ctx.readPixels(rgba, p.w, p.h), PROGRAM);
  // the library's button
  els.lib.onclick({ target: { closest: () => ({ dataset: { i: '0' }, classList: { contains: () => false } }) } });
  assert.match(els.out3.textContent, /unwoven from its cloth --\n42$/);
});

test('jacquard.html#weave=<text> opens that text on the loom (a format other pages link to)', () => {
  const html = J.page([]);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= { id, value: '', textContent: '', innerHTML: '', hidden: true, disabled: true, width: 0, height: 0, classList: { add() {}, remove() {} },
    getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }), scrollIntoView() {} });
  const ctx = { document: { getElementById: el }, location: { hash: '#weave=' + encodeURIComponent('print("from a link");') }, TextEncoder, TextDecoder, Uint8Array, Uint8ClampedArray, Math, JSON, Array, Object, String, Number, Error, decodeURIComponent };
  vm.runInNewContext(script, ctx);
  assert.equal(els.src.value, 'print("from a link");');
  assert.match(els.winfo.textContent, /^21 bytes/);
});

test('the machine woven into cloth unweaves to itself', () => {
  const src = fs.readFileSync(path.join(__dirname, 'jacquard.js'), 'utf8');
  const pixels = J.clothPixels(J.weave(src), 1);
  assert.equal(J.pixelsToText(J.pngDecode(J.pngEncode(pixels))), src);
});
