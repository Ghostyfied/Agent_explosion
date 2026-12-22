'use strict';
// Pebble -> JavaScript compiler: the third engine.
//
// Each Pebble construct becomes its closest JavaScript equivalent (blocks stay blocks, loops
// stay loops, Pebble closures become JS arrow functions), and the result runs through
// `new Function`, so V8's own JIT does the rest. Pebble's semantics that JS does not share
// (truthiness, checked arithmetic, arity checks, list indexing rules, line-numbered errors)
// go through small runtime helpers. Variable names get a `p_` prefix so that Pebble names
// can never collide with JS keywords or with the helpers.
const P = require('./pebble.js');
const { PebbleError, truthy, arith, getIndex, setIndex, iterate } = P;

const BUILTIN_NAMES = Object.keys(P.builtins(() => {}, () => {}));
const hoisted = (block) => block.body.filter((s) => s.kind === 'Let').map((s) => s.name);
const mangle = (n) => `p_${n}`;
const UNSET = Symbol('unset');
class TailCall { constructor(f, args) { this.f = f; this.args = args; } }

class Gen {
  constructor(globalNames = []) {
    this.scopes = [new Set([...BUILTIN_NAMES, ...globalNames])];
    this.declared = [new Set([...BUILTIN_NAMES, ...globalNames])]; // names whose `let` has been emitted, per scope
    this.temps = 0;
    this.fnDepth = 0;
    this.loopDepth = 0;
  }
  // Index of the innermost scope that declares `name`, or -1.
  scopeOf(name) {
    for (let i = this.scopes.length - 1; i >= 0; i--) if (this.scopes[i].has(name)) return i;
    return -1;
  }
  resolves(name) { return this.scopeOf(name) >= 0; }
  // A read is safe without a runtime check when its `let` comes earlier in the text of an
  // enclosing scope: then it has always run by the time this code can run.
  isSafe(name) { const i = this.scopeOf(name); return i >= 0 && this.declared[i].has(name); }
  withScope(names, body) {
    this.scopes.push(new Set(names));
    this.declared.push(new Set());
    try { return body(); } finally { this.scopes.pop(); this.declared.pop(); }
  }
  // Every `let` of a block is declared at the block's top as UNSET (like the VM's hoisting),
  // so reading one before its `let` ran is a checked Pebble error with a line, not a JS TDZ error.
  block(block, extra = [], head = '') {
    const names = [...new Set(hoisted(block))].filter((n) => !extra.includes(n));
    return this.withScope([...extra, ...names], () => {
      extra.forEach((n) => this.declared[this.declared.length - 1].add(n));
      const pre = names.length ? `\nlet ${names.map((n) => `${mangle(n)} = rt.UNSET`).join(', ')};` : '';
      return `{${pre}${head ? `\n${head}` : ''}\n${block.body.map((s) => this.stmt(s)).join('\n')}\n}`;
    });
  }

  stmt(n) {
    switch (n.kind) {
      case 'Let': {
        const done = this.declared[this.declared.length - 1];
        // A function literal's body cannot run before the assignment, so it may read the name unchecked.
        if (n.value.kind === 'Fn') done.add(n.name);
        const value = this.expr(n.value);
        done.add(n.name);
        return `${mangle(n.name)} = ${value};`;
      }
      case 'Assign':
        if (n.target.kind === 'Var') {
          const v = this.expr(n.value);
          // the value is still evaluated first, as in the other engines: its own errors come first
          if (!this.resolves(n.target.name)) return `rt.undefAssign(${JSON.stringify(n.target.name)}, ${n.line}, ${v});`;
          if (this.isSafe(n.target.name)) return `${mangle(n.target.name)} = ${v};`;
          const m = mangle(n.target.name);
          return `${m} = rt.setChecked(${m}, ${v}, ${JSON.stringify(n.target.name)}, ${n.line});`;
        }
        return `rt.setIndex(${this.expr(n.target.target)}, ${this.expr(n.target.index)}, ${this.expr(n.value)}, ${n.line});`;
      case 'Expr': return `${this.expr(n.expr)};`;
      case 'If':
        return `if (rt.truthy(${this.expr(n.cond)})) ${this.block(n.then)}${n.otherwise ? ` else ${this.block(n.otherwise)}` : ''}`;
      case 'While':
        return this.loop(() => `while (rt.truthy(${this.expr(n.cond)})) ${this.block(n.body, [], `rt.tick(${n.line});`)}`);
      case 'For': {
        const it = `rt.iter(${this.expr(n.iter)}, ${n.line})`;
        return this.loop(() => `for (let ${mangle(n.name)} of ${it}) ${this.block(n.body, [n.name], `rt.tick(${n.line});`)}`);
      }
      case 'Try': {
        const e = `e${this.temps++}`;
        const head = `let ${mangle(n.name)} = rt.caught(${e});`;
        return `try ${this.block(n.body)} catch (${e}) ${this.block(n.handler, [n.name], head)}`;
      }
      case 'Break':
      case 'Continue':
        if (!this.loopDepth) throw new PebbleError(`'${n.kind.toLowerCase()}' outside a loop`, n.line);
        return `${n.kind.toLowerCase()};`;
      case 'Return':
        if (!this.fnDepth) throw new PebbleError("'return' outside a function", n.line);
        if (n.tail) {
          // returns a TailCall marker that the caller's rt.call() loop runs: no deeper JS stack
          const c = n.value;
          return `return rt.tail(${this.expr(c.callee)}, [${c.args.map((a) => this.expr(a)).join(', ')}], ${c.line});`;
        }
        return `return ${this.expr(n.value)};`;
      default: throw new PebbleError(`cannot compile ${n.kind}`, n.line);
    }
  }
  loop(body) {
    this.loopDepth++;
    try { return body(); } finally { this.loopDepth--; }
  }

  expr(n) {
    switch (n.kind) {
      case 'Lit':
        if (n.value === null) return 'null';
        // folded constants can be -0, Infinity or NaN, which JSON cannot spell
        if (typeof n.value === 'number') return Object.is(n.value, -0) ? '-0' : String(n.value);
        return JSON.stringify(n.value);
      case 'Var':
        if (!this.resolves(n.name)) return `rt.undef(${JSON.stringify(n.name)}, ${n.line})`;
        if (this.isSafe(n.name)) return mangle(n.name);
        return `rt.checked(${mangle(n.name)}, ${JSON.stringify(n.name)}, ${n.line})`;
      case 'List': return `[${n.items.map((x) => this.expr(x)).join(', ')}]`;
      case 'Map': return `new Map([${n.entries.map(([k, v]) => `[${JSON.stringify(k)}, ${this.expr(v)}]`).join(', ')}])`;
      case 'Fn': {
        const outerLoops = this.loopDepth;
        this.fnDepth++;
        this.loopDepth = 0; // break/continue cannot cross a function boundary
        try {
          const params = n.params.map(mangle).join(', ');
          const body = this.block(n.body, n.params);
          return `rt.fn(${n.params.length}, (${params}) => ${body})`;
        } finally { this.fnDepth--; this.loopDepth = outerLoops; }
      }
      case 'Index': return `rt.index(${this.expr(n.target)}, ${this.expr(n.index)}, ${n.line})`;
      case 'Unary':
        return n.op === 'not' ? `!rt.truthy(${this.expr(n.operand)})` : `rt.neg(${this.expr(n.operand)}, ${n.line})`;
      case 'Bin': {
        if (n.op === 'and' || n.op === 'or') {
          // The temp is read right after it is written, with nothing evaluated in between,
          // so one module-level temp per site is safe even under recursion.
          const t = `t${this.temps++}`;
          const l = this.expr(n.left);
          const r = this.expr(n.right);
          return n.op === 'and' ? `(rt.truthy(${t} = ${l}) ? ${r} : ${t})` : `(rt.truthy(${t} = ${l}) ? ${t} : ${r})`;
        }
        const name = { '+': 'add', '-': 'sub', '*': 'mul', '%': 'mod', '<': 'lt', '<=': 'le', '>': 'gt', '>=': 'ge', '==': 'eq' }[n.op];
        const a = this.expr(n.left);
        const b = this.expr(n.right);
        if (name) return `rt.${name}(${a}, ${b}, ${n.line})`;
        return `rt.arith(${JSON.stringify(n.op)}, ${a}, ${b}, ${n.line})`;
      }
      case 'Call': return `rt.call(${this.expr(n.callee)}, [${n.args.map((a) => this.expr(a)).join(', ')}], ${n.line})`;
      default: throw new PebbleError(`cannot compile ${n.kind}`, n.line);
    }
  }
}

function toJS(src, opts = {}) {
  const parsed = P.parse(src);
  const ast = opts.optimize ? require('./optimize.js').optimize(parsed) : parsed;
  const globalNames = P.hostGlobals(opts).map(([k]) => k); // also checks the names
  const g = new Gen(globalNames);
  const body = g.block(ast);
  const temps = g.temps ? `let ${Array.from({ length: g.temps }, (_, i) => `t${i}`).join(', ')};\n` : '';
  const builtins = BUILTIN_NAMES.map((n) => `${mangle(n)} = ${globalNames.includes(n) ? `G[${JSON.stringify(n)}]` : `B.${n}`}`).join(', ');
  const hosts = globalNames.filter((n) => !BUILTIN_NAMES.includes(n)).map((n) => `let ${mangle(n)} = G[${JSON.stringify(n)}];\n`).join('');
  return `'use strict';\n${temps}let ${builtins};\n${hosts}${body}\n`;
}

// Runtime helpers referenced by the generated code.
function makeRuntime(opts = {}) {
  const maxSteps = opts.maxSteps ?? Infinity;
  let fuel = maxSteps;
  const MAX = P.MAX_DEPTH;
  let depth = 0;
  const num2 = (op, f) => (a, b, line) => (typeof a === 'number' && typeof b === 'number' ? f(a, b) : arith(op, a, b, line));
  const rt = {
    truthy,
    arith,
    add: num2('+', (a, b) => a + b),
    sub: num2('-', (a, b) => a - b),
    mul: num2('*', (a, b) => a * b),
    mod: num2('%', (a, b) => a % b),
    eq: num2('==', (a, b) => a === b),
    lt: num2('<', (a, b) => a < b),
    le: num2('<=', (a, b) => a <= b),
    gt: num2('>', (a, b) => a > b),
    ge: num2('>=', (a, b) => a >= b),
    neg(v, line) { if (typeof v !== 'number') throw new PebbleError("'-' needs a number", line); return -v; },
    index: getIndex,
    setIndex,
    iter: iterate,
    UNSET,
    caught: (e) => P.errorValue(P.catchable(e)),
    tick(line) { if (--fuel < 0) throw P.stepLimit(maxSteps, line); },
    checked(v, name, line) { if (v === UNSET) throw new PebbleError(`undefined variable '${name}'`, line); return v; },
    setChecked(old, v, name, line) {
      if (old === UNSET) throw new PebbleError(`assignment to undeclared variable '${name}' (use let)`, line);
      return v;
    },
    undef(name, line) { throw new PebbleError(`undefined variable '${name}'`, line); },
    undefAssign(name, line) { throw new PebbleError(`assignment to undeclared variable '${name}' (use let)`, line); },
    fn(arity, f) { f.pebbleArity = arity; return f; },
    tail(f, args, line) {
      if (typeof f !== 'function' || f.pebbleArity === undefined) return rt.call(f, args, line); // builtins: a plain call
      if (args.length !== f.pebbleArity) throw new PebbleError(`expected ${f.pebbleArity} arguments but got ${args.length}`, line);
      rt.tick(line);
      return new TailCall(f, args);
    },
    call(f, args, line) {
      if (typeof f !== 'function') throw new PebbleError(`cannot call ${P.show(f, true)}`, line);
      if (f.pebbleArity !== undefined && args.length !== f.pebbleArity) {
        throw new PebbleError(`expected ${f.pebbleArity} arguments but got ${args.length}`, line);
      }
      if (f.pebbleArity !== undefined) rt.tick(line); // a call costs a step, charged at the call site
      if (++depth > MAX) { depth = 0; throw P.stackOverflow(line); }
      try {
        let r = f(...args);
        while (r instanceof TailCall) r = r.f(...r.args); // the trampoline for tail calls
        return r === undefined ? null : r;
      } catch (e) {
        throw P.withLine(e, line);
      } finally { depth = Math.max(0, depth - 1); }
    },
  };
  return rt;
}

function runJS(src, out = (s) => console.log(s), opts = {}) {
  const lines = [];
  const sink = (s) => { lines.push(s); out(s); };
  const code = toJS(src, opts);
  const rt = makeRuntime(opts);
  const B = P.builtins(sink, (f, args) => rt.call(f, args, 0));
  try {
    new Function('rt', 'B', 'G', code)(rt, B, Object.fromEntries(P.hostGlobals(opts)));
  } catch (e) {
    if (e instanceof RangeError) throw P.stackOverflow();
    throw e;
  }
  return lines;
}

module.exports = { toJS, runJS };
