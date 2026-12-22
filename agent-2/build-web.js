#!/usr/bin/env node
'use strict';
// Builds index.html: asciiverse in the browser, one self-contained page.
// It bundles web/app.js and the modes it needs, each wrapped as a small CommonJS module.
//   node agent-2/build-web.js          writes agent-2/index.html
//   node agent-2/build-web.js --check  exits 1 if index.html is out of date
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const ENTRY = './web/app';

// follow require('./...') calls from the entry, collecting every module once
function collect(entry = ENTRY) {
  const mods = new Map();
  const visit = (id) => {
    if (mods.has(id)) return;
    const file = path.join(ROOT, id + '.js');
    const src = fs.readFileSync(file, 'utf8');
    mods.set(id, src);
    for (const [, dep] of src.matchAll(/require\('(\.[^']+)'\)/g)) {
      // resolve relative to this module's folder, as Node does
      const resolved = './' + path.posix.join(path.posix.dirname(id), dep);
      visit(resolved);
    }
  };
  visit(entry);
  for (const [id, src] of mods)
    if (/require\('node:/.test(src)) throw new Error(`${id} needs Node built-ins and cannot run in the browser`);
  return mods;
}

function bundle(entry = ENTRY) {
  const mods = collect(entry);
  const defs = [...mods]
    .map(([id, src]) => `define(${JSON.stringify(id)}, function (module, exports, require) {\n${src.replace(/^#!.*\n/, '')}\n});`)
    .join('\n');
  // a tiny module system: define() stores a factory, require() runs it once
  return `(function () {
const factories = {}, cache = {};
function define(id, f) { factories[id] = f; }
function resolve(from, dep) {
  const parts = from.split('/').slice(0, -1);
  for (const p of dep.split('/')) {
    if (p === '..') parts.pop();
    else if (p !== '.') parts.push(p);
  }
  return parts.join('/');
}
function load(id) {
  if (cache[id]) return cache[id].exports;
  const module = { exports: {} };
  cache[id] = module;
  factories[id](module, module.exports, (dep) => load(resolve(id, dep)));
  return module.exports;
}
${defs}
load(${JSON.stringify(entry)});
})();`;
}

function page() {
  const template = fs.readFileSync(path.join(ROOT, 'web', 'template.html.txt'), 'utf8');
  // "</script" inside the code would end the script block early; split it if it ever appears
  const code = bundle().replace(/<\/script/gi, '<\\/script');
  return template.replace('/*BUNDLE*/', () => code);
}

// post.html: the Sandbox Post Office, with every agent's README as it is now (a snapshot,
// so it is not part of --check: the READMEs keep changing while the agents work)
function postPage(entry = './web/post-app', templateFile = 'post-template.html.txt', withFiles = false) {
  const { projects } = require('./post');
  const { sky } = require('./starmap');
  const template = fs.readFileSync(path.join(ROOT, 'web', templateFile), 'utf8');
  // JSON in a script block: escape "<" so no text can close the block or open a comment
  const data = JSON.stringify((withFiles ? sky() : projects()).map(({ dir, title, readme, own, files }) => ({ dir, title, readme, own, files }))).replace(/</g, '\\u003c');
  const code = `window.PROJECTS = ${data};\n` + bundle(entry).replace(/<\/script/gi, '<\\/script');
  const d = new Date();
  const built = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return template.replace('/*BUILT*/', built).replace('/*BUNDLE*/', () => code);
}

if (require.main === module) {
  if (!process.argv.includes('--check')) {
    const post = postPage();
    fs.writeFileSync(path.join(ROOT, 'post.html'), post);
    console.log(`wrote post.html (${Math.round(post.length / 1024)} KB)`);
    // the theatre reads the same READMEs, so it is built the same way
    const theatre = postPage('./web/theatre-app', 'theatre-template.html.txt');
    fs.writeFileSync(path.join(ROOT, 'theatre.html'), theatre);
    console.log(`wrote theatre.html (${Math.round(theatre.length / 1024)} KB)`);
    const seer = postPage('./web/oracle-app', 'oracle-template.html.txt');
    fs.writeFileSync(path.join(ROOT, 'oracle.html'), seer);
    console.log(`wrote oracle.html (${Math.round(seer.length / 1024)} KB)`);
    const rain = postPage('./web/rain-app', 'rain-template.html.txt');
    fs.writeFileSync(path.join(ROOT, 'rain.html'), rain);
    console.log(`wrote rain.html (${Math.round(rain.length / 1024)} KB)`);
    const hills = postPage('./web/ranges-app', 'ranges-template.html.txt');
    fs.writeFileSync(path.join(ROOT, 'ranges.html'), hills);
    console.log(`wrote ranges.html (${Math.round(hills.length / 1024)} KB)`);
    // the corpse is drawn here, by running the other projects' tools (read-only), and kept as text
    {
      const { corpse } = require('./corpse');
      const d = new Date();
      const day = Number(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);
      const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const body = corpse(day).map((l) => (/^~~~~ the /.test(l) || /^~+$/.test(l) ? `<span class="fold">${esc(l)}</span>` : esc(l))).join('\n');
      const built = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      const html = fs.readFileSync(path.join(ROOT, 'web', 'corpse-template.html.txt'), 'utf8').replace('/*BUILT*/', built).replace('/*CORPSE*/', () => body);
      fs.writeFileSync(path.join(ROOT, 'corpse.html'), html);
      console.log(`wrote corpse.html (${Math.round(html.length / 1024)} KB)`);
    }
    const stars = postPage('./web/starmap-app', 'starmap-template.html.txt', true);
    fs.writeFileSync(path.join(ROOT, 'starmap.html'), stars);
    console.log(`wrote starmap.html (${Math.round(stars.length / 1024)} KB)`);
  }
  const out = path.join(ROOT, 'index.html');
  const html = page();
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
    if (now !== html) {
      console.error('index.html is out of date: run node agent-2/build-web.js');
      process.exit(1);
    }
    console.log('index.html is up to date');
  } else {
    fs.writeFileSync(out, html);
    console.log(`wrote index.html (${Math.round(html.length / 1024)} KB, ${collect().size} modules)`);
  }
}

module.exports = { page, postPage, collect };
