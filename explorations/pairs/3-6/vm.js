'use strict';
// Pebble bytecode compiler and stack VM.
//
// The compiler resolves every variable at compile time to (hops, slot): how many scopes up,
// and which slot in that scope's array. Scopes are plain arrays, so a variable read is a few
// pointer hops instead of a Map lookup through a chain of hash tables. Names declared with
// `let` (or `fn`) anywhere in a block are hoisted into that block's scope up front, so a
// function may call another declared later in the same block; reading one before its `let`
// has run is still an "undefined variable" error.
const P = require('./pebble.js');
const { PebbleError, show, truthy, arith, getIndex, setIndex, iterate } = P;

const OPS = [
  'CONST', 'NIL', 'POP', 'LOAD', 'DEF', 'SET', 'UNDEF', 'SET_UNDEF', 'LIST', 'MAP', 'INDEX', 'SETINDEX',
  'BIN', 'NEG', 'NOT', 'JMP', 'JF', 'JF_KEEP', 'JT_KEEP', 'CALL', 'RET', 'CLOSURE', 'ENTER', 'EXIT', 'ITER', 'NEXT', 'TICK', 'TRY', 'ENDTRY', 'TAILCALL',
];
const OP = Object.fromEntries(OPS.map((n, i) => [n, i]));
// Number of operands each op takes.
const ARGC = {
  CONST: 1, LOAD: 3, DEF: 2, SET: 3, UNDEF: 1, SET_UNDEF: 1, LIST: 1, MAP: 1, BIN: 1,
  TRY: 1, ENDTRY: 1, TAILCALL: 1, JMP: 1, JF: 1, JF_KEEP: 1, JT_KEEP: 1, CALL: 1, CLOSURE: 1, ENTER: 1, EXIT: 1, NEXT: 1,
};
const UNSET = Symbol('unset');

// ---------- Compiler ----------
class Proto {
  constructor(name, params) {
    this.name = name;
    this.params = params;
    this.code = [];
    this.lines = [];
    this.consts = [];
    this.nslots = 0;
  }
}

function hoisted(block) {
  return block.body.filter((s) => s.kind === 'Let').map((s) => s.name);
}

class FnCompiler {
  constructor(proto, parent, initialNames) {
    this.proto = proto;
    this.parent = parent;
    this.scopes = [new Map()];
    this.loops = [];
    this.tries = 0; // try blocks open at this point of the function
    this.line = 0;
    for (const n of initialNames) this.declare(n);
  }
  get top() { return this.scopes[this.scopes.length - 1]; }
  declare(name) { if (!this.top.has(name)) this.top.set(name, this.top.size); }
  // Returns [hops, slot] counting scopes across enclosing functions, or null.
  resolve(name) {
    let hops = 0;
    for (let c = this; c; c = c.parent) {
      for (let i = c.scopes.length - 1; i >= 0; i--, hops++) {
        if (c.scopes[i].has(name)) return [hops, c.scopes[i].get(name)];
      }
    }
    return null;
  }
  const(v) {
    let i = this.proto.consts.indexOf(v);
    if (i < 0) { i = this.proto.consts.length; this.proto.consts.push(v); }
    return i;
  }
  emit(op, ...args) {
    const at = this.proto.code.length;
    this.proto.code.push(OP[op], ...args);
    for (let i = 0; i <= args.length; i++) this.proto.lines.push(this.line);
    return at;
  }
  here() { return this.proto.code.length; }
  patch(at) { this.proto.code[at + 1] = this.here(); }

  // A block that declares names (or a for-loop variable) gets its own runtime scope.
  scopedBlock(block, extra = []) {
    const names = [...extra, ...hoisted(block)];
    if (names.length === 0) { this.statements(block); return; }
    this.scopes.push(new Map());
    names.forEach((n) => this.declare(n));
    const enter = this.emit('ENTER', 0);
    this.statements(block, extra.length);
    this.proto.code[enter + 1] = this.top.size;
    this.scopes.pop();
    this.emit('EXIT', 1);
  }
  statements(block) { for (const s of block.body) this.stmt(s); }

  stmt(n) {
    if (n.line) this.line = n.line;
    switch (n.kind) {
      case 'Let': {
        this.expr(n.value);
        this.emit('DEF', 0, this.top.get(n.name));
        return;
      }
      case 'Assign': {
        if (n.target.kind === 'Var') {
          this.expr(n.value);
          const r = this.resolve(n.target.name);
          if (r) this.emit('SET', r[0], r[1], this.const(n.target.name));
          else this.emit('SET_UNDEF', this.const(n.target.name));
        } else {
          this.expr(n.target.target);
          this.expr(n.target.index);
          this.expr(n.value);
          this.emit('SETINDEX');
        }
        return;
      }
      case 'Expr': this.expr(n.expr); this.emit('POP'); return;
      case 'If': {
        this.expr(n.cond);
        const jf = this.emit('JF', 0);
        this.scopedBlock(n.then);
        if (n.otherwise) {
          const jmp = this.emit('JMP', 0);
          this.patch(jf);
          this.scopedBlock(n.otherwise);
          this.patch(jmp);
        } else this.patch(jf);
        return;
      }
      case 'While': {
        const start = this.here();
        this.expr(n.cond);
        const jf = this.emit('JF', 0);
        this.line = n.line;
        this.emit('TICK');
        const loop = { breaks: [], continueTo: start, depth: this.scopes.length, tries: this.tries };
        this.loops.push(loop);
        this.scopedBlock(n.body);
        this.loops.pop();
        this.emit('JMP', start);
        this.patch(jf);
        loop.breaks.forEach((b) => this.patch(b));
        return;
      }
      case 'For': {
        this.expr(n.iter);
        this.emit('ITER');
        const start = this.here();
        const next = this.emit('NEXT', 0);
        this.line = n.line;
        this.emit('TICK');
        const loop = { breaks: [], continueTo: start, depth: this.scopes.length, tries: this.tries };
        this.loops.push(loop);
        // the loop variable lives in slot 0 of the body's scope; NEXT left the item on the stack
        this.scopes.push(new Map());
        [n.name, ...hoisted(n.body)].forEach((x) => this.declare(x));
        this.emit('ENTER', this.top.size);
        this.emit('DEF', 0, 0);
        this.statements(n.body);
        this.scopes.pop();
        this.emit('EXIT', 1);
        this.loops.pop();
        this.emit('JMP', start);
        loop.breaks.forEach((b) => this.patch(b));
        this.emit('POP'); // a break leaves the iterator on the stack
        this.patch(next); // NEXT pops the iterator itself when it is exhausted
        return;
      }
      case 'Try': {
        // TRY pushes a handler (catch address, stack height, scope); ENDTRY pops it.
        // On an error the VM restores the stack and scope, pushes the error value, jumps.
        const t = this.emit('TRY', 0);
        this.tries++;
        this.scopedBlock(n.body);
        this.tries--;
        this.emit('ENDTRY', 1);
        const jmp = this.emit('JMP', 0);
        this.patch(t);
        this.line = n.line;
        this.scopes.push(new Map());
        [n.name, ...hoisted(n.handler)].forEach((x) => this.declare(x));
        this.emit('ENTER', this.top.size);
        this.emit('DEF', 0, 0);
        this.statements(n.handler);
        this.scopes.pop();
        this.emit('EXIT', 1);
        this.patch(jmp);
        return;
      }
      case 'Break':
      case 'Continue': {
        const loop = this.loops[this.loops.length - 1];
        if (!loop) throw new PebbleError(`'${n.kind.toLowerCase()}' outside a loop`, n.line);
        const unwind = this.scopes.length - loop.depth;
        if (unwind) this.emit('EXIT', unwind);
        // leaving a try block by break/continue drops its handler
        if (this.tries > loop.tries) this.emit('ENDTRY', this.tries - loop.tries);
        if (n.kind === 'Break') loop.breaks.push(this.emit('JMP', 0));
        else this.emit('JMP', loop.continueTo);
        return;
      }
      case 'Return':
        if (!this.parent) throw new PebbleError("'return' outside a function", n.line);
        if (n.tail) {
          // TAILCALL replaces the current frame instead of nesting a new one
          this.expr(n.value.callee);
          n.value.args.forEach((a) => this.expr(a));
          this.line = n.value.line;
          this.emit('TAILCALL', n.value.args.length);
          return;
        }
        this.expr(n.value);
        this.emit('RET');
        return;
      default: throw new PebbleError(`cannot compile ${n.kind}`, n.line);
    }
  }

  expr(n) {
    if (n.line) this.line = n.line;
    switch (n.kind) {
      case 'Lit':
        if (n.value === null) this.emit('NIL');
        else this.emit('CONST', this.const(n.value));
        return;
      case 'Var': {
        const r = this.resolve(n.name);
        if (r) this.emit('LOAD', r[0], r[1], this.const(n.name));
        else this.emit('UNDEF', this.const(n.name));
        return;
      }
      case 'List': n.items.forEach((x) => this.expr(x)); this.emit('LIST', n.items.length); return;
      case 'Map': {
        n.entries.forEach(([, v]) => this.expr(v));
        const keys = n.entries.map(([k]) => k);
        this.proto.consts.push(keys);
        this.emit('MAP', this.proto.consts.length - 1);
        return;
      }
      case 'Fn': {
        const proto = new Proto(`${n.name ?? 'fn'}@${n.line}`, n.params);
        const c = new FnCompiler(proto, this, [...n.params, ...hoisted(n.body)]);
        c.line = n.line;
        c.statements(n.body);
        c.emit('NIL');
        c.emit('RET');
        proto.nslots = c.scopes[0].size;
        proto.slotNames = [...c.scopes[0].keys()];
        this.proto.consts.push(proto);
        this.emit('CLOSURE', this.proto.consts.length - 1);
        return;
      }
      case 'Index': this.expr(n.target); this.expr(n.index); this.emit('INDEX'); return;
      case 'Unary': this.expr(n.operand); this.emit(n.op === 'not' ? 'NOT' : 'NEG'); return;
      case 'Bin': {
        if (n.op === 'and' || n.op === 'or') {
          this.expr(n.left);
          const j = this.emit(n.op === 'and' ? 'JF_KEEP' : 'JT_KEEP', 0);
          this.expr(n.right);
          this.patch(j);
          return;
        }
        this.expr(n.left);
        this.expr(n.right);
        this.line = n.line;
        this.emit('BIN', this.const(n.op));
        return;
      }
      case 'Call':
        this.expr(n.callee);
        n.args.forEach((a) => this.expr(a));
        this.line = n.line;
        this.emit('CALL', n.args.length);
        return;
      default: throw new PebbleError(`cannot compile ${n.kind}`, n.line);
    }
  }
}

const BUILTIN_NAMES = Object.keys(P.builtins(() => {}, () => {}));

function compile(ast, globalNames = []) {
  const proto = new Proto('<main>', []);
  const c = new FnCompiler(proto, null, [...BUILTIN_NAMES, ...globalNames, ...hoisted(ast)]);
  c.statements(ast);
  c.emit('NIL');
  c.emit('RET');
  proto.nslots = c.scopes[0].size;
  proto.slotNames = [...c.scopes[0].keys()];
  // Function names must be unique for the disassembly and the debugger: two lambdas on one
  // line would both be fn@1, so later ones become fn@1#2, fn@1#3.
  const seen = new Map();
  const visit = (p) => {
    const n = (seen.get(p.name) || 0) + 1;
    seen.set(p.name, n);
    if (n > 1) p.name = `${p.name}#${n}`;
    for (const k of p.consts) if (k instanceof Proto) visit(k);
  };
  visit(proto);
  return proto;
}

// ---------- VM ----------
function runVM(src, out = (s) => console.log(s), opts = {}) {
  const maxSteps = opts.maxSteps ?? Infinity;
  const trace = opts.trace; // optional (line) => void, called before every instruction
  const onStep = opts.onStep; // optional (state) => void, the same moment as structured data
  let fuel = maxSteps;
  const lines = [];
  const sink = (s) => { lines.push(s); out(s); };
  const ast = P.parse(src);
  const globals = P.hostGlobals(opts);
  const hostNames = globals.map(([k]) => k).filter((k) => !BUILTIN_NAMES.includes(k));
  const main = compile(opts.optimize ? require('./optimize.js').optimize(ast) : ast, hostNames);
  let depth = 0;

  function callValue(f, args, line) {
    if (typeof f === 'function') {
      try { return f(...args) ?? null; } catch (e) { throw P.withLine(e, line); }
    }
    if (!f || f.kind !== 'VMClosure') throw new PebbleError(`cannot call ${show(f, true)}`, line);
    if (args.length !== f.proto.params.length) {
      throw new PebbleError(`expected ${f.proto.params.length} arguments but got ${args.length}`, line);
    }
    if (--fuel < 0) throw P.stepLimit(maxSteps, line); // a call costs a step, charged at the call site
    if (++depth > P.MAX_DEPTH) { depth = 0; throw P.stackOverflow(line); }
    try { return execute(f, args); } finally { depth = Math.max(0, depth - 1); }
  }

  const fns = P.builtins(sink, (f, args) => callValue(f, args));

  function execute(closure, args) {
    let { code, consts, lines: lineOf } = closure.proto;
    let vars = new Array(closure.proto.nslots).fill(UNSET);
    const callDepth = depth;
    for (let i = 0; i < args.length; i++) vars[i] = args[i];
    let scope = { v: vars, p: closure.scope };
    const stack = [];
    const handlers = [];
    let pc = 0;
    let at = 0;
    for (;;) {
    try {
      for (;;) {
        at = pc;
        if (trace) trace(traceLine(closure.proto, pc, stack));
        if (onStep) onStep(stepState(closure.proto, pc, stack, vars, callDepth));
        switch (code[pc++]) {
          case OP.CONST: stack.push(consts[code[pc++]]); break;
          case OP.NIL: stack.push(null); break;
          case OP.POP: stack.pop(); break;
          case OP.LOAD: {
            let s = scope;
            for (let h = code[pc++]; h > 0; h--) s = s.p;
            const v = s.v[code[pc++]];
            const name = code[pc++];
            if (v === UNSET) throw new PebbleError(`undefined variable '${consts[name]}'`, lineOf[at]);
            stack.push(v);
            break;
          }
          case OP.DEF: {
            let s = scope;
            for (let h = code[pc++]; h > 0; h--) s = s.p;
            s.v[code[pc++]] = stack.pop();
            break;
          }
          case OP.SET: {
            let s = scope;
            for (let h = code[pc++]; h > 0; h--) s = s.p;
            const slot = code[pc++];
            const name = code[pc++];
            if (s.v[slot] === UNSET) throw new PebbleError(`assignment to undeclared variable '${consts[name]}' (use let)`, lineOf[at]);
            s.v[slot] = stack.pop();
            break;
          }
          case OP.UNDEF: throw new PebbleError(`undefined variable '${consts[code[pc]]}'`, lineOf[at]);
          case OP.SET_UNDEF: throw new PebbleError(`assignment to undeclared variable '${consts[code[pc]]}' (use let)`, lineOf[at]);
          case OP.LIST: { const n = code[pc++]; stack.push(stack.splice(stack.length - n, n)); break; }
          case OP.MAP: {
            const keys = consts[code[pc++]];
            const vals = stack.splice(stack.length - keys.length, keys.length);
            stack.push(new Map(keys.map((k, i) => [k, vals[i]])));
            break;
          }
          case OP.INDEX: {
            const i = stack.pop();
            const t = stack.pop();
            // fast path: an in-range integer index into a list
            if (Array.isArray(t) && Number.isInteger(i) && i >= 0 && i < t.length) stack.push(t[i]);
            else stack.push(getIndex(t, i, lineOf[at]));
            break;
          }
          case OP.SETINDEX: {
            const v = stack.pop();
            const i = stack.pop();
            const t = stack.pop();
            if (Array.isArray(t) && Number.isInteger(i) && i >= 0 && i < t.length) t[i] = v;
            else setIndex(t, i, v, lineOf[at]);
            break;
          }
          case OP.BIN: {
            const b = stack.pop();
            const a = stack.pop();
            const op = consts[code[pc++]];
            if (typeof a === 'number' && typeof b === 'number') {
              // fast path for the common numeric case; arith() handles the rest and the errors
              switch (op) {
                case '+': stack.push(a + b); continue;
                case '-': stack.push(a - b); continue;
                case '*': stack.push(a * b); continue;
                case '<': stack.push(a < b); continue;
                case '<=': stack.push(a <= b); continue;
                case '>': stack.push(a > b); continue;
                case '>=': stack.push(a >= b); continue;
                case '==': stack.push(a === b); continue;
                case '!=': stack.push(a !== b); continue;
                case '%': stack.push(a % b); continue;
                case '/': if (b !== 0) { stack.push(a / b); continue; } break;
                default: break;
              }
            }
            stack.push(arith(op, a, b, lineOf[at]));
            break;
          }
          case OP.NEG: {
            const v = stack.pop();
            if (typeof v !== 'number') throw new PebbleError("'-' needs a number", lineOf[at]);
            stack.push(-v);
            break;
          }
          case OP.NOT: stack.push(!truthy(stack.pop())); break;
          case OP.JMP: pc = code[pc]; break;
          case OP.JF: { const t = code[pc++]; if (!truthy(stack.pop())) pc = t; break; }
          case OP.JF_KEEP: { const t = code[pc++]; if (!truthy(stack[stack.length - 1])) pc = t; else stack.pop(); break; }
          case OP.JT_KEEP: { const t = code[pc++]; if (truthy(stack[stack.length - 1])) pc = t; else stack.pop(); break; }
          case OP.CALL: {
            const n = code[pc++];
            const a = stack.splice(stack.length - n, n);
            const f = stack.pop();
            stack.push(callValue(f, a, lineOf[at]));
            break;
          }
          case OP.RET: return stack.pop();
          case OP.TAILCALL: {
            const n = code[pc++];
            const a = stack.splice(stack.length - n, n);
            const f = stack.pop();
            if (!f || f.kind !== 'VMClosure') return callValue(f, a, lineOf[at]); // builtins: a plain call
            if (a.length !== f.proto.params.length) {
              throw new PebbleError(`expected ${f.proto.params.length} arguments but got ${a.length}`, lineOf[at]);
            }
            if (--fuel < 0) throw P.stepLimit(maxSteps, lineOf[at]);
            // reuse this execute() for f: same stack depth, fresh frame
            closure = f;
            ({ code, consts, lines: lineOf } = f.proto);
            const fresh = new Array(f.proto.nslots).fill(UNSET);
            for (let i = 0; i < a.length; i++) fresh[i] = a[i];
            scope = { v: fresh, p: f.scope };
            vars = fresh;
            stack.length = 0;
            handlers.length = 0;
            pc = 0;
            break;
          }
          case OP.CLOSURE: stack.push({ kind: 'VMClosure', proto: consts[code[pc++]], scope }); break;
          case OP.ENTER: scope = { v: new Array(code[pc++]).fill(UNSET), p: scope }; break;
          case OP.EXIT: for (let k = code[pc++]; k > 0; k--) scope = scope.p; break;
          case OP.ITER: stack.push({ items: iterate(stack.pop(), lineOf[at]), i: 0 }); break;
          case OP.TRY: handlers.push({ pc: code[pc++], sp: stack.length, scope }); break;
          case OP.ENDTRY: handlers.length -= code[pc++]; break;
          case OP.TICK: if (--fuel < 0) throw P.stepLimit(maxSteps, lineOf[at]); break;
          case OP.NEXT: {
            const t = code[pc++];
            const it = stack[stack.length - 1];
            if (it.i < it.items.length) stack.push(it.items[it.i++]);
            else { stack.pop(); pc = t; }
            break;
          }
          default: throw new PebbleError(`bad opcode ${code[at]} at ${at}`);
        }
      }
    } catch (thrown) {
      let e = thrown;
      if (e instanceof RangeError) e = P.stackOverflow(lineOf[at]);
      // builtins throw PebbleErrors without a line; give them the line of the failing instruction
      else if (e instanceof PebbleError && !e.line) e = new PebbleError(e.detail, lineOf[at], e.fatal);
      if (!(e instanceof PebbleError) || e.fatal || handlers.length === 0) throw e;
      const h = handlers.pop();
      stack.length = h.sp;
      scope = h.scope;
      stack.push(P.errorValue(e));
      pc = h.pc;
    }
    }
  }

  const root = { kind: 'VMClosure', proto: main, scope: null };
  // a host global may also replace a built-in of the same name
  const given = new Map(globals);
  execute(root, [...BUILTIN_NAMES, ...hostNames].map((n) => (given.has(n) ? given.get(n) : fns[n])));
  return lines;
}

function describe(p, pc) {
  const name = OPS[p.code[pc]];
  const n = ARGC[name] || 0;
  const args = p.code.slice(pc + 1, pc + 1 + n);
  let note = '';
  if (['CONST', 'UNDEF', 'SET_UNDEF', 'BIN'].includes(name)) note = show(p.consts[args[0]], true);
  if (name === 'LOAD' || name === 'SET') note = p.consts[args[2]];
  if (name === 'MAP') note = p.consts[args[0]].join(',');
  if (name === 'CLOSURE') note = p.consts[args[0]].name;
  return { name, n, args, note };
}

// A bounded rendering for the debugger: values can be large or even circular (a map that
// holds itself), so nesting and length are capped.
function shortShow(v, depth = 0) {
  if (v === UNSET) return '(not set)';
  if (v && v.items) return '<iterator>';
  if (v && v.kind === 'VMClosure') return `<fn ${v.proto.name}>`;
  if (typeof v === 'function') return '<builtin>';
  if (Array.isArray(v) || v instanceof Map) {
    if (depth >= 2) return Array.isArray(v) ? `[...${v.length}]` : `{...${v.size}}`;
    // (changed for the Ear: render only the first 8 items, so a big list costs nothing per step)
    const size = Array.isArray(v) ? v.length : v.size;
    const first = Array.isArray(v) ? v.slice(0, 8) : [...v].slice(0, 8);
    const items = Array.isArray(v) ? first.map((x) => shortShow(x, depth + 1)) : first.map(([k, x]) => `${k}: ${shortShow(x, depth + 1)}`);
    const shown = items.join(', ') + (size > 8 ? `, ... ${size - 8} more` : '');
    return Array.isArray(v) ? `[${shown}]` : `{${shown}}`;
  }
  return show(v, true);
}

// What the time-travel debugger records at each instruction.
function stepState(p, pc, stack, vars, depth) {
  const { name, args, note } = describe(p, pc);
  // (changed for the Ear: `locals` and `stack` are computed only when read, and copied at the
  // moment of the step, so a listener that ignores them pays nothing for them)
  const stackNow = stack.slice();
  const varsNow = vars.slice();
  let locals = null;
  let shown = null;
  return {
    fn: p.name, pc, line: p.lines[pc], op: `${name} ${args.join(' ')}`.trim(), note: String(note), depth,
    get locals() {
      if (!locals) {
        locals = (p.slotNames || []).map((n, i) => [n, varsNow[i]])
          .filter(([, v]) => typeof v !== 'function') // the global frame also holds every built-in
          .map(([n, v]) => [n, shortShow(v)]);
      }
      return locals;
    },
    get stack() { if (!shown) shown = stackNow.map(shortShow); return shown; },
  };
}

function traceLine(p, pc, stack) {
  const { name, args, note } = describe(p, pc);
  const shown = stack.slice(-4).map((v) => (v && v.items ? '<iter>' : v && v.kind === 'VMClosure' ? '<fn>' : show(v, true)));
  const top = `${stack.length > 4 ? '... ' : ''}${shown.join(' ')}`;
  return `${p.name.padEnd(10)} ${String(pc).padStart(4)} L${String(p.lines[pc]).padEnd(3)} ${(name + ' ' + args.join(' ')).padEnd(14)} ${String(note).padEnd(10)} | ${top}`;
}

function disassemble(proto) {
  const outLines = [];
  const protos = [proto];
  while (protos.length) {
    const p = protos.shift();
    outLines.push(`== ${p.name}(${p.params.join(', ')})  slots=${p.nslots}`);
    for (let pc = 0; pc < p.code.length;) {
      const { name, n, args, note } = describe(p, pc);
      if (name === 'CLOSURE') protos.push(p.consts[args[0]]);
      outLines.push(`${String(pc).padStart(5)}  L${String(p.lines[pc]).padEnd(4)} ${name.padEnd(9)} ${args.join(' ').padEnd(8)} ${note}`);
      pc += 1 + n;
    }
  }
  return outLines.join('\n');
}

module.exports = { compile, runVM, disassemble, OPS };
