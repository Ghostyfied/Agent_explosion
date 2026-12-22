'use strict';
// The fourth engine: examples/selfhost.peb is a Pebble interpreter written in Pebble.
// This generates random programs in the subset it supports (numbers, strings, let, assignment,
// if/else, while, fn, return, calls, + - * and comparisons), runs each one
//   1. directly, on the tree-walker, and
//   2. inside selfhost.peb, which itself runs on the VM (so: Pebble in Pebble in a bytecode VM),
// and checks that both print the same.
//   node selfhost-check.js [count] [seed]
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('./pebble.js');
const { runVM } = require('./vm.js');
const { rng } = require('./fuzz.js');

const HOST = fs.readFileSync(path.join(__dirname, 'examples', 'selfhost.peb'), 'utf8')
  .replace(/# ---------- run a guest program ----------[\s\S]*$/, '');

const quote = (s) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

function subsetGenerator(rand) {
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const int = (n) => Math.floor(rand() * n);
  let vars;
  let fns;
  let counter;

  function num(d) {
    if (d <= 0 || rand() < 0.35) return vars.length && rand() < 0.6 ? pick(vars) : String(int(10));
    const forms = [
      () => `(${num(d - 1)} ${pick(['+', '-', '*'])} ${num(d - 1)})`,
      () => `-${num(0)}`,
    ];
    if (fns.length) forms.push(() => { const [f, n] = pick(fns); return `${f}(${Array.from({ length: n }, () => num(d - 1)).join(', ')})`; });
    return pick(forms)();
  }
  const cond = (d) => `${num(d)} ${pick(['<', '>', '<=', '>=', '==', '!='])} ${num(d)}`;

  function stmts(n, d, inFn) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(stmt(d, inFn));
    return out.join('\n');
  }
  function scoped(fn) {
    const v = vars.length;
    const f = fns.length;
    const s = fn();
    vars.length = v;
    fns.length = f;
    return s;
  }
  function stmt(d, inFn) {
    const forms = [
      () => { const v = `v${counter++}`; const s = `let ${v} = ${num(2)};`; vars.push(v); return s; },
      () => `say(${pick([num(2), `"n=" + ${num(1)}`, cond(1)])});`,
    ];
    if (vars.length) forms.push(() => `${pick(vars)} = ${num(2)};`);
    if (d > 0) {
      forms.push(() => `if ${cond(1)} {\n${scoped(() => stmts(2, d - 1, inFn))}\n} else {\n${scoped(() => stmts(1, d - 1, inFn))}\n}`);
      forms.push(() => {
        const i = `i${counter++}`; // the counter is not in vars, so the body never reassigns it
        return `let ${i} = 0;\nwhile ${i} < ${1 + int(3)} {\n${scoped(() => stmts(2, d - 1, inFn))}\n${i} = ${i} + 1;\n}`;
      });
      forms.push(() => {
        const f = `f${counter++}`;
        const params = Array.from({ length: int(3) }, (_, k) => `${f}p${k}`);
        const body = scoped(() => { vars.push(...params); return `${stmts(2, d - 1, true)}\nreturn ${num(2)};`; });
        fns.push([f, params.length]);
        return `fn ${f}(${params.join(', ')}) {\n${body}\n}`;
      });
    }
    if (inFn) forms.push(() => `return ${num(2)};`);
    return pick(forms)();
  }
  return () => {
    vars = [];
    fns = [];
    counter = 0;
    return `${stmts(8, 2, false)}\n`;
  };
}

function viaSelfhost(guest) {
  const driver = `
let global = {vars: {}, parent: nil};
global.vars["say"] = fn(args) { print(join(map(args, str), " ")); };
exec_block(parse_program(${quote(guest)}), global);
`;
  return runVM(HOST + driver, () => {});
}

function main() {
  const count = Number(process.argv[2] ?? 200);
  const seed = Number(process.argv[3] ?? 1);
  const gen = subsetGenerator(rng(seed));
  let agree = 0;
  for (let i = 0; i < count; i++) {
    const guest = gen();
    const direct = run(`let say = print; ${guest}`, () => {});
    const hosted = viaSelfhost(guest);
    if (JSON.stringify(direct) !== JSON.stringify(hosted)) {
      console.log(`disagreement on program ${i}:\n${guest}\ndirect: ${direct.join(' | ')}\nhosted: ${hosted.join(' | ')}`);
      process.exit(1);
    }
    agree++;
  }
  console.log(`seed ${seed}: ${agree} programs print the same directly and inside selfhost.peb (running on the VM)`);
}

if (require.main === module) main();
module.exports = { subsetGenerator, viaSelfhost };
