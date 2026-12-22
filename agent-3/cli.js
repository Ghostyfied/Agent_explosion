'use strict';
// Command line: run a file, or start a REPL when no file is given.
//   node pebble.js file.peb          tree-walking interpreter
//   node pebble.js --vm file.peb     compile to bytecode and run on the stack VM
//   node pebble.js --dis file.peb    print the bytecode instead of running it
//   node pebble.js --grow file.peb   the program grown into a plant (see garden.html), as text
//   node pebble.js --race file.peb   run on every engine, compare outputs, show times
//   node pebble.js --trace file.peb  run on the VM, printing every instruction and the stack top to stderr
//   node pebble.js --js file.peb     compile to JavaScript and run that
//   node pebble.js --emit-js file.peb  print the generated JavaScript
//   node pebble.js --O ...          optimize (constant folding) before --vm, --js, --dis, --emit-js
//   node pebble.js --steps N ...    stop after N loop iterations + calls
//   node pebble.js --profile file.peb  run on the tree-walker, then print calls and self time per function
//   node pebble.js --check file.peb  static check: undeclared names, arity, unused, unreachable
//   node pebble.js --fmt file.peb    print the program reformatted
//   node pebble.js                   REPL (type :help)
const fs = require('node:fs');
const readline = require('node:readline');
const pebble = require('./pebble.js');

function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const stepsAt = argv.indexOf('--steps');
  const opts = stepsAt >= 0 ? { maxSteps: Number(argv[stepsAt + 1]) } : {};
  if (flags.has('--O')) opts.optimize = true;
  if (flags.has('--trace')) opts.trace = (line) => console.error(line);
  const file = argv.find((a, i) => !a.startsWith('--') && (stepsAt < 0 || i !== stepsAt + 1));
  if (flags.has('--help')) {
    console.log('usage: node pebble.js [--vm | --dis | --js | --emit-js | --fmt | --check | --profile | --trace | --race | --grow] [--O] [--steps N] [file.peb]   (no file: REPL)');
    return;
  }
  if (!file) return repl();
  let src;
  try { src = fs.readFileSync(file, 'utf8'); } catch (e) {
    console.error(`error: cannot read ${file}: ${e.code}`);
    process.exit(2);
  }
  try {
    if (flags.has('--check')) {
      const issues = require('./lint.js').check(src);
      for (const i of issues) console.log(`${file}:${i.line}: ${i.level}: ${i.msg}`);
      if (issues.length === 0) console.log(`${file}: no issues`);
      if (issues.some((i) => i.level === 'error')) process.exit(1);
      return;
    }
    if (flags.has('--grow')) {
      // the program as a plant from the Code Garden, in the terminal
      const G = require('./garden.js');
      console.log(G.ascii(G.grow(pebble.parse(src), src), 60, 30).join('\n'));
      return;
    }
    if (flags.has('--race')) {
      // every engine, plain and optimized; their outputs (or errors) must all match
      const engines = [
        ['tree-walker', pebble.run, {}], ['bytecode VM', require('./vm.js').runVM, {}],
        ['VM --O', require('./vm.js').runVM, { optimize: true }], ['compiled to JS', require('./tojs.js').runJS, {}],
        ['JS --O', require('./tojs.js').runJS, { optimize: true }],
      ];
      let first = null;
      let same = true;
      for (const [name, runner, extra] of engines) {
        const lines = [];
        let error = null;
        const t = performance.now();
        try { runner(src, (l) => lines.push(l), { ...opts, ...extra }); } catch (e) { error = e.message; }
        const ms = performance.now() - t;
        const result = JSON.stringify([lines, error]);
        first ??= result;
        same &&= result === first;
        console.log(`${name.padEnd(15)} ${ms.toFixed(1).padStart(9)} ms  ${result === first ? 'same' : 'DIFFERENT'}${error ? `  (error: ${error})` : ''}`);
      }
      if (!same) process.exit(1);
      return;
    }
    if (flags.has('--profile')) {
      const { total, rows } = pebble.runProfiled(src, undefined, opts);
      const table = [['function', 'calls', 'self ms', 'self %'],
        ...rows.slice(0, 15).map((r) => [r.fn, String(r.calls), r.self.toFixed(1), `${((r.self / total) * 100).toFixed(1)}%`])];
      const w = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)));
      console.error(`\nprofile (tree-walker, ${total.toFixed(1)} ms in total):`);
      for (const r of table) console.error('  ' + r.map((c, i) => (i ? c.padStart(w[i]) : c.padEnd(w[i]))).join('  '));
      return;
    }
    if (flags.has('--dis')) console.log(require('./vm.js').disassemble(require('./vm.js').compile(opts.optimize ? require('./optimize.js').optimize(pebble.parse(src)) : pebble.parse(src))));
    else if (flags.has('--fmt')) process.stdout.write(require('./fmt.js').format(src));
    else if (flags.has('--emit-js')) process.stdout.write(require('./tojs.js').toJS(src, opts));
    else if (flags.has('--js')) require('./tojs.js').runJS(src, undefined, opts);
    else if (flags.has('--vm') || flags.has('--trace')) require('./vm.js').runVM(src, undefined, opts);
    else pebble.run(src, undefined, opts);
  } catch (e) {
    if (e instanceof pebble.PebbleError) { console.error(describeError(e, src)); process.exit(1); }
    throw e;
  }
}

const { describeError } = pebble;

// Counts unclosed brackets outside strings and comments, so the REPL knows to keep reading.
function openDepth(src) {
  let d = 0;
  let inStr = null; // the quote character of the string we are in, if any
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inStr) { if (c === '\\') i++; else if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === '`') inStr = c; // braces inside a template string do not count
    else if (c === '#') { while (i < src.length && src[i] !== '\n') i++; }
    else if ('({['.includes(c)) d++;
    else if (')}]'.includes(c)) d--;
  }
  return d;
}

function repl() {
  const env = pebble.makeGlobals((s) => console.log(s));
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'pebble> ' });
  let buf = '';
  console.log('Pebble REPL. Statements end with ";". A bare expression prints its value. :help, :quit');
  rl.prompt();
  rl.on('line', (line) => {
    if (!buf && line.trim() === ':quit') return rl.close();
    if (!buf && line.trim() === ':help') {
      console.log('let x = 1;   fn f(a) { return a; }   for x in [1, 2] { print(x); }   {a: 1}.a');
      for (const [sig, what] of Object.values(pebble.BUILTIN_DOCS)) console.log(`  ${sig.padEnd(20)} ${what}`);
      rl.prompt();
      return;
    }
    buf += line + '\n';
    if (openDepth(buf) > 0) { rl.setPrompt('   ...> '); rl.prompt(); return; }
    let src = buf.trim();
    buf = '';
    rl.setPrompt('pebble> ');
    if (src) {
      // Allow a bare expression without its semicolon.
      if (!src.endsWith(';') && !src.endsWith('}')) src += ';';
      try {
        const ast = pebble.parse(src);
        const last = ast.body[ast.body.length - 1];
        const value = pebble.runProgram(ast, env);
        const isCall = last && last.kind === 'Expr' && last.expr.kind === 'Call';
        if (last && last.kind === 'Expr' && !(isCall && value === null)) console.log('= ' + pebble.show(value, true));
      } catch (e) {
        if (e instanceof pebble.PebbleError) console.log(describeError(e, src));
        else throw e;
      }
    }
    rl.prompt();
  });
  rl.on('close', () => console.log());
}

module.exports = { main, openDepth, describeError };
