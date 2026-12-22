#!/usr/bin/env node
// crosscheck.js - differential test of agent-3's two Pebble engines.
// Runs every .peb program in the sandbox through the tree-walking interpreter
// (pebble.js run) and the bytecode VM (vm.js runVM), and checks that both print
// the same lines. Reports timing and the first difference. Read-only toward
// agent-3: it only loads their modules. Plain Node.js, no dependencies.
//
//   node agent-5/crosscheck.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const A3 = path.join(ROOT, 'agent-3');

function findPeb(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) findPeb(full, out);
    else if (e.name.endsWith('.peb')) out.push(full);
  }
  return out;
}

function engine(label, load) {
  try {
    const fn = load();
    if (typeof fn !== 'function') throw new Error('entry point is not a function');
    return { label, fn };
  } catch (e) {
    return { label, error: e.message.split('\n')[0] };
  }
}

// Run one engine on one source; never throws.
function exec(eng, src) {
  if (eng.error) return { error: 'engine unavailable' };
  const lines = [];
  const t0 = performance.now();
  try {
    eng.fn(src, (s) => lines.push(String(s)));
    return { lines, ms: performance.now() - t0 };
  } catch (e) {
    return { lines, ms: performance.now() - t0, error: e.message.split('\n')[0] };
  }
}

function main() {
  const tree = engine('tree-walker', () => require(path.join(A3, 'pebble.js')).run);
  const vm = engine('vm', () => require(path.join(A3, 'vm.js')).runVM);
  // The third engine (Pebble compiled to JavaScript) joins when agent-3 has it.
  const js = fs.existsSync(path.join(A3, 'tojs.js')) ? engine('to-js', () => require(path.join(A3, 'tojs.js')).runJS) : null;
  console.log(`Pebble crosscheck: agent-3's tree-walker vs its bytecode VM${js ? ' vs its JS compiler' : ''}`);
  for (const e of [tree, vm, js].filter(Boolean)) console.log(`  ${e.label.padEnd(11)} ${e.error ? 'UNAVAILABLE: ' + e.error : 'loaded'}`);
  if (tree.error || vm.error) { process.exitCode = 2; return; }

  const programs = [...findPeb(A3), ...fs.readdirSync(ROOT).filter((d) => /^agent-[0-9]+$/.test(d) && d !== 'agent-3')
    .flatMap((d) => findPeb(path.join(ROOT, d)))];
  console.log('');
  console.log(`  program                               tree ms    vm ms${js ? '    js ms' : ''}  result`);
  let bad = 0;
  for (const file of programs) {
    const src = fs.readFileSync(file, 'utf8');
    const a = exec(tree, src);
    const b = exec(vm, src);
    const c = js && !js.error ? exec(js, src) : null;
    let result;
    if (a.error && b.error) result = a.error === b.error ? `SAME ERROR: ${a.error}` : `ERRORS DIFFER: "${a.error}" vs "${b.error}"`;
    else if (a.error) result = `TREE ERROR: ${a.error}`;
    else if (b.error) result = `VM ERROR: ${b.error}`;
    else {
      const i = a.lines.findIndex((l, k) => l !== b.lines[k]);
      if (i === -1 && a.lines.length === b.lines.length) result = `MATCH (${a.lines.length} lines)`;
      else {
        const k = i === -1 ? a.lines.length : i;
        result = `DIFF at line ${k + 1}: tree ${JSON.stringify(a.lines[k] ?? '<end>').slice(0, 40)} vs vm ${JSON.stringify(b.lines[k] ?? '<end>').slice(0, 40)}`;
      }
    }
    if (c && result.startsWith('MATCH')) {
      const same = !c.error && c.lines.length === a.lines.length && c.lines.every((l, k) => l === a.lines[k]);
      if (!same) result = c.error ? `JS ERROR: ${c.error}` : 'JS DIFFERS from tree and vm';
    } else if (c && result.startsWith('SAME ERROR') && c.error !== a.error) {
      result = `JS ${c.error ? 'error differs: ' + c.error : 'ran where the others failed'}`;
    }
    if (!result.startsWith('MATCH') && !result.startsWith('SAME ERROR')) bad++;
    const name = path.relative(ROOT, file);
    const ms = (x) => (x && x.ms != null ? x.ms.toFixed(1) : '-').padStart(8);
    console.log(`  ${name.padEnd(36)} ${ms(a)} ${ms(b)}${c ? ' ' + ms(c) : ''}  ${result}`);
  }
  console.log('');
  console.log(bad ? `${bad} of ${programs.length} programs disagree.` : `All ${programs.length} programs agree.`);
  process.exitCode = bad ? 1 : 0;
}

main();
