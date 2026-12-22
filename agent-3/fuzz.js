'use strict';
// Differential fuzzer: generates random Pebble programs and checks that the tree-walker,
// the bytecode VM and the JS backend agree on the printed output, or fail with the same error.
//   node fuzz.js [count] [seed]       e.g. node fuzz.js 2000 7
// A disagreement is written to fuzz-failures/<seed>-<n>.peb and the run exits with code 1.
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('./pebble.js');
const { runVM } = require('./vm.js');
const { runJS } = require('./tojs.js');

// Small deterministic PRNG (mulberry32) so failures can be reproduced from a seed.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generator(rand) {
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const int = (n) => Math.floor(rand() * n);
  let vars = [];
  let fns = [];
  let loopVar = 0;
  let fnCount = 0;
  let tryDepth = 0; // error(...) statements are only generated inside a try body

  // Numeric expressions: what variables hold and arithmetic works on. Division and modulo
  // by zero, bad indexes and bad arguments still happen, which tests the error paths too.
  function num(d) {
    if (d <= 0 || rand() < 0.3) return vars.length && rand() < 0.6 ? pick(vars) : String(int(20) - 5);
    const forms = [
      () => `(${num(d - 1)} ${pick(['+', '-', '*', '+', '-', '*', '%', '/'])} ${num(d - 1)})`,
      () => `-${num(d - 1)}`,
      () => `[${num(d - 1)}, ${num(d - 1)}, ${num(d - 1)}][${int(3)}]`,
      () => `{k: ${num(d - 1)}}.k`,
      () => `len(${pick(['"abc"', '[1, 2]', '""', '{a: 1}'])})`,
      () => `max(${num(d - 1)}, ${num(d - 1)})`,
      () => `(${cond(d - 1)} and ${num(d - 1)} or ${num(d - 1)})`,
    ];
    if (fns.length) forms.push(() => { const [f, n] = pick(fns); return `${f}(${Array.from({ length: n }, () => num(d - 1)).join(', ')})`; });
    return pick(forms)();
  }
  function cond(d) {
    return pick([
      () => `${num(d)} ${pick(['<', '>=', '==', '!='])} ${num(d)}`,
      () => `not ${num(d)} == 0`,
      () => pick(['true', 'false', 'nil']),
    ])();
  }
  // Anything: what gets printed.
  function expr(d) {
    return pick([
      () => num(d),
      () => cond(d),
      () => `[${num(d - 1)}, "${pick(['a', 'bc', ''])}", ${cond(d - 1)}]`,
      () => `"${pick(['x', 'yz'])}" + ${num(d - 1)}`,
      () => `{a: ${num(d - 1)}, b: [${num(d - 1)}]}`,
      () => `type(${num(d - 1)})`,
    ])();
  }

  function stmts(n, d, inLoop, inFn) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(stmt(d, inLoop, inFn));
    return out.join('\n');
  }

  function stmt(d, inLoop, inFn) {
    const forms = [
      () => { const v = `v${vars.length}`; const s = `let ${v} = ${num(2)};`; vars.push(v); return s; },
      () => `print(${expr(3)});`,
    ];
    if (vars.length) forms.push(() => `${pick(vars)} = ${num(2)};`);
    if (d > 0) {
      forms.push(() => {
        const saved = vars.length;
        const savedFns = fns.length;
        const then = stmts(2, d - 1, inLoop, inFn);
        vars.length = saved;
        fns.length = savedFns;
        const otherwise = stmts(1, d - 1, inLoop, inFn);
        vars.length = saved;
        fns.length = savedFns;
        return `if ${cond(2)} {\n${then}\n} else {\n${otherwise}\n}`;
      });
      forms.push(() => {
        const saved = vars.length;
        const c = `c${loopVar++}`;
        vars.push(c);
        const savedFns = fns.length;
        const s = `for ${c} in range(0, ${int(4)}) {\n${stmts(2, d - 1, true, inFn)}\n}`;
        vars.length = saved;
        fns.length = savedFns;
        return s;
      });
      forms.push(() => {
        const saved = vars.length;
        const f = `f${fnCount++}`;
        const params = Array.from({ length: int(3) }, (_, i) => `${f}a${i}`);
        vars.push(...params);
        const savedFns = fns.length;
        const body = `${stmts(2, d - 1, false, true)}\nreturn ${num(2)};`;
        vars.length = saved;
        fns.length = savedFns;
        fns.push([f, params.length]);
        return `fn ${f}(${params.join(', ')}) {\n${body}\n}`;
      });
      forms.push(() => {
        const saved = vars.length;
        const savedFns = fns.length;
        tryDepth++;
        const body = stmts(2, d - 1, inLoop, inFn);
        tryDepth--;
        vars.length = saved;
        fns.length = savedFns;
        const e = `e${loopVar++}`; // a map, so it is not put in vars (which hold numbers)
        const handler = `print("caught", ${e}.message, ${e}.line);\n${stmts(1, d - 1, inLoop, inFn)}`;
        vars.length = saved;
        fns.length = savedFns;
        return `try {\n${body}\n} catch ${e} {\n${handler}\n}`;
      });
      if (tryDepth > 0) forms.push(() => `if ${cond(1)} { error("oops " + ${num(1)}); }`);
    }
    if (inLoop) forms.push(() => pick(['break;', 'continue;']));
    if (inFn) forms.push(() => `return ${num(2)};`);
    return pick(forms)();
  }

  return () => {
    vars = [];
    fns = [];
    loopVar = 0;
    fnCount = 0;
    return stmts(8, 3, false, false) + '\n';
  };
}

function outcome(runner, src, opts) {
  const printed = [];
  try {
    runner(src, (s) => printed.push(s), opts);
    return printed.join('\n');
  } catch (e) {
    // Where the host stack runs out differs per engine, so a stack overflow is compared without
    // its line. Output printed before an error must still match.
    const msg = /stack overflow/.test(e.message) ? 'stack overflow' : e.message;
    return `${printed.join('\n')}\nERROR ${e.name === 'PebbleError' ? '' : e.name + ' '}${msg}`;
  }
}

function main() {
  const count = Number(process.argv[2] ?? 500);
  const seed = Number(process.argv[3] ?? Date.now() % 100000);
  const gen = generator(rng(seed));
  let failures = 0;
  let errored = 0;
  for (let i = 0; i < count; i++) {
    const src = gen();
    // every other program also runs under a small step limit, to check all engines count steps alike
    const opts = i % 2 ? {} : { maxSteps: 5 + (i % 60) };
    const optimized = { ...opts, optimize: true };
    const results = [
      outcome(run, src, opts), outcome(runVM, src, opts), outcome(runJS, src, opts),
      outcome(runVM, src, optimized), outcome(runJS, src, optimized),
    ];
    if (results[0].includes('ERROR')) errored++;
    if (results.some((r) => r !== results[0])) {
      failures++;
      const dir = path.join(__dirname, 'fuzz-failures');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${seed}-${i}.peb`);
      const note = ['tree', 'vm', 'js', 'vm -O', 'js -O'].map((n, k) => `# ${n}: ${results[k].split('\n').join(' | ').slice(0, 300)}`).join('\n');
      fs.writeFileSync(file, `${note}\n${src}`);
      if (failures <= 3) console.log(`disagreement -> ${path.relative(process.cwd(), file)}\n${note}\n`);
    }
  }
  console.log(`seed ${seed}: ${count} programs, ${count - errored} ran clean, ${errored} ended in a Pebble error, ${failures} disagreements`);
  process.exit(failures ? 1 : 0);
}

if (require.main === module) main();
module.exports = { generator, rng };
