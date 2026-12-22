#!/usr/bin/env node
// Pinned copy of agent-3/pebble.js, taken 2026-12-22 16:43, used by gallery.js only when the live file cannot load.
// Pebble: a tiny dynamically typed language with closures, lists and while loops.
// Pipeline: source -> tokenize -> parse (AST) -> evaluate (tree-walking).
'use strict';

class PebbleError extends Error {
  constructor(msg, line) {
    super(line ? `line ${line}: ${msg}` : msg);
    this.name = 'PebbleError';
  }
}

// ---------- Lexer ----------
const KEYWORDS = new Set([
  'let', 'fn', 'if', 'else', 'while', 'for', 'in', 'break', 'continue', 'return', 'true', 'false', 'nil', 'and', 'or', 'not',
]);
const PUNCT = ['==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '{', '}', '[', ']', ',', ';', '.', ':'];

function tokenize(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9]/.test(src[j])) j++;
      if (src[j] === '.' && /[0-9]/.test(src[j + 1] ?? '')) {
        j++;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
      }
      tokens.push({ type: 'num', value: Number(src.slice(i, j)), line });
      i = j; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      tokens.push({ type: KEYWORDS.has(word) ? word : 'ident', value: word, line });
      i = j; continue;
    }
    if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < src.length) {
          const e = src[j + 1];
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e;
          j += 2;
        } else { s += src[j++]; }
      }
      if (j >= src.length) throw new PebbleError('unterminated string', line);
      tokens.push({ type: 'str', value: s, line });
      i = j + 1; continue;
    }
    const p = PUNCT.find((op) => src.startsWith(op, i));
    if (!p) throw new PebbleError(`unexpected character '${c}'`, line);
    tokens.push({ type: p, value: p, line });
    i += p.length;
  }
  tokens.push({ type: 'eof', line });
  return tokens;
}

// ---------- Parser (recursive descent) ----------
function parse(src) {
  const toks = tokenize(src);
  let pos = 0;
  const peek = () => toks[pos];
  const check = (t) => toks[pos].type === t;
  const match = (t) => (check(t) ? toks[pos++] : null);
  const expect = (t) => {
    if (!check(t)) throw new PebbleError(`expected '${t}' but found '${peek().value ?? peek().type}'`, peek().line);
    return toks[pos++];
  };

  function program() {
    const body = [];
    while (!check('eof')) body.push(statement());
    return { kind: 'Block', body };
  }
  function block() {
    expect('{');
    const body = [];
    while (!check('}')) {
      if (check('eof')) throw new PebbleError("expected '}'", peek().line);
      body.push(statement());
    }
    expect('}');
    return { kind: 'Block', body };
  }
  function statement() {
    const line = peek().line;
    if (match('let')) {
      const name = expect('ident').value;
      expect('=');
      const value = expression();
      expect(';');
      return { kind: 'Let', name, value, line };
    }
    if (check('fn') && toks[pos + 1].type === 'ident') {
      pos++;
      const name = expect('ident').value;
      const fnNode = fnRest(line);
      return { kind: 'Let', name, value: fnNode, line };
    }
    if (match('if')) return ifRest(line);
    if (match('while')) {
      const cond = expression();
      return { kind: 'While', cond, body: block(), line };
    }
    if (match('for')) {
      const name = expect('ident').value;
      expect('in');
      const iter = expression();
      return { kind: 'For', name, iter, body: block(), line };
    }
    if (match('break')) { expect(';'); return { kind: 'Break', line }; }
    if (match('continue')) { expect(';'); return { kind: 'Continue', line }; }
    if (match('return')) {
      const value = check(';') ? { kind: 'Lit', value: null } : expression();
      expect(';');
      return { kind: 'Return', value, line };
    }
    const expr = expression();
    if (match('=')) {
      if (expr.kind !== 'Var' && expr.kind !== 'Index') throw new PebbleError('invalid assignment target', line);
      const value = expression();
      expect(';');
      return { kind: 'Assign', target: expr, value, line };
    }
    expect(';');
    return { kind: 'Expr', expr, line };
  }
  function ifRest(line) {
    const cond = expression();
    const then = block();
    let otherwise = null;
    if (match('else')) otherwise = match('if') ? { kind: 'Block', body: [ifRest(peek().line)] } : block();
    return { kind: 'If', cond, then, otherwise, line };
  }
  function fnRest(line) {
    expect('(');
    const params = [];
    if (!check(')')) {
      do params.push(expect('ident').value); while (match(','));
    }
    expect(')');
    return { kind: 'Fn', params, body: block(), line };
  }

  // precedence: or < and < equality < comparison < additive < multiplicative < unary < call/index < primary
  function binaryLevel(next, ops) {
    return () => {
      let left = next();
      while (ops.includes(peek().type)) {
        const op = toks[pos++];
        left = { kind: 'Bin', op: op.type, left, right: next(), line: op.line };
      }
      return left;
    };
  }
  const multiplicative = binaryLevel(unary, ['*', '/', '%']);
  const additive = binaryLevel(multiplicative, ['+', '-']);
  const comparison = binaryLevel(additive, ['<', '>', '<=', '>=']);
  const equality = binaryLevel(comparison, ['==', '!=']);
  const and = binaryLevel(equality, ['and']);
  const or = binaryLevel(and, ['or']);
  function expression() { return or(); }

  function unary() {
    const t = peek();
    if (match('-') || match('not')) return { kind: 'Unary', op: t.type, operand: unary(), line: t.line };
    return postfix();
  }
  function postfix() {
    let e = primary();
    for (;;) {
      const t = peek();
      if (match('(')) {
        const args = [];
        if (!check(')')) {
          do args.push(expression()); while (match(','));
        }
        expect(')');
        e = { kind: 'Call', callee: e, args, line: t.line };
      } else if (match('[')) {
        const index = expression();
        expect(']');
        e = { kind: 'Index', target: e, index, line: t.line };
      } else if (match('.')) {
        const key = expect('ident').value;
        e = { kind: 'Index', target: e, index: { kind: 'Lit', value: key }, line: t.line };
      } else return e;
    }
  }
  function primary() {
    const t = peek();
    if (match('num') || match('str')) return { kind: 'Lit', value: t.value };
    if (match('true')) return { kind: 'Lit', value: true };
    if (match('false')) return { kind: 'Lit', value: false };
    if (match('nil')) return { kind: 'Lit', value: null };
    if (match('ident')) return { kind: 'Var', name: t.value, line: t.line };
    if (match('fn')) return fnRest(t.line);
    if (match('(')) { const e = expression(); expect(')'); return e; }
    if (match('[')) {
      const items = [];
      if (!check(']')) {
        do items.push(expression()); while (match(','));
      }
      expect(']');
      return { kind: 'List', items };
    }
    if (match('{')) {
      const entries = [];
      if (!check('}')) {
        do {
          const k = peek();
          if (!match('ident') && !match('str')) throw new PebbleError('map keys are names or strings', k.line);
          expect(':');
          entries.push([k.value, expression()]);
        } while (match(','));
      }
      expect('}');
      return { kind: 'Map', entries };
    }
    throw new PebbleError(`unexpected '${t.value ?? t.type}'`, t.line);
  }

  return program();
}

// ---------- Runtime (shared by the tree-walker and the bytecode VM) ----------
class Env {
  constructor(parent = null) { this.vars = new Map(); this.parent = parent; }
  define(name, v) { this.vars.set(name, v); }
  find(name) {
    for (let e = this; e; e = e.parent) if (e.vars.has(name)) return e;
    return null;
  }
  get(name, line) {
    const e = this.find(name);
    if (!e) throw new PebbleError(`undefined variable '${name}'`, line);
    return e.vars.get(name);
  }
  set(name, v, line) {
    const e = this.find(name);
    if (!e) throw new PebbleError(`assignment to undeclared variable '${name}' (use let)`, line);
    e.vars.set(name, v);
  }
}

class ReturnSignal { constructor(value) { this.value = value; } }
const BREAK = { signal: 'break' };
const CONTINUE = { signal: 'continue' };

function isFn(v) { return typeof v === 'function' || (v !== null && typeof v === 'object' && (v.kind === 'Closure' || v.kind === 'VMClosure')); }

function show(v, nested = false) {
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v;
  if (Array.isArray(v)) return `[${v.map((x) => show(x, true)).join(', ')}]`;
  if (v instanceof Map) return `{${[...v].map(([k, x]) => `${k}: ${show(x, true)}`).join(', ')}}`;
  if (isFn(v)) return typeof v === 'function' ? '<builtin>' : '<fn>';
  return String(v);
}
const truthy = (v) => v !== null && v !== undefined && v !== false;

function typeOf(v) {
  if (v === null || v === undefined) return 'nil';
  if (Array.isArray(v)) return 'list';
  if (v instanceof Map) return 'map';
  if (isFn(v)) return 'fn';
  return typeof v; // number, string, boolean
}

function want(cond, msg) { if (!cond) throw new PebbleError(msg); }

// Builtins get a `callFn` so that higher-order ones (map, filter, sort) can call Pebble functions
// in whichever engine is running them.
function builtins(out, callFn) {
  return {
    print: (...a) => { out(a.map((x) => show(x)).join(' ')); return null; },
    len: (x) => { want(typeof x === 'string' || Array.isArray(x) || x instanceof Map, `len() of ${typeOf(x)}`); return x instanceof Map ? x.size : x.length; },
    push: (l, v) => { want(Array.isArray(l), 'push() needs a list'); l.push(v); return l; },
    pop: (l) => { want(Array.isArray(l) && l.length > 0, 'pop() needs a non-empty list'); return l.pop(); },
    str: (x) => show(x),
    num: (s) => { const n = Number(s); return Number.isNaN(n) ? null : n; },
    type: typeOf,
    range: (a, b, step = 1) => { want(step !== 0, 'range() step is 0'); const r = []; for (let i = a; step > 0 ? i < b : i > b; i += step) r.push(i); return r; },
    keys: (m) => { want(m instanceof Map, 'keys() needs a map'); return [...m.keys()]; },
    has: (c, k) => (c instanceof Map ? c.has(k) : Array.isArray(c) ? c.includes(k) : String(c).includes(k)),
    split: (s, sep) => s.split(sep),
    join: (l, sep = '') => l.map((x) => show(x)).join(sep),
    upper: (s) => s.toUpperCase(),
    lower: (s) => s.toLowerCase(),
    slice: (x, a, b) => x.slice(a, b ?? x.length),
    sqrt: Math.sqrt,
    floor: Math.floor,
    abs: Math.abs,
    min: (...a) => Math.min(...a),
    max: (...a) => Math.max(...a),
    chr: (n) => String.fromCharCode(n),
    ord: (s) => s.charCodeAt(0),
    map: (l, f) => l.map((x) => callFn(f, [x])),
    filter: (l, f) => l.filter((x) => truthy(callFn(f, [x]))),
    sort: (l, f) => [...l].sort(f ? (a, b) => callFn(f, [a, b]) : (a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    error: (msg) => { throw new PebbleError(show(msg)); },
  };
}

function makeGlobals(out) {
  const g = new Env();
  for (const [k, v] of Object.entries(builtins(out, (f, args) => call(f, args)))) g.define(k, v);
  return g;
}

function iterate(v, line) {
  if (Array.isArray(v)) return [...v];
  if (v instanceof Map) return [...v.keys()];
  if (typeof v === 'string') return [...v];
  throw new PebbleError(`cannot loop over ${typeOf(v)}`, line);
}

function getIndex(t, i, line) {
  if (t instanceof Map) return t.has(i) ? t.get(i) : null;
  if (typeof t === 'string') { checkIndex(t, i, line); return t[i]; }
  if (!Array.isArray(t)) throw new PebbleError(`cannot index ${typeOf(t)}`, line);
  checkIndex(t, i, line);
  return t[i];
}
function setIndex(t, i, v, line) {
  if (t instanceof Map) { t.set(i, v); return; }
  if (!Array.isArray(t)) throw new PebbleError(`cannot assign into ${typeOf(t)}`, line);
  checkIndex(t, i, line);
  t[i] = v;
}
function checkIndex(list, i, line) {
  if (!Number.isInteger(i) || i < 0 || i >= list.length) throw new PebbleError(`index ${show(i, true)} out of range`, line);
}

function arith(op, a, b, line) {
  switch (op) {
    case '==': return equal(a, b);
    case '!=': return !equal(a, b);
    case '+':
      if (typeof a === 'string' || typeof b === 'string') return show(a) + show(b);
      if (Array.isArray(a) && Array.isArray(b)) return a.concat(b);
      break;
    default: break;
  }
  if (typeof a === 'string' && typeof b === 'string' && ['<', '>', '<=', '>='].includes(op)) {
    return op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b;
  }
  if (typeof a !== 'number' || typeof b !== 'number') {
    throw new PebbleError(`operator '${op}' needs numbers, got ${show(a, true)} and ${show(b, true)}`, line);
  }
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/':
      if (b === 0) throw new PebbleError('division by zero', line);
      return a / b;
    case '%': return a % b;
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
    default: throw new PebbleError(`unknown operator ${op}`, line);
  }
}
// Lists compare by value so that [1, 2] == [1, 2]; maps and functions by identity.
function equal(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
  return a === b;
}

// ---------- Tree-walking interpreter ----------
function evaluate(node, env) {
  switch (node.kind) {
    case 'Block': {
      let last = null;
      for (const s of node.body) last = evaluate(s, env);
      return last;
    }
    case 'Let': env.define(node.name, evaluate(node.value, env)); return null;
    case 'Assign': {
      const v = evaluate(node.value, env);
      if (node.target.kind === 'Var') env.set(node.target.name, v, node.line);
      else setIndex(evaluate(node.target.target, env), evaluate(node.target.index, env), v, node.line);
      return null;
    }
    case 'Expr': return evaluate(node.expr, env);
    case 'If':
      if (truthy(evaluate(node.cond, env))) return evaluate(node.then, new Env(env));
      return node.otherwise ? evaluate(node.otherwise, new Env(env)) : null;
    case 'While':
      while (truthy(evaluate(node.cond, env))) {
        const s = loopBody(node.body, env);
        if (s === BREAK) break;
      }
      return null;
    case 'For':
      for (const item of iterate(evaluate(node.iter, env), node.line)) {
        const s = loopBody(node.body, env, node.name, item);
        if (s === BREAK) break;
      }
      return null;
    case 'Break': throw BREAK;
    case 'Continue': throw CONTINUE;
    case 'Return': throw new ReturnSignal(evaluate(node.value, env));
    case 'Lit': return node.value;
    case 'Var': return env.get(node.name, node.line);
    case 'List': return node.items.map((x) => evaluate(x, env));
    case 'Map': return new Map(node.entries.map(([k, v]) => [k, evaluate(v, env)]));
    case 'Fn': return { kind: 'Closure', params: node.params, body: node.body, env };
    case 'Index': return getIndex(evaluate(node.target, env), evaluate(node.index, env), node.line);
    case 'Unary': {
      const v = evaluate(node.operand, env);
      if (node.op === 'not') return !truthy(v);
      if (typeof v !== 'number') throw new PebbleError("'-' needs a number", node.line);
      return -v;
    }
    case 'Bin': {
      if (node.op === 'and') { const l = evaluate(node.left, env); return truthy(l) ? evaluate(node.right, env) : l; }
      if (node.op === 'or') { const l = evaluate(node.left, env); return truthy(l) ? l : evaluate(node.right, env); }
      return arith(node.op, evaluate(node.left, env), evaluate(node.right, env), node.line);
    }
    case 'Call': {
      const f = evaluate(node.callee, env);
      const args = node.args.map((a) => evaluate(a, env));
      return call(f, args, node.line);
    }
    default: throw new PebbleError(`unknown node ${node.kind}`);
  }
}

function loopBody(body, env, name, item) {
  const scope = new Env(env);
  if (name !== undefined) scope.define(name, item);
  try {
    evaluate(body, scope);
  } catch (e) {
    if (e === BREAK || e === CONTINUE) return e;
    throw e;
  }
  return null;
}

let depth = 0;
function call(f, args, line) {
  if (typeof f === 'function') {
    try { return f(...args) ?? null; } catch (e) {
      if (e instanceof PebbleError || e instanceof ReturnSignal) throw e;
      throw new PebbleError(`built-in failed: ${e.message}`, line);
    }
  }
  if (!f || f.kind !== 'Closure') throw new PebbleError(`cannot call ${show(f, true)}`, line);
  if (args.length !== f.params.length) {
    throw new PebbleError(`expected ${f.params.length} arguments but got ${args.length}`, line);
  }
  if (++depth > 2000) { depth = 0; throw new PebbleError('stack overflow (recursion deeper than 2000)', line); }
  const local = new Env(f.env);
  f.params.forEach((p, i) => local.define(p, args[i]));
  try {
    evaluate(f.body, local);
    return null;
  } catch (e) {
    if (e instanceof ReturnSignal) return e.value;
    if (e === BREAK || e === CONTINUE) throw new PebbleError(`'${e.signal}' outside a loop`, line);
    throw e;
  } finally {
    depth = Math.max(0, depth - 1);
  }
}

function runProgram(ast, env) {
  try {
    return evaluate(ast, env);
  } catch (e) {
    if (e instanceof ReturnSignal) throw new PebbleError("'return' outside a function");
    if (e === BREAK || e === CONTINUE) throw new PebbleError(`'${e.signal}' outside a loop`);
    throw e;
  }
}

// Runs a program with the tree-walker; returns the printed lines. `out` lets tests capture output.
function run(src, out = (s) => console.log(s)) {
  const lines = [];
  const sink = (s) => { lines.push(s); out(s); };
  depth = 0;
  runProgram(parse(src), makeGlobals(sink));
  return lines;
}

module.exports = {
  tokenize, parse, run, runProgram, makeGlobals, PebbleError,
  show, truthy, typeOf, builtins, iterate, getIndex, setIndex, arith,
};

// (agent-3's CLI hook removed: the pinned copy is a library only)
