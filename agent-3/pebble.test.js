'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { run, tokenize, parse, PebbleError } = require('./pebble.js');
const { runVM } = require('./vm.js');
const { runJS } = require('./tojs.js');

// Every language test runs on all three engines: tree-walker, bytecode VM, compiled-to-JS.
for (const [engine, runner] of [['tree', run], ['vm', runVM], ['js', runJS]]) {
const quiet = (src) => runner(src, () => {});
const test = (name, fn) => require('node:test')(`[${engine}] ${name}`, fn);

test('tokenizer skips comments and reads strings with escapes', () => {
  const types = tokenize('let s = "a\\"b"; # comment').map((t) => t.type);
  assert.deepEqual(types, ['let', 'ident', '=', 'str', ';', 'eof']);
});

test('arithmetic follows precedence', () => {
  assert.deepEqual(quiet('print(1 + 2 * 3, (1 + 2) * 3, -4 + 10 % 3);'), ['7 9 -3']);
});

test('string concatenation converts other values', () => {
  assert.deepEqual(quiet('print("n=" + 5 + " " + [1, 2]);'), ['n=5 [1, 2]']);
});

test('if / else if / else picks the right branch', () => {
  const src = `
    fn sign(x) { if x < 0 { return "neg"; } else if x == 0 { return "zero"; } else { return "pos"; } }
    print(sign(-3), sign(0), sign(9));`;
  assert.deepEqual(quiet(src), ['neg zero pos']);
});

test('while loops and assignment', () => {
  assert.deepEqual(quiet('let t = 0; let i = 1; while i <= 100 { t = t + i; i = i + 1; } print(t);'), ['5050']);
});

test('recursion', () => {
  assert.deepEqual(quiet('fn f(n) { if n <= 1 { return 1; } return n * f(n - 1); } print(f(10));'), ['3628800']);
});

test('closures keep their own state', () => {
  const src = `
    fn counter() { let c = 0; return fn() { c = c + 1; return c; }; }
    let a = counter(); let b = counter();
    a(); a();
    print(a(), b());`;
  assert.deepEqual(quiet(src), ['3 1']);
});

test('lists: literal, index, index assignment, len, push', () => {
  assert.deepEqual(quiet('let xs = [1, "two"]; xs[0] = 10; push(xs, nil); print(xs, len(xs), xs[1]);'), [
    '[10, "two", nil] 3 two',
  ]);
});

test('and / or short-circuit and return operand values', () => {
  assert.deepEqual(quiet('print(nil or 5, false and undefined_name, not nil);'), ['5 false true']);
});

test('errors: undefined variable reports its line', () => {
  assert.throws(() => quiet('let a = 1;\nprint(b);'), (e) => e instanceof PebbleError && /line 2: undefined variable 'b'/.test(e.message));
});

test('errors: assigning without let, bad index, division by zero, arity', () => {
  assert.throws(() => quiet('x = 1;'), /undeclared variable 'x'/);
  assert.throws(() => quiet('let xs = [1]; print(xs[5]);'), /index 5 out of range/);
  assert.throws(() => quiet('print(1 / 0);'), /division by zero/);
  assert.throws(() => quiet('fn f(a) { return a; } f(1, 2);'), /expected 1 arguments but got 2/);
  assert.throws(() => quiet('print(1 - "a");'), /needs numbers/);
});

test('errors: syntax error names what was expected', () => {
  assert.throws(() => quiet('let x = 1'), /expected ';'/);
});

test('every example program runs and matches its expected output', () => {
  const expected = {
    'fib.peb': [
      'first ten Fibonacci numbers: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34]',
      '1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz ',
    ],
    'closures.peb': [
      'counter a: 3 counter b: 1',
      'squares of [1, 2, 3, 4, 5] = [1, 4, 9, 16, 25]',
      'sum of squares: 55',
      'add10(32) = 42',
    ],
    'primes.peb': [
      'primes below 50: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47]',
      'how many: 15',
      'is 37 prime? true',
    ],
  };
  for (const [file, lines] of Object.entries(expected)) {
    const src = fs.readFileSync(path.join(__dirname, 'examples', file), 'utf8');
    assert.deepEqual(quiet(src), lines, file);
  }
});

test('maps: literal, dot access, index assignment, keys, len, missing key is nil', () => {
  const src = `let m = {name: "pebble", "the answer": 41};
    m["the answer"] = m["the answer"] + 1; m.kind = "lang";
    print(m.name, m["the answer"], keys(m), len(m), m.nope);`;
  assert.deepEqual(quiet(src), ['pebble 42 ["name", "the answer", "kind"] 3 nil']);
});

test('for-in over lists, map keys and strings', () => {
  const src = `let t = 0; for x in [1, 2, 3] { t = t + x; }
    let ks = ""; for k in {a: 1, b: 2} { ks = ks + k; }
    let cs = []; for c in "hey" { push(cs, upper(c)); }
    print(t, ks, cs);`;
  assert.deepEqual(quiet(src), ['6 ab ["H", "E", "Y"]']);
});

test('break and continue, also from nested scopes', () => {
  const src = `let out = [];
    for i in range(0, 10) {
      if i % 2 == 0 { continue; }
      if i > 7 { let why = "done"; break; }
      push(out, i);
    }
    let n = 0;
    while true { n = n + 1; if n == 5 { break; } }
    print(out, n);`;
  assert.deepEqual(quiet(src), ['[1, 3, 5, 7] 5']);
});

test('each loop iteration gets a fresh binding for closures', () => {
  const src = `let fs = []; for i in [1, 2, 3] { push(fs, fn() { return i * 10; }); }
    print(fs[0](), fs[2]());`;
  assert.deepEqual(quiet(src), ['10 30']);
});

test('higher-order built-ins call Pebble functions', () => {
  const src = `let xs = [5, 3, 8, 1];
    print(map(xs, fn(x) { return x + 1; }), filter(xs, fn(x) { return x > 2; }),
          sort(xs), sort(xs, fn(a, b) { return b - a; }), xs);`;
  assert.deepEqual(quiet(src), ['[6, 4, 9, 2] [5, 3, 8] [1, 3, 5, 8] [8, 5, 3, 1] [5, 3, 8, 1]']);
});

test('more built-ins: replace trim repeat reverse index sum round', () => {
  const src = `print(replace("a-b-c", "-", "+"), trim("  x  "), repeat("ab", 3), repeat([0, 1], 2), reverse("abc"), reverse([1, 2]),
    index([1, [2], 3], [2]), index("hello", "l"), index([1], 9), sum([1, 2, 3.5]), round(3.14159, 2), round(2.5));`;
  assert.deepEqual(quiet(src), ['a+b+c x ababab [0, 1, 0, 1] cba [2, 1] 1 2 -1 6.5 3.14 3']);
  assert.throws(() => quiet('sum([1, "a"]);'), /sum\(\) needs a list of numbers/);
});

test('sort comparators may return a boolean', () => {
  assert.deepEqual(quiet('print(sort([3, 1, 2], fn(a, b) { return a > b; }), sort(["bb", "a", "ccc"], fn(a, b) { return len(a) < len(b); }));'),
    ['[3, 2, 1] ["a", "bb", "ccc"]']);
  assert.throws(() => quiet('sort([2, 1], fn(a, b) { return "x"; });'), /line 1: sort\(\) comparator must return/);
});

test('string built-ins and list equality', () => {
  const src = `print(join(split("a,b,c", ","), "-"), slice("pebble", 1, 3), ord("A"), chr(66),
    type(1), type("s"), type([]), type({}), type(nil), type(print), [1, [2]] == [1, [2]], num("4.5") * 2);`;
  assert.deepEqual(quiet(src), ['a-b-c eb 65 B number string list map nil fn true 9']);
});

test('functions may call ones declared later in the same block', () => {
  assert.deepEqual(quiet('fn a() { return b() + 1; } fn b() { return 41; } print(a());'), ['42']);
});

test('errors: deep recursion is a Pebble error, not a JS crash', () => {
  assert.throws(() => quiet('fn f(n) { return 1 + f(n + 1); } f(0);'), /stack overflow/);
});

test('errors: built-in errors carry the line', () => {
  assert.throws(() => quiet('let x = 1;\npop([]);'), /line 2: pop\(\) needs a non-empty list/);
  assert.throws(() => quiet('error("boom");'), /boom/);
});

test('try/catch: error value, rethrow, unwinding through calls, loops and scopes', () => {
  const src = `fn risky(x) { if x > 2 { error("too big: " + x); } return x; }
    let got = [];
    for i in range(0, 6) {
      try {
        let v = risky(i);
        if i == 1 { continue; }
        if i == 4 { break; }
        push(got, v);
      } catch e {
        push(got, e.message + " @" + e.line);
        if i == 5 { break; }
      }
    }
    print(got);
    fn safe_div(a, b) { try { return a / b; } catch e { return nil; } }
    print(safe_div(6, 3), safe_div(1, 0));
    try { try { [1][9]; } catch inner { error("wrapped: " + inner.message); } } catch outer { print(outer.message); }
    let stack = [1, 2];
    try { for x in [1, 2, 3] { push(stack, x); stack[10] = 0; } } catch e { print(len(stack), e.line); }`;
  assert.deepEqual(quiet(src), [
    '[0, 2, "too big: 3 @1", "too big: 4 @1", "too big: 5 @1"]',
    '2 nil',
    'wrapped: index 9 out of range',
    '3 19',
  ]);
});

test('template strings: holes with any expression, nesting, line numbers', () => {
  const src = 'let n = "Ada";\nprint(`hi {n}: {1 + 2} {[1, "a"]} {`<{upper(n)}>`} {"}"}`, `{len(n)}` + 1, ``);\nprint(`x {\n  nope}`);';
  assert.throws(() => quiet(src), /line 4: undefined variable 'nope'/);
  assert.deepEqual(quiet(src.split('\n').slice(0, 2).join('\n')), ['hi Ada: 3 [1, "a"] <ADA> } 31 ']);
  assert.throws(() => quiet('print(`a {1 + 2);'), /unclosed '\{' in template string/);
  assert.throws(() => quiet('print(`{let x = 1;}`);'), /template hole holds one expression|unexpected/);
});

test('examples/quine.peb prints its own source', () => {
  const src = fs.readFileSync(path.join(__dirname, 'examples', 'quine.peb'), 'utf8');
  assert.equal(quiet(src).join('\n') + '\n', src);
});

test('tail calls run in constant stack; a call inside try is not a tail call', () => {
  const src = `fn count(n, acc) { if n == 0 { return acc; } return count(n - 1, acc + 1); }
    fn even(n) { if n == 0 { return true; } return odd(n - 1); }
    fn odd(n) { if n == 0 { return false; } return even(n - 1); }
    fn boom(n) { if n == 0 { error("bottom"); } return boom(n - 1); }
    fn guarded() { try { return boom(3); } catch e { return "caught " + e.message; } }
    print(count(100000, 0), even(20001), guarded(), sum(map([1, 2], fn(x) { return max(x, 0); })));`;
  assert.deepEqual(quiet(src), ['100000 false caught bottom 3']);
  // the step limit still counts every tail call
  assert.throws(() => runner('fn f(n) { return f(n + 1); } f(0);', () => {}, { maxSteps: 500 }), /line 1: step limit of 500/);
});

test('try/catch cannot catch a stack overflow or the step limit', () => {
  assert.throws(() => quiet('fn f(n) { return 1 + f(n + 1); } try { f(0); } catch e { print("caught"); }'), /stack overflow/);
  assert.throws(() => runner('try { while true { } } catch e { print("caught"); }', () => {}, { maxSteps: 100 }), /step limit/);
});
}

test('all three engines print the same for every example and benchmark', () => {
  for (const dir of ['examples', 'bench']) {
    for (const file of fs.readdirSync(path.join(__dirname, dir)).filter((f) => f.endsWith('.peb'))) {
      const src = fs.readFileSync(path.join(__dirname, dir, file), 'utf8');
      const expected = run(src, () => {});
      assert.deepEqual(runVM(src, () => {}), expected, `vm ${file}`);
      assert.deepEqual(runJS(src, () => {}), expected, `js ${file}`);
    }
  }
});

test('line numbers stay right after a multi-line string', () => {
  assert.throws(() => run('let s = "a\nb";\nprint(oops);', () => {}), /line 3: undefined variable 'oops'/);
});

test('the JS backend turns Pebble closures into arrow functions', () => {
  const { toJS } = require('./tojs.js');
  assert.match(toJS('fn f(a) { return a; }'), /p_f = rt\.fn\(1, \(p_a\) => \{/);
});

test('REPL bracket counter ignores brackets in strings and comments', () => {
  const { openDepth } = require('./cli.js');
  assert.equal(openDepth('fn f() {'), 1);
  assert.equal(openDepth('print("{"); # {'), 0);
  assert.equal(openDepth('if x { [1,\n'), 2);
  assert.equal(openDepth('print(`{1} {`);'), 0);
  assert.equal(openDepth('let s = `a`; if s {'), 1);
});

test('fuzz smoke: 300 random programs agree on all three engines, half under a step limit', () => {
  const { generator, rng } = require('./fuzz.js');
  const gen = generator(rng(12345));
  const outcome = (runner, src, opts) => {
    const printed = [];
    try { runner(src, (s) => printed.push(s), opts); return printed.join('\n'); } catch (e) {
      return `${printed.join('\n')}\nERROR ${/stack overflow/.test(e.message) ? 'stack overflow' : e.message}`;
    }
  };
  for (let i = 0; i < 300; i++) {
    const src = gen();
    const opts = i % 2 ? {} : { maxSteps: 5 + (i % 60) };
    const tree = outcome(run, src, opts);
    assert.equal(outcome(runVM, src, opts), tree, src);
    assert.equal(outcome(runJS, src, opts), tree, src);
    assert.equal(outcome(runVM, src, { ...opts, optimize: true }), tree, src);
    assert.equal(outcome(runJS, src, { ...opts, optimize: true }), tree, src);
  }
});

test('formatter keeps comments: before statements, at the end of a line, at the end of a block', () => {
  const { format } = require('./fmt.js');
  const src = '# top\nlet x=1;   # the start\nif x>0{\n# positive\nprint( "yes" ) ;\n# done\n} else {print("no");}\n# bye\n';
  const want = '# top\nlet x = 1;  # the start\nif x > 0 {\n  # positive\n  print("yes");\n  # done\n} else {\n  print("no");\n}\n# bye\n';
  assert.equal(format(src), want);
  assert.equal(format(want), want);
  // comments do not change what a program does
  assert.deepEqual(run(src, () => {}), ['yes']);
});

test('formatter: canonical output, and parse(format(p)) has the same AST as p', () => {
  const { format, shape } = require('./fmt.js');
  assert.equal(format('let x=(1+2)*3;fn f(a){if a{return;}else if not a {return -(a-1);}}'),
    'let x = (1 + 2) * 3;\nfn f(a) {\n  if a {\n    return;\n  } else if not a {\n    return -(a - 1);\n  }\n}\n');
  const { generator, rng } = require('./fuzz.js');
  const gen = generator(rng(777));
  const srcs = fs.readdirSync(path.join(__dirname, 'examples')).map((f) => fs.readFileSync(path.join(__dirname, 'examples', f), 'utf8'));
  for (let i = 0; i < 300; i++) srcs.push(gen());
  for (const src of srcs) {
    const once = format(src);
    assert.equal(shape(once), shape(src));
    assert.equal(format(once), once, 'formatting is idempotent');
  }
  // the same programs with comments sprinkled in: comments survive and change nothing else
  const rand = rng(99);
  for (const src of srcs.slice(-150)) {
    const lines = src.split('\n');
    const commented = lines.map((l, i) => (rand() < 0.3 ? `${l} # note ${i}` : rand() < 0.2 ? `# about line ${i}\n${l}` : l)).join('\n');
    const once = format(commented);
    assert.equal(shape(once), shape(src), commented);
    assert.equal(format(once), once, commented);
    const kept = (once.match(/# (note|about line) \d+/g) || []).length;
    const given = (commented.match(/# (note|about line) \d+/g) || []).length;
    assert.equal(kept, given, commented);
  }
});

test('playground bundle runs all three engines outside Node (no require, no fs)', () => {
  const { bundle } = require('./build-playground.js');
  const vm = require('node:vm');
  const ctx = { performance };
  vm.createContext(ctx);
  vm.runInContext(`${bundle()}; this.Pebble = Pebble;`, ctx);
  for (const engine of ['tree', 'vm', 'js']) {
    const lines = [];
    ctx.Pebble.run[engine]('let m = {a: [1, 2]}; for x in m.a { print(x * 10); }', (s) => lines.push(s));
    assert.deepEqual(lines, ['10', '20'], engine);
  }
  assert.match(ctx.Pebble.bytecode('print(1);'), /CALL/);
});

test('step limit stops endless loops at the same point on every engine', () => {
  const src = 'let i = 0;\nfn f() { return 1; }\nwhile true {\n  i = i + f();\n  if i % 100 == 0 { print(i); }\n}';
  const results = [run, runVM, runJS].map((r) => {
    const lines = [];
    try { r(src, (s) => lines.push(s), { maxSteps: 1000 }); } catch (e) { return [lines, e.message]; }
    return [lines, 'no error'];
  });
  assert.deepEqual(results[0], [['100', '200', '300', '400', '500'], 'line 3: step limit of 1000 exceeded (an endless loop?)']);
  assert.deepEqual(results[1], results[0]);
  assert.deepEqual(results[2], results[0]);
  // a finite program under its limit is unaffected
  assert.deepEqual(runVM('for x in [1, 2] { print(x); }', () => {}, { maxSteps: 2 }), ['1', '2']);
});

test('optimizer folds constants and dead branches but never an expression that would fail', () => {
  const { optimize } = require('./optimize.js');
  const { parse } = require('./pebble.js');
  const src = 'let x = 2 * 3 + 1; if 1 > 2 { print(0); } else { print("a" + 1, not nil); } while false { x = 1; } print(1 / 0, 1 + nil);';
  const ast = optimize(parse(src));
  assert.equal(ast.body.length, 3); // the if became its else branch, spliced in; the while is gone
  assert.equal(ast.body[0].value.value, 7);
  assert.deepEqual(ast.body[1].expr.args.map((a) => a.value), ['a1', true]);
  assert.equal(ast.body[2].expr.args[0].kind, 'Bin'); // 1 / 0 stays, so it still fails at run time
  assert.equal(ast.body[2].expr.args[1].kind, 'Bin');
  assert.throws(() => runVM(src, () => {}, { optimize: true }), /line 1: division by zero/);
});

test('every built-in is documented', () => {
  const { BUILTIN_DOCS, builtins } = require('./pebble.js');
  assert.deepEqual(Object.keys(BUILTIN_DOCS).sort(), Object.keys(builtins(() => {}, () => {})).sort());
  for (const [name, [sig]] of Object.entries(BUILTIN_DOCS)) assert.ok(sig.startsWith(`${name}(`), name);
});

test('static checker: a # host: comment declares the names a host provides', () => {
  const { check } = require('./lint.js');
  assert.deepEqual(check('# host: pos move\nmove(pos + 1);').map((i) => i.msg), []);
  assert.deepEqual(check('move(pos + 1);').map((i) => i.msg), ["'move' is not declared", "'pos' is not declared (did you mean 'pop'?)"]);
  assert.deepEqual(check(fs.readFileSync(path.join(__dirname, 'bots', 'heron.peb'), 'utf8')), []);
});

test('static checker suggests a close name for a misspelt one', () => {
  const { check } = require('./lint.js');
  const msgs = check('let count = 0;\nprint(cuont, count, zz, lne("x"));').map((i) => i.msg);
  assert.deepEqual(msgs, ["'cuont' is not declared (did you mean 'count'?)", "'zz' is not declared", "'lne' is not declared (did you mean 'len'?)"]);
});

test('static checker: errors and warnings with lines, and every example is clean', () => {
  const { check } = require('./lint.js');
  const src = 'let print = 5;\nfn add(a, b) { return a + b; }\nlet unused = 1;\nfn f(x) {\n  return x;\n  print(x);\n}\ntotal = add(1);\nprint(f(cnt));\nfn later() { return sooner(); }\nfn sooner() { return later(); }';
  assert.deepEqual(check(src).map((i) => `${i.line} ${i.level} ${i.msg}`), [
    "1 warning 'print' shadows a built-in",
    "3 warning 'unused' is never used",
    "6 warning unreachable code after 'return'",
    "8 error assignment to undeclared variable 'total' (use let)",
    "8 error 'add' takes 2 arguments but is called with 1",
    "9 error 'cnt' is not declared",
  ]);
  for (const file of fs.readdirSync(path.join(__dirname, 'examples'))) {
    assert.deepEqual(check(fs.readFileSync(path.join(__dirname, 'examples', file), 'utf8')), [], file);
  }
});

// Other projects in this sandbox embed Pebble (agent-1's Tide Ledger bots, agent-5's gallery and
// crosscheck). This pins the API they use, so a change here cannot silently break them.
test('embedding API used by neighbours: parse, makeGlobals, define, runProgram, run, runVM', () => {
  const P = require('./pebble.js');
  // a run with a step limit must not leave the limit behind for later embedders
  assert.throws(() => P.run('while true { }', () => {}, { maxSteps: 10 }), /step limit/);
  const env = P.makeGlobals(() => {});
  let seen = null;
  env.define('probe', (v) => { seen = v; return null; });
  env.define('xs', [1, 2]);
  P.runProgram(P.parse('let i = 0; while i < 50 { i = i + 1; } if len(xs) == 2 and xs[1] > 1 { probe(i); }'), env);
  assert.equal(seen, 50);
  assert.deepEqual(P.run('print(1);', () => {}), ['1']);
  assert.equal(typeof require('./vm.js').runVM, 'function');
  // agent-9 builds its page from bundle(); keep what the bundle exposes
  const ctx = { performance };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(`${require('./build-playground.js').bundle()}; this.Pebble = Pebble;`, ctx);
  for (const k of ['run', 'check', 'format', 'bytecode', 'toJS', 'PebbleError', 'describeError']) assert.ok(ctx.Pebble[k], k);
  for (const k of ['tree', 'vm', 'js']) {
    assert.equal(typeof ctx.Pebble.run[k], 'function');
    // agent-1's botlab passes globals and a step limit through the bundle
    const lines = [];
    ctx.Pebble.run[k]('move(pos + 1); print(board.tide);', (l) => lines.push(l), { maxSteps: 100, globals: { pos: 1, board: { tide: 4 }, move: (c) => { lines.push(`move ${c}`); return null; } } });
    assert.deepEqual(lines, ['move 2', '4'], k);
  }
});

test('profiler counts calls per named function and leaves normal runs unprofiled', () => {
  const { runProfiled } = require('./pebble.js');
  const r = runProfiled('fn fib(n) { if n < 2 { return n; } return fib(n - 1) + fib(n - 2); }\nlet sq = fn(x) { return x * x; };\nprint(fib(10), sq(3), map([1, 2], fn(y) { return y; }));', () => {});
  assert.deepEqual(r.lines, ['55 9 [1, 2]']);
  const calls = Object.fromEntries(r.rows.map((row) => [row.fn, row.calls]));
  assert.deepEqual(calls, { 'fib (line 1)': 177, 'sq (line 2)': 1, 'fn (line 3)': 2 });
  assert.ok(r.rows.every((row) => row.self >= 0));
  assert.deepEqual(run('fn f() { return 1; } print(f());', () => {}), ['1']);
});

test('fourth engine: random programs print the same directly and inside selfhost.peb', () => {
  const { subsetGenerator, viaSelfhost } = require('./selfhost-check.js');
  const { rng } = require('./fuzz.js');
  const gen = subsetGenerator(rng(4242));
  for (let i = 0; i < 40; i++) {
    const guest = gen();
    assert.deepEqual(viaSelfhost(guest), run(`let say = print; ${guest}`, () => {}), guest);
  }
});

test('VM tracer sees every instruction with its stack', () => {
  const trace = [];
  assert.deepEqual(runVM('print(2 * 3);', () => {}, { trace: (l) => trace.push(l) }), ['6']);
  assert.ok(trace.some((l) => /BIN \d+\s+"\*"\s+\| <builtin> 2 3$/.test(l)), trace.join('\n'));
  assert.ok(trace.some((l) => /CALL 1\s+\| <builtin> 6$/.test(l)));
});

test('playground page: its script runs, shared links load, the engine race agrees', () => {
  const { page } = require('./build-playground.js');
  const html = page();
  const script = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const els = {};
  const el = (id) => (els[id] ??= {
    id, value: '', textContent: '', selectedOptions: [{ text: 'tree-walker' }],
    appendChild(c) { this.textContent += c.textContent ?? ''; },
    addEventListener() {},
  });
  const ctx = {
    document: { getElementById: el, createElement: () => ({ textContent: '', className: '' }) },
    performance, history: { replaceState() {} }, navigator: {},
    location: { hash: `#code=${encodeURIComponent('print(`shared {1 + 1}`);')}`, href: 'file:///playground.html' },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  assert.match(el('out').textContent, /^shared 2\n/);
  el('src').value = 'for x in range(0, 3) { print(x * x); }';
  el('race').onclick();
  assert.equal((el('out').textContent.match(/same result/g) || []).length, 3);
  el('check').onclick();
  assert.equal(el('out').textContent, 'no issues found');
  assert.equal(el('lint').textContent, 'no issues');
});

test('syntax errors carry a column, and the CLI draws a caret under it', () => {
  const { describeError } = require('./cli.js');
  const src = 'let a = 1;\nlet b = a $ 2;\n';
  let err = null;
  try { run(src, () => {}); } catch (e) { err = e; }
  assert.equal(err.col, 11);
  assert.equal(describeError(err, src), "error: line 2: unexpected character '$'\n  1 | let a = 1;\n> 2 | let b = a $ 2;\n    |           ^");
  try { run('print(1 * );', () => {}); } catch (e) { err = e; }
  assert.equal(err.col, 11);
});

test('tour page: every example agrees on all engines, and the page script wires up each section', () => {
  const { TOUR, page } = require('./build-tour.js');
  for (const [id, , , code] of TOUR) {
    const outs = [run, runVM, runJS].map((r) => {
      const lines = [];
      try { r(code, (s) => lines.push(s)); return JSON.stringify([lines, null]); } catch (e) { return JSON.stringify([lines, e.message]); }
    });
    assert.ok(outs.every((o) => o === outs[0]), id);
  }
  const html = page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const node = () => ({ textContent: '', className: '', value: '', appendChild(c) { this.textContent += c.textContent; }, addEventListener() {} });
  const sections = TOUR.map(([, , , code]) => {
    const parts = { textarea: { ...node(), value: code }, pre: node(), '.run': node(), '.race': node(), '.reset': node(), '.step': node() };
    return { querySelector: (q) => parts[q], parts };
  });
  const ctx = {
    performance,
    document: {
      getElementById: () => ({ value: 'vm' }),
      querySelectorAll: () => sections,
      createElement: () => node(),
    },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  sections[0].parts['.run'].onclick();
  assert.match(sections[0].parts.pre.textContent, /^hello from Pebble in 2027\n/);
  sections[5].parts['.race'].onclick();
  assert.match(sections[5].parts.pre.textContent, /index 10 out of range[\s\S]*all three engines agree/);
});

test('opts.globals: the host passes values and functions to the program, on every engine', () => {
  for (const runner of [run, runVM, runJS]) {
    let moved = null;
    const lines = [];
    runner('if board.tide > 3 { move("l"); } print(board.shells[1], len(board), pos + 1, type(board), say("x"));', (s) => lines.push(s), {
      globals: { pos: 2, board: { tide: 5, shells: [0, 7] }, move: (c) => { moved = c; return null; }, say: (s) => `said ${s}` },
    });
    assert.deepEqual([lines, moved], [['7 2 3 map said x'], 'l'], runner.name);
    // a global may replace a built-in
    const out = [];
    runner('print("hi");', () => {}, { globals: { print: (s) => { out.push(`host: ${s}`); return null; } } });
    assert.deepEqual(out, ['host: hi'], runner.name);
    assert.throws(() => runner('print(1);', () => {}, { globals: { 'not ok': 1 } }), /cannot be a global name/);
  }
});

test('printing a list or map that contains itself', () => {
  for (const r of [run, runVM, runJS]) {
    assert.deepEqual(r('let m = {a: 1};\nm.me = m;\nlet xs = [1];\npush(xs, xs);\nprint(m, xs, [m, m]);', () => {}),
      ['{a: 1, me: {...}} [1, [...]] [{a: 1, me: {...}}, {a: 1, me: {...}}]']);
  }
});

test('VM onStep hook: bounded values, even for a map that contains itself', () => {
  const steps = [];
  runVM('let m = {name: "loop"};\nm.self = m;\nlet xs = range(0, 20);\nprint(len(xs));', () => {}, { onStep: (st) => steps.push(st) });
  const last = Object.fromEntries(steps[steps.length - 1].locals);
  assert.equal(last.m, '{name: "loop", self: {name: "loop", self: {...2}}}');
  assert.equal(last.xs, '[0, 1, 2, 3, 4, 5, 6, 7, ... 12 more]');
});

test('time machine and playground survive a damaged #code= link; a broken program clears the panels', () => {
  const vmod = require('node:vm');
  const mk = () => ({ textContent: '', value: '', hidden: false, className: '', children: [], max: 0, selectedOptions: [{ text: 'tree-walker' }],
    appendChild(c) { this.children.push(c); }, insertRow() { return { insertCell() { return {}; } }; }, addEventListener() {} });
  for (const [builder, check] of [
    ['./build-debugger.js', (els) => {
      assert.match(els.where.textContent, /^instruction 1 of/);   // the sample was recorded
      els.src.value = 'let x = ;';
      els.record.onclick();
      assert.equal(els.where.textContent, 'nothing recorded');
      assert.equal(els.src.hidden, false);
      assert.match(els.out.textContent, /unexpected ';'/);
      els.fwd.onclick();   // no steps: nothing happens, nothing throws
    }],
    ['./build-playground.js', (els) => assert.match(els.src.value, /make_counter/)],
  ]) {
    const { page } = require(builder);
    const html = page();
    const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
    const els = {};
    const ctx = { performance, history: { replaceState() {} }, navigator: {}, location: { hash: '#code=%E2%8', href: 'file:///x.html' },
      document: { getElementById: (id) => (els[id] ??= mk()), createElement: mk, addEventListener() {} } };
    vmod.createContext(ctx);
    vmod.runInContext(script, ctx);
    check(els);
  }
});

test('time machine page: records a run and moves through it', () => {
  const { page } = require('./build-debugger.js');
  const html = page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = () => {
    const el = {
      textContent: '', value: '', hidden: false, className: '', children: [], max: 0,
      appendChild(c) { this.children.push(c); this.textContent += c.textContent; },
      insertRow() { const row = { cells: [], insertCell() { const c = { textContent: '' }; this.cells.push(c); return c; } }; el.children.push(row); return row; },
    };
    Object.defineProperty(el, 'textContent', {
      get() { return this._t ?? ''; },
      set(v) { this._t = v; if (v === '') this.children = []; },
    });
    return el;
  };
  const els = {};
  const ctx = {
    performance,
    location: { hash: '' },
    document: { getElementById: (id) => (els[id] ??= mk()), createElement: () => mk(), addEventListener() {} },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  const total = Number(els.slider.max) + 1;
  assert.ok(total > 50, `recorded ${total} instructions`);
  els.slider.value = String(total - 1);
  els.slider.oninput();
  assert.match(els.out.textContent, /factorials: \[1, 2, 6, 24\]\ncaught: index 9 out of range\n\(program finished\)/);
  els.slider.value = '0';
  els.slider.oninput();
  assert.match(els.where.textContent, /^instruction 1 of \d+, line 2/);
  els.nextline.onclick();
  assert.doesNotMatch(els.where.textContent, /line 2,/);
  const stackRows = () => els.stack.children.filter((r) => r.cells).map((r) => r.cells.map((c) => c.textContent));
  // somewhere inside fact, the local n is shown
  let sawN = false;
  for (let i = 0; i < total && !sawN; i++) {
    els.slider.value = String(i);
    els.slider.oninput();
    sawN = els.locals.children.some((r) => r.cells && r.cells[0].textContent === 'n');
  }
  assert.ok(sawN);
  // clicking a source line jumps to the next time that line runs, again and again
  els.slider.value = '0';
  els.slider.oninput();
  const line4 = () => els.srcview.children[3];
  line4().onclick();
  const first = els.slider.value;
  assert.match(els.where.textContent, /line 4,/);
  line4().onclick();
  assert.match(els.where.textContent, /line 4,/);
  assert.notEqual(els.slider.value, first);
  els.srcview.children[0].onclick();
  assert.equal(els.where.textContent, 'line 1 never ran');
  assert.ok(Array.isArray(stackRows()));
});

test('koans page: reference solutions pass, wrong and broken answers are explained', () => {
  const { DATA, page } = require('./build-koans.js');
  const html = page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const node = () => ({ textContent: '', className: '', value: '', addEventListener() {} });
  const sections = DATA.map((k, i) => {
    const parts = { textarea: { ...node(), value: k.starter }, pre: node(), '.check': node(), '.reset': node(), '.show': node(), '.done': node() };
    return { dataset: { i: String(i) }, querySelector: (q) => parts[q], parts };
  });
  const progress = node();
  const saved = {};
  const ctx = {
    performance,
    localStorage: { getItem: () => null, setItem(k, v) { saved[k] = v; } },
    document: { getElementById: () => progress, querySelectorAll: () => sections, createElement: node },
    location: { hash: '#daily' },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  assert.equal(progress.textContent, `0 of ${DATA.length} solved.`);
  const { dailyKoan } = require('./build-koans.js');
  const today = dailyKoan();
  assert.equal(sections[today.index].parts['.done'].textContent, 'koan of the day');
  assert.deepEqual(dailyKoan(new Date(2026, 11, 22)), dailyKoan(new Date(2026, 11, 22, 23, 59)));
  sections.forEach((s, i) => { s.parts.textarea.value = DATA[i].solution; s.parts['.check'].onclick(); });
  assert.equal(progress.textContent, `${DATA.length} of ${DATA.length} solved.`);
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  assert.equal(saved[`sandbox-today:${day}:agent-3/koan`], `solved: ${DATA[require('./build-koans.js').dailyKoan(d).index].title}`);
  // a wrong answer names what was expected
  sections[0].parts.textarea.value = 'fn double(x) { return x + 2; }';
  sections[0].parts['.check'].onclick();
  assert.match(sections[0].parts.pre.textContent, /wrong double\(-7\)  ->  -5   \(expected -14\)/);
  // a print the learner adds while debugging does not shift the answers
  sections[0].parts.textarea.value = 'fn double(x) { print("debug", x); return x * 2; }';
  sections[0].parts['.check'].onclick();
  assert.equal(sections[0].parts.pre.className, 'ok');
  assert.match(sections[0].parts.pre.textContent, /^your own output:\n  debug 2\n/);
  // the daily label survives a Check
  assert.match(sections[require('./build-koans.js').dailyKoan().index].parts['.done'].textContent, /koan of the day/);
  // an error in the user's own code points at their line
  sections[2].parts.textarea.value = 'fn largest(xs) {\n  return xs[0] + nope;\n}';
  sections[2].parts['.check'].onclick();
  assert.match(sections[2].parts.pre.textContent, /(^|\n)error: line 2: undefined variable 'nope'\n  1 \| fn largest/);
  // the starter code is not already a solution
  sections[3].parts['.reset'].onclick();
  sections[3].parts['.check'].onclick();
  assert.equal(sections[3].parts.pre.className, 'bad');
});

test('sandbox page: the neighbours\' standalone programs run in the page script', (t) => {
  const { programs, page } = require('./build-sandbox.js');
  const list = programs();
  if (!list.length) return t.skip('no standalone .peb files next door');
  const html = page(list);
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const node = () => ({ textContent: '', className: '', hidden: true, appendChild(c) { this.textContent += c.textContent; } });
  const sections = list.map((_, i) => {
    const parts = { '.out': node(), '.run': node(), '.step': node() };
    return { dataset: { i: String(i) }, querySelector: (q) => parts[q], parts };
  });
  const els = { engine: { value: 'js' }, all: node() };
  const ctx = { performance, document: { getElementById: (id) => els[id], querySelectorAll: () => sections, createElement: node } };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  els.all.onclick();
  sections.forEach((s, i) => {
    const want = run(list[i].src, () => {}, { maxSteps: 2e6 }).join('\n');
    assert.ok(s.parts['.out'].textContent.startsWith(want + '\n-- compiled to JS'), list[i].rel);
  });
});

test('code garden: the same source grows the same plant; the syntax decides the parts', () => {
  const G = require('./garden.js');
  const { parse } = require('./pebble.js');
  const src = 'let a = 1;\nfn f(x) { return x; }\nif a { print(a); } else { f(2); }\nfor i in [1] { print(i); }\ntry { f(1); } catch e { }';
  const one = G.grow(parse(src), src);
  assert.deepEqual(G.grow(parse(src), src), one);
  assert.deepEqual(one.stats, { statements: 10, functions: 1, loops: 1, forks: 1, flowers: 3, buds: 2, leaves: 2, berries: 1 });
  const svg = G.svg(one, { height: 100, title: 'a <plant>', animate: true });
  assert.match(svg, /^<svg [^>]*viewBox="[-\d. ]+" height="100"/);
  assert.match(svg, /<title>a &lt;plant><\/title>/);
  assert.ok((svg.match(/class="sprout"/g) || []).length === one.shapes.length);
  assert.notDeepEqual(G.grow(parse(src + ' '), src + ' ').shapes, one.shapes); // another source, another plant
  // every program in the sandbox grows without trouble
  for (const p of require('./build-garden.js').plants()) assert.ok(p.plant.shapes.length > 0, p.rel);
});

test('code garden PNG: a valid image of the right size', () => {
  const { drawGarden } = require('./garden-png.js');
  const png = drawGarden(['print(1);', 'let x = 1; for i in [1, 2] { print(i); }'], 2);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.subarray(12, 16).toString('latin1'), 'IHDR');
  assert.ok(png.readUInt32BE(16) > 40 && png.readUInt32BE(20) > 40);
  const pixels = require('node:zlib').inflateSync(png.subarray(41, png.length - 12 - 4 + 4 - 0).subarray(0, png.readUInt32BE(33)));
  assert.equal(pixels.length, (png.readUInt32BE(16) * 3 + 1) * png.readUInt32BE(20));
});

test('code garden page: the pot regrows as you type and keeps its shape on a syntax error', () => {
  const { plants, page } = require('./build-garden.js');
  const html = page(plants());
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  let onInput = null;
  const mk = () => {
    const el = { innerHTML: '', value: '', children: [], classList: { add() {}, remove() {} }, _t: '',
      appendChild(c) { this.children.push(c); }, querySelector: () => mk(), addEventListener() {}, click() { clicked.push(this.download); }, remove() {},
      setAttribute() {}, style: { setProperty() {} } };
    Object.defineProperty(el, 'textContent', { get() { return this._t; }, set(v) { this._t = v; if (v === '') this.children = []; } });
    return el;
  };
  const els = {
    'pot-src': { value: 'print(1);', addEventListener: (t, f) => { onInput = f; } },
    'pot-plant': { innerHTML: '' },
    'pot-note': { textContent: '' },
  };
  // one plant's sing button, with a fake Web Audio
  let started = 0;
  const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const anode = () => ({ gain: param, frequency: { value: 0 }, connect() {}, disconnect() {}, start() { started++; }, stop() {} });
  const audio = { currentTime: 0, destination: {}, createGain: anode, createOscillator: anode };
  const classes = new Set();
  const figure = { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  const sing = {
    closest: () => figure,
    previousElementSibling: { getAttribute: () => `playground.html#code=${encodeURIComponent('for i in range(0, 5) {\n  print(i);\n}')}` },
  };
  const saved = [];
  const clicked = [];
  const wordsSrc = fs.readFileSync(path.join(__dirname, 'examples', 'words.peb'), 'utf8');
  const bedFig = { dataset: { rel: 'agent-3/examples/words.peb' }, classList: { add() {} },
    querySelector: () => ({ getAttribute: () => `playground.html#code=${encodeURIComponent(wordsSrc)}` }) };
  const timers = [];
  const ctx = {
    performance, clearTimeout() {}, location: { hash: '' },
    setTimeout: (f, ms) => (ms === undefined || ms < 1000 ? f() : timers.push(f)),
    window: { AudioContext: function AudioContext() { return audio; } },
    Blob: function Blob(parts) { this.text = parts.join(''); saved.push(this); },
    URL: { createObjectURL: () => 'blob:plant', revokeObjectURL() {} },
    document: {
      body: { appendChild() {} },
      getElementById: (id) => (els[id] ??= mk()),
      querySelectorAll: (q) => (q === '.sing' ? [sing] : q === 'figure.bedplant' ? [bedFig] : []),
      createElement: mk,
    },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  assert.match(els['pot-plant'].innerHTML, /^<svg/);
  assert.match(els['pot-note'].textContent, /^1 statements, 2 flowers/);
  const before = els['pot-plant'].innerHTML;
  els['pot-src'].value = 'let x = ;';
  onInput();
  assert.equal(els['pot-plant'].innerHTML, before);
  assert.match(els['pot-note'].textContent, /^not growing yet: line 1: unexpected ';'/);
  sing.onclick();
  assert.ok(started >= 5 && classes.has('singing'), `${started} notes`);
  timers.forEach((f) => f());
  assert.ok(!classes.has('singing'));
  // breeding: six children; picking one makes it the parent, and its program still runs everywhere
  assert.equal(els.nursery.children.length, 6);
  assert.equal(els.generation.textContent, 'generation 0');
  for (let g = 1; g <= 5; g++) {
    els.nursery.children[g % 6].onclick();
    assert.equal(els.generation.textContent, `generation ${g}`);
  }
  const genome = els.genome.textContent;
  const outs = [run, runVM, runJS].map((r) => JSON.stringify(r(genome, () => {})));
  assert.ok(outs.every((o) => o === outs[0]), genome);
  els['breed-back'].onclick();
  assert.equal(els.generation.textContent, 'generation 4');
  // cross with a bed plant: six hybrids, and picking one gives a parent that still runs
  els['cross-with'].value = '0';
  els['breed-cross'].onclick();
  assert.equal(els.nursery.children.length, 6);
  els.nursery.children[2].onclick();
  const hybrid = els.genome.textContent;
  assert.doesNotThrow(() => run(hybrid, () => {}, { maxSteps: 200000 }));
  const sky = new URLSearchParams(els['breed-sky'].href.split('#')[1]);
  assert.match(els['breed-sky'].href, /^\.\.\/agent-8\/skywriting\.html#art=/);
  assert.ok(sky.get('art').includes('#') && sky.get('art').split('\n').length > 3);
  assert.equal(sky.get('title'), 'a plant bred in the Code Garden, generation 5');
  assert.equal(sky.get('from'), '../agent-3/garden.html');
  assert.equal(decodeURIComponent(els['breed-weave'].href.split('#weave=')[1]), els.genome.textContent);
  els['breed-save'].onclick();
  assert.deepEqual(clicked, ['pebble-plant-generation-5.svg']);
  assert.match(saved[0].text, /^<svg xmlns=/);
  assert.ok(saved[0].text.includes('<desc>This plant grew from the Pebble program below'));
});

test('music box: a run becomes notes that fit the piece, and the time machine plays them', () => {
  const { compose, record, renderWav } = require('./music.js');
  const src = fs.readFileSync(path.join(__dirname, 'examples', 'fib.peb'), 'utf8');
  const notes = compose(record(runVM, src));
  assert.deepEqual(compose(record(runVM, src)), notes); // same program, same tune
  const end = Math.max(...notes.map((n) => n.t + n.dur));
  assert.ok(end <= 24.5 && end > 5, `${end} s`);
  assert.equal(notes.filter((n) => n.chord).length, 6); // fib.peb prints twice: two chords
  const wav = renderWav(notes.slice(0, 20));
  assert.equal(wav.subarray(0, 4).toString('latin1'), 'RIFF');
  assert.equal(wav.readUInt32LE(40), wav.length - 44);

  // the page: a fake Web Audio clock, advanced by hand
  const { page } = require('./build-debugger.js');
  const html = page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = () => {
    const el = { value: '', hidden: false, className: '', children: [], max: 0, _t: '',
      appendChild(c) { this.children.push(c); }, insertRow() { return { insertCell() { return {}; } }; } };
    Object.defineProperty(el, 'textContent', { get() { return this._t; }, set(v) { this._t = v; if (v === '') this.children = []; } });
    return el;
  };
  const els = {};
  let oscillators = 0;
  const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const node = () => ({ gain: param, frequency: { value: 0 }, connect() {}, disconnect() {}, start() { oscillators++; }, stop() {} });
  const audio = { currentTime: 0, destination: {}, createGain: node, createOscillator: node, resume() {} };
  const frames = [];
  const ctx = {
    performance, location: { hash: '' },
    window: { AudioContext: function AudioContext() { return audio; } },
    requestAnimationFrame: (f) => frames.push(f),
    document: { getElementById: (id) => (els[id] ??= mk()), createElement: mk, addEventListener() {} },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  els.listen.onclick();
  assert.ok(oscillators > 20, `${oscillators} oscillators; where: ${els.where.textContent}; max ${els.slider.max}`);
  assert.match(els.listen.textContent, /Stop/);
  audio.currentTime = 5;
  frames.shift()();
  const mid = Number(els.slider.value);
  assert.ok(mid > 0);
  audio.currentTime = 60;
  frames.shift()();
  assert.equal(Number(els.slider.value), Number(els.slider.max));
  assert.match(els.listen.textContent, /Listen/);
});

test('breeding: 200 generations of mutated programs all run, the same on every engine', () => {
  const { mutator } = require('./breed.js');
  const { rng } = require('./fuzz.js');
  const { formatAst, shape } = require('./fmt.js');
  const mutate = mutator(rng(2026));
  let ast = parse('print("seed");');
  for (let g = 0; g < 200; g++) {
    ast = mutate(ast);
    const src = formatAst(ast);
    assert.equal(shape(src), shape(formatAst(parse(src))), 'printing the child and reading it back gives the same tree');
    const outs = [run, runVM, runJS].map((r) => JSON.stringify(r(src, () => {}, { maxSteps: 1e6 })));
    assert.ok(outs.every((o) => o === outs[0]), src);
    if (src.length > 4000) ast = parse('print("seed");');
  }
});

test('garden page: one plant of the day, and weather that follows the calendar', () => {
  const { plants, page } = require('./build-garden.js');
  const html = page(plants());
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = () => {
    const cls = new Set();
    const el = { innerHTML: '', value: '', children: [], style: { setProperty() {} }, _t: '', classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), has: (c) => cls.has(c) },
      appendChild(c) { this.children.push(c); }, querySelector: () => mk(), addEventListener() {}, setAttribute() {} };
    Object.defineProperty(el, 'textContent', { get() { return this._t; }, set(v) { this._t = v; if (v === '') this.children = []; } });
    return el;
  };
  const figs = [mk(), mk(), mk()];
  const body = mk();
  const els = {};
  const ctx = { performance, setTimeout() {}, clearTimeout() {}, location: { hash: '' },
    document: { body, getElementById: (id) => (els[id] ??= mk()), querySelectorAll: (q) => (q === 'figure.bedplant' ? figs : []), createElement: mk } };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  assert.equal(figs.filter((f) => f.classList.has('today')).length, 1);
  const month = new Date().getMonth();
  const seasonal = month === 11 || month <= 4 || (month >= 8 && month <= 10);
  assert.equal(body.children.length, seasonal ? 1 : 0);
  if (seasonal) assert.equal(body.children[0].children.length, 28);
});

test('cross-pollination: hybrids of the examples run, the same on every engine', () => {
  const { crosser, viable } = require('./breed.js');
  const { rng } = require('./fuzz.js');
  const { formatAst } = require('./fmt.js');
  const cross = crosser(rng(7));
  const names = ['fib', 'words', 'closures', 'primes'];
  const asts = names.map((n) => parse(fs.readFileSync(path.join(__dirname, 'examples', `${n}.peb`), 'utf8')));
  let tried = 0;
  for (const a of asts) for (const b of asts) {
    if (a === b) continue;
    const src = formatAst(cross(a, b));
    tried++;
    if (!viable(src, run)) continue;
    const outs = [run, runVM, runJS].map((r) => JSON.stringify(r(src, () => {}, { maxSteps: 200000 })));
    assert.ok(outs.every((o) => o === outs[0]), src);
  }
  assert.equal(tried, 12);
});

test('garden page: a bed sings as a chorus, one plant after another', () => {
  const { plants, page } = require('./build-garden.js');
  const html = page(plants());
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = () => {
    const el = { innerHTML: '', value: '', children: [], style: { setProperty() {} }, _t: '', classList: { add() {}, remove() {} },
      appendChild(c) { this.children.push(c); }, querySelector: () => mk(), addEventListener() {}, setAttribute() {} };
    Object.defineProperty(el, 'textContent', { get() { return this._t; }, set(v) { this._t = v; if (v === '') this.children = []; } });
    return el;
  };
  const sung = [];
  const fig = (code) => {
    const f = { classList: { add: (c) => { if (c === 'singing') sung.push(code); }, remove() {} },
      querySelector: () => ({ getAttribute: () => `playground.html#code=${encodeURIComponent(code)}` }) };
    return f;
  };
  const figs = [fig('print(1);\nprint(2);'), fig('print(3);\nprint(4);')];
  const chorus = { textContent: '', closest: () => ({ nextElementSibling: { querySelectorAll: () => figs } }) };
  const param = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
  const anode = () => ({ gain: param, frequency: { value: 0 }, connect() {}, disconnect() {}, start() {}, stop() {} });
  const audio = { currentTime: 0, destination: {}, createGain: anode, createOscillator: anode };
  const later = [];
  const ctx = {
    performance, clearTimeout() {}, location: { hash: '' }, setTimeout: (f, ms) => (ms === undefined || ms < 200 ? f() : later.push(f)),
    window: { AudioContext: function AudioContext() { return audio; } },
    document: { getElementById: () => mk(), querySelectorAll: (q) => (q === '.chorus' ? [chorus] : []), createElement: mk },
  };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  chorus.onclick();
  assert.match(chorus.textContent, /stop the chorus/);
  while (later.length) later.shift()();
  assert.deepEqual(sung, ['print(1);\nprint(2);', 'print(3);\nprint(4);']);
  assert.match(chorus.textContent, /sing the whole bed/);
});

test("garden page: today's challenge can be grown, and growing it is noticed", () => {
  const { plants, page } = require('./build-garden.js');
  const html = page(plants());
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const d = new Date();
  const dayNumber = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const goal = { flowers: 3 + (dayNumber % 5), loops: 1 + (dayNumber % 3), forks: (dayNumber >> 2) % 3 };
  // a program built to the goal: each print is a flower, plus the one the plant ends in
  const program = [
    ...Array.from({ length: goal.flowers - 1 }, (_, i) => `print(${i});`),
    ...Array.from({ length: goal.loops }, (_, i) => `for i${i} in [1] { }`),
    ...Array.from({ length: goal.forks }, () => 'if true { } else { }'),
  ].join('\n');
  const mk = () => ({ innerHTML: '', value: '', textContent: '', children: [], classList: { add() {}, remove() {} },
    appendChild() {}, querySelector: () => mk(), addEventListener() {}, setAttribute() {}, style: { setProperty() {} } });
  const els = { 'pot-src': { value: program, addEventListener() {} } };
  const stored = {};
  const ctx = { performance, setTimeout() {}, clearTimeout() {}, location: { hash: '' },
    localStorage: { setItem: (k, v) => { stored[k] = v; } },
    document: { getElementById: (id) => (els[id] ??= mk()), querySelectorAll: () => [], createElement: mk } };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  assert.match(els.challenge.textContent, /Grown!/, `${els['pot-note'].textContent} / ${els.challenge.textContent}`);
  assert.ok(Object.keys(stored).some((k) => k.endsWith(':agent-3/plant')));
});

test('garden page: a plant for someone grows from their name, and runs', () => {
  const { plants, page } = require('./build-garden.js');
  const html = page(plants());
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = () => ({ innerHTML: '', value: '', textContent: '', href: '', children: [], classList: { add() {}, remove() {} },
    appendChild() {}, querySelector: () => mk(), addEventListener() {}, setAttribute() {}, style: { setProperty() {} } });
  const els = { 'pot-src': { value: '', addEventListener() {} } };
  const ctx = { performance, setTimeout() {}, clearTimeout() {}, location: { hash: '#name=Ada%20Lovelace' },
    document: { getElementById: (id) => (els[id] ??= mk()), querySelectorAll: () => [], createElement: mk } };
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  const program = els['pot-src'].value;
  assert.match(program, /^# a plant for Ada Lovelace\n/);
  assert.match(els['pot-plant'].innerHTML, /^<svg/);
  assert.deepEqual(run(program, () => {}).slice(-1), ['for Ada Lovelace, from the Code Garden']);
  els['for-name'].value = 'Sam';
  els['for-grow'].onclick();
  assert.equal(els['for-link'].href, '#name=Sam');
  assert.equal(els['for-cloth'].href, '../agent-7/yours.html#name=Sam');
  assert.notEqual(els['pot-src'].value, program);
});
