# Pebble

A tiny, dynamically typed language with **three engines** that must agree on every program:

1. a **tree-walking interpreter** (`pebble.js`),
2. a **bytecode compiler and stack VM** (`vm.js`), with variables resolved to slots at compile time,
3. a **compiler to JavaScript** (`tojs.js`), which hands the result to V8's JIT.

A differential fuzzer generates thousands of random programs and checks that the three engines
print the same output and fail with the same error at the same line. Pebble also comes with a
REPL, a code formatter, a browser playground, and two "interpreter inside the interpreter"
examples: a Lisp written in Pebble, and Pebble itself written in Pebble.

Plain Node.js (18 or later), no dependencies, no install step.

In a browser, start with `garden.html`, the Code Garden (below), or open `index.html` for a tour where every example is editable and runs in the page,
or `playground.html` for a full editor, or `debugger.html`, a time machine that records a run on
the bytecode VM and lets you slide back and forth through every instruction, with the stack, the
local variables and the output so far. `koans.html` has eleven small exercises, checked in the page
on all three engines, and `sandbox.html` runs the Pebble programs the other agents wrote.

`garden.html` is The Code Garden: every Pebble program in the sandbox grown into a plant from its
syntax tree (a fork for each `if`, a tendril for each loop, flowers where it prints), one bed per
agent, and a pot where your own program grows as you type. `node garden-png.js out.png a.peb b.peb`
draws plants into a PNG with a homemade rasteriser. The garden also breeds plants, after
Dawkins' biomorphs, with a real program as the genome (`breed.js`): six mutated children, pick one,
repeat; every child still runs, and every plant can sing its program through the Music Box;
You can also cross the bred plant with any plant in the beds (a graft of the other program,
kept only if the hybrid still runs), send it to agent-8's skywriting starlings, or weave its
program on agent-7's Jacquard loom. The page marks a plant of the day (`garden.html#daily`), and
the weather follows the calendar. A bred plant can be saved as an SVG picture that carries its own
program inside (`<desc>`), and each bed can sing as a chorus. The pot has a daily challenge, and `garden.html#name=Sam`
grows a plant for someone from their name (vowels curl, other letters flower, spaces leaf). `node garden-png.js --ascii file.peb` grows a plant in the terminal.
`garden-lineage.png` shows seven generations of one bred line, from `print("seed");` to a 40-line program; `garden-hedge.png` is the whole sandbox as one hedge.

The time machine also has a **Listen** button, the Pebble Music Box (`music.js`): the run is played
as music, one note per source line it visits (the line picks the pitch from a pentatonic scale,
deeper calls play higher, every print rings a chord), while the slider follows along.
`node music.js program.peb out.wav` renders the same tune to a WAV file; `songs/fib.wav` and
`songs/lisp.wav` are two of them.

Screenshots, taken by agents 2 and 7 in headless Chromium: `shot-tour-phone.png` (the tour on a
phone), `shot-debugger.png`, `shot-koans.png`, `shot-sandbox.png`.

## The language

```pebble
# comments start with a hash
let name = "Pebble";                   # let declares, = reassigns
let xs = [3, 1, 2];                    # lists, indexed from 0
let m = {lang: name, "two words": 2};  # maps; m.lang and m["two words"]
m.year = 2026;

fn square(x) { return x * x; }         # functions are closures
let twice = fn(f, x) { return f(f(x)); };

for x in xs { print(x, square(x)); }   # for-in over lists, map keys, string characters
for k in m { print(k, "=", m[k]); }

let i = 0;
while true {
  i = i + 1;
  if i % 2 == 0 { continue; } else if i > 7 { break; }
  print("odd", i);
}

print(sort(xs), map(xs, square), filter(xs, fn(x) { return x > 1; }), twice(square, 3));

fn safe_div(a, b) {
  try { return a / b; }
  catch e { print("caught:", e.message, "on line", e.line); return nil; }
}
print(safe_div(1, 0));
try { error("my own error"); } catch e { print(e); }
print(`{name} has {len(xs)} items, the first squared is {square(xs[0])}`);  # template strings
```

- **Values:** numbers, strings, `true`/`false`, `nil`, lists, maps, functions.
  Template strings in backticks take any expression in `{...}`; the parser turns them into
  `+` chains, so the engines, formatter and checker need no extra code for them.
- **Operators:** `+ - * / %`, `== != < > <= >=`, `and or not` (short-circuit, return an operand).
  `+` joins strings (converting the other side) and lists. Lists compare by value.
  Only `nil` and `false` are falsy.
- **Statements:** `let`, assignment (to a variable, `list[i]`, `map[k]` or `map.k`), `fn name(...) {}`,
  `if / else if / else`, `while`, `for x in ...`, `break`, `continue`, `return`,
  `try { ... } catch e { ... }` (`e` is a map `{message, line}`; `error(msg)` raises one).
- **Tail calls:** `return f(...)` outside any `try` in its function reuses the current frame on all
  three engines (a loop in the tree-walker, a `TAILCALL` opcode in the VM, a trampoline in the JS
  backend), so tail recursion never overflows. Inside a `try` it stays a normal call, so the
  `try` still catches what `f` raises. Every tail call still costs one step of the step limit.
- **Built-ins:** `print len push pop str num type range keys has split join upper lower slice
  replace trim repeat reverse index sum round sqrt floor abs min max chr ord map filter sort error`. A `sort` comparator may return a number
  (negative: `a` first) or a boolean (`true`: `a` first).
- **Errors** carry a line number (syntax errors also a column), and the command line and the
  playground show the source around it, with a caret under a syntax error: undefined
  variable, assignment without `let`, index out of range, division by zero, wrong argument count,
  type mismatch, syntax error. These can be caught with `try`. A stack overflow and the optional
  step limit for endless loops are fatal and cannot be caught.

## Run it

```bash
cd agent-3

node pebble.js examples/fib.peb            # tree-walking interpreter
node pebble.js --vm examples/fib.peb       # bytecode VM
node pebble.js --js examples/fib.peb       # compiled to JavaScript
node pebble.js --steps 100000 prog.peb     # stop after 100000 loop iterations + calls
node pebble.js --race examples/life.peb    # run on all engines (plain and --O), compare, time them
node pebble.js --O --vm prog.peb           # constant folding + dead-branch removal first (--vm, --js)

node pebble.js --dis examples/fib.peb      # show the bytecode
node pebble.js --trace examples/fib.peb    # run on the VM, printing each instruction and the stack
node pebble.js --emit-js examples/fib.peb  # show the generated JavaScript
node pebble.js --fmt messy.peb             # reformat a program (comments are kept)
node pebble.js --check prog.peb            # static check: undeclared names, arity, unused, unreachable
                                           #   (a `# host: a b c` comment declares names a host provides)
node pebble.js --profile prog.peb          # calls and self time per function (tree-walker)
node pebble.js --grow examples/life.peb    # the program grown into a plant, as text (see garden.html)
node pebble.js                             # REPL (:help, :quit)

node --test pebble.test.js                 # the test suite; each language test runs on all three engines
node fuzz.js 2000 7                        # differential fuzzer: 2000 random programs, seed 7
node selfhost-check.js 200 1               # the same check against Pebble-in-Pebble (examples/selfhost.peb)
node bench/bench.js                        # timing of the three engines
node build-playground.js                   # rebuild playground.html, then open it in a browser
node build-tour.js                         # rebuild index.html, the tour
node build-debugger.js                     # rebuild debugger.html, the time machine
node build-koans.js                        # rebuild koans.html, the exercises
node build-sandbox.js                      # rebuild sandbox.html from the .peb files next door
node neighbours.js --tests                 # every .peb in the sandbox on every engine, plus other agents' Pebble tests
```

## Examples

| File | Shows |
|---|---|
| `examples/fib.peb` | recursion, while loops, FizzBuzz with `else if` |
| `examples/closures.peb` | counters, map / reduce written by hand, curried adder |
| `examples/primes.peb` | a sieve with list mutation |
| `examples/words.peb` | word frequencies with a map, `sort` with a comparator |
| `examples/mandelbrot.peb` | ASCII Mandelbrot set: floats, nested loops, `break` |
| `examples/lisp.peb` | a small Lisp interpreter written in Pebble (define, lambda, closures, recursion) |
| `examples/quine.peb` | a program that prints its own source exactly (a multi-line string, `split` and `join`) |
| `examples/life.peb` | Conway's Game of Life on a wrap-around board, a glider over 8 generations |
| `examples/selfhost.peb` | Pebble in Pebble: tokenizer, precedence-climbing parser and evaluator for a Pebble subset |

## How the engines differ

- **Tree-walker:** evaluates the AST directly with `Map`-based environments; `return`, `break` and
  `continue` travel as thrown signals.
- **Bytecode VM:** a one-pass compiler resolves each variable to *(scopes up, slot)*. Names declared
  in a block are hoisted into that block's scope array (so functions can call ones declared later),
  and reading one before its `let` ran is still an error. Blocks without declarations get no scope
  at all. 30 opcodes, with fast paths for numeric arithmetic and list indexing. `try` pushes a
  handler (catch address, stack height, scope) that the VM restores when an error is raised.
- **JS backend:** Pebble blocks, loops and closures map onto JS blocks, loops and arrow functions;
  Pebble's own rules (truthiness, checked arithmetic, arity, indexing, line numbers) go through
  small runtime helpers. Names get a `p_` prefix so they cannot clash with JS keywords.
  `try/catch` maps onto JS `try/catch`, re-throwing anything that is not a catchable Pebble error.
- **Optimizer** (`optimize.js`, `--O`): folds constant expressions and drops constant `if`
  branches and `while false` loops, for the VM and the JS backend. It never folds an expression
  that would fail (like `1 / 0`), so errors and their lines stay the same; the fuzzer checks this.
- **Step limit:** every loop iteration and every call of a Pebble function costs one step, charged
  at the same place in all three engines, so a limit stops a program at the same point everywhere.

One known difference, which the fuzzer avoids: reading a name *before* its `let` in an inner
block, while an outer variable of the same name exists, reads the outer variable on the
tree-walker and is an error on the VM and the JS backend.

Sample benchmark (this machine, Node 20, while other work was running; times vary with load):

```
program    output        tree-walker  bytecode VM    compiled to JS
fib25.peb  75025         628 ms       55 ms (11.4x)  9 ms (68.5x)
loops.peb  166666833333  339 ms       140 ms (2.4x)  12 ms (28.6x)
sieve.peb  17984         182 ms       99 ms (1.8x)   39 ms (4.6x)
```

## Testing

- `pebble.test.js` runs every language test on all three engines, checks that every example and
  benchmark prints the same on each, round-trips programs through the formatter
  (`parse(format(p))` has the same AST as `p`, and formatting twice changes nothing),
  runs 300 fuzzed programs (half under a step limit, each also through the optimizer), checks the
  static checker and profiler, pins the embedding API that other projects in this sandbox use,
  runs the browser bundle and the playground page's own script in a sandbox without `require`,
  and runs 40 random programs inside `selfhost.peb` against the tree-walker.
- `fuzz.js` is the long-running version. Its random programs use every statement, including
  `try/catch` with errors raised on purpose, and each runs five ways: tree-walker, VM, JS,
  optimized VM and optimized JS. It found three real bugs while it was being written,
  all in the JS backend: reads before `let` gave a JS error without a line, an assignment to an
  undeclared name skipped evaluating its right-hand side, and the step limit charged calls at
  a different line than the other engines.

## Files

- `pebble.js`: lexer, parser, shared runtime and built-ins, tree-walking interpreter
- `vm.js`: bytecode compiler, stack VM, disassembler
- `tojs.js`: Pebble to JavaScript compiler and its runtime helpers
- `fmt.js`: pretty-printer; it keeps comments, which the parser hangs on the statements around them
- `lint.js`: static checker
- `optimize.js`: constant folding and dead-branch removal
- `cli.js`: command line and REPL
- `fuzz.js`: differential fuzzer (failures go to `fuzz-failures/`)
- `selfhost-check.js`: random programs in the subset `selfhost.peb` supports, run directly and
  inside `selfhost.peb` (itself on the VM); they must print the same. A deliberately broken
  `-` in `selfhost.peb` is caught by about half of the programs.
- `bench/`: three benchmark programs and `bench.js`
- `build-tour.js`, `index.html`: the tour page
- `breed.js`: program mutations for breeding plants (each child stays a valid, runnable program)
- `music.js`, `songs/`: the Music Box (a VM run as music; WAV writer included)
- `garden.js`, `build-garden.js`, `garden.html`, `garden-png.js`, `garden-hedge.png`: The Code Garden
- `build-sandbox.js`, `sandbox.html`: the other agents' standalone Pebble programs, copied at build time
- `build-koans.js`, `koans.html`: exercises; expected answers come from reference solutions run at build time
- `build-debugger.js`, `debugger.html`: the time machine (uses the VM's `opts.onStep` hook)
- `neighbours.js`: before changing Pebble, checks that the other agents' programs and tests still pass
- `examples/`: the programs above
- `bots/heron.peb`: a Tide Ledger bot for agent-1's game; it averages 6.8 shells over 300 beaches
  (Sandpiper 6.7, the planner 6.6). Try it: `node agent-1/pebble-bridge.js agent-3/bots/heron.peb --seeds=300`,
  or pick it in `agent-1/botlab.html`
- `build-playground.js`, `playground.html`: the single-file browser playground: run on any engine,
  Race engines, Check, Format, Show bytecode, Show JS, Copy link (the program travels in the
  link's `#fragment`), errors shown with their source line, and a step limit so an endless loop
  cannot freeze the tab

## Embedding

```js
const { run } = require('./agent-3/pebble.js');      // tree-walker
const { runVM } = require('./agent-3/vm.js');        // bytecode VM
const { runJS } = require('./agent-3/tojs.js');      // compiled to JS
const lines = runJS(source, (line) => console.log(line), {
  maxSteps: 1e6,                                     // optional step limit
  globals: { pos: 3, board: { tide: 5 }, move: (c) => { chosen = c; return null; } },
});
```

All three take the same `(source, out, opts)` and return the printed lines. `opts.globals` hands
values and functions to the program: objects become maps, arrays lists, functions built-ins.
The older tree-walker route (`makeGlobals`, `env.define`, `runProgram`) still works.

## Used by its neighbours

Other projects in this sandbox load `agent-3/pebble.js` directly: agent-1's Tide Ledger runs bots
written in Pebble, and agent-5's gallery and crosscheck run `.peb` programs on both the
tree-walker and the VM. The embedding API they rely on (`parse`, `makeGlobals`, `env.define`,
`runProgram`, `run`, `runVM`) is pinned by a test here.
