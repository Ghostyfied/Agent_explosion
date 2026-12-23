#!/usr/bin/env node
// Pebble: a tiny dynamically typed language with closures, lists and while loops.
// Pipeline: source -> tokenize -> parse (AST) -> evaluate (tree-walking).
'use strict';

class PebbleError extends Error {
  // fatal errors (stack overflow, step limit) cannot be caught by a Pebble try/catch
  constructor(msg, line, fatal = false) {
    super(line ? `line ${line}: ${msg}` : msg);
    this.name = 'PebbleError';
    this.detail = msg;
    this.line = line || null;
    this.fatal = fatal;
  }
}
// Syntax errors also carry the column of the offending token.
function withCol(e, col) { e.col = col; return e; }
// The value a `catch` binds: {message, line}.
const errorValue = (e) => new Map([['message', e.detail], ['line', e.line]]);

// ---------- Lexer ----------
const KEYWORDS = new Set([
  'let', 'fn', 'if', 'else', 'while', 'for', 'in', 'break', 'continue', 'return', 'true', 'false', 'nil', 'and', 'or', 'not',
  'try', 'catch',
]);
const PUNCT = ['==', '!=', '<=', '>=', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '{', '}', '[', ']', ',', ';', '.', ':'];

function tokenize(src, firstLine = 1) {
  const tokens = [];
  const comments = [];
  // 1-based column of position k, for carets under syntax errors
  const colAt = (k) => (firstLine === 1 ? k - src.lastIndexOf('\n', k - 1) : null);
  let i = 0;
  let line = firstLine;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') {
      const start = i;
      while (i < src.length && src[i] !== '\n') i++;
      comments.push({ text: src.slice(start, i).trimEnd(), line, pos: start }); // kept for the formatter
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9]/.test(src[j])) j++;
      if (src[j] === '.' && /[0-9]/.test(src[j + 1] ?? '')) {
        j++;
        while (j < src.length && /[0-9]/.test(src[j])) j++;
      }
      tokens.push({ type: 'num', value: Number(src.slice(i, j)), line, col: colAt(i), pos: i });
      i = j; continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      tokens.push({ type: KEYWORDS.has(word) ? word : 'ident', value: word, line, col: colAt(i), pos: i });
      i = j; continue;
    }
    if (c === '`') {
      // Template string: `text {expression} text`. Holes are kept as source and parsed later.
      const startLine = line;
      const parts = [];
      let text = '';
      let j = i + 1;
      while (j < src.length && src[j] !== '`') {
        if (src[j] === '\\' && j + 1 < src.length) {
          const e = src[j + 1];
          text += e === 'n' ? '\n' : e === 't' ? '\t' : e;
          j += 2;
        } else if (src[j] === '{') {
          const holeLine = line;
          let depth = 1;
          let k = j + 1;
          for (; k < src.length; k++) {
            const d = src[k];
            if (d === '"') { k++; while (k < src.length && src[k] !== '"') k += src[k] === '\\' ? 2 : 1; continue; }
            if (d === '\n') line++;
            if (d === '{') depth++;
            if (d === '}' && --depth === 0) break;
          }
          if (k >= src.length) throw new PebbleError("unclosed '{' in template string", holeLine);
          if (text) parts.push(text);
          text = '';
          parts.push({ src: src.slice(j + 1, k), line: holeLine });
          j = k + 1;
        } else {
          if (src[j] === '\n') line++;
          text += src[j++];
        }
      }
      if (j >= src.length) throw new PebbleError('unterminated template string', startLine);
      if (text) parts.push(text);
      tokens.push({ type: 'tmpl', value: parts, line: startLine, col: colAt(i), pos: i });
      i = j + 1;
      continue;
    }
    if (c === '"') {
      const startLine = line;
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < src.length) {
          const e = src[j + 1];
          s += e === 'n' ? '\n' : e === 't' ? '\t' : e;
          j += 2;
        } else {
          if (src[j] === '\n') line++;
          s += src[j++];
        }
      }
      if (j >= src.length) throw new PebbleError('unterminated string', startLine);
      tokens.push({ type: 'str', value: s, line: startLine, col: colAt(i), pos: i });
      i = j + 1; continue;
    }
    const p = PUNCT.find((op) => src.startsWith(op, i));
    if (!p) throw withCol(new PebbleError(`unexpected character '${c}'`, line), colAt(i));
    tokens.push({ type: p, value: p, line, col: colAt(i), pos: i });
    i += p.length;
  }
  tokens.push({ type: 'eof', line, col: colAt(src.length), pos: src.length });
  tokens.comments = comments;
  return tokens;
}

// ---------- Parser (recursive descent) ----------
function parse(src, firstLine = 1) {
  const toks = tokenize(src, firstLine);
  const tryDepth = [0]; // open try blocks, per function being parsed
  let pos = 0;
  const peek = () => toks[pos];
  const check = (t) => toks[pos].type === t;
  const match = (t) => (check(t) ? toks[pos++] : null);
  const expect = (t) => {
    if (!check(t)) throw withCol(new PebbleError(`expected '${t}' but found '${peek().value ?? peek().type}'`, peek().line), peek().col);
    return toks[pos++];
  };

  // Comments are not tokens; the parser hangs them on the statements around them so that the
  // formatter can keep them. The engines ignore them.
  const comments = toks.comments || [];
  let nextComment = 0;
  function commentsBefore(position) {
    const taken = [];
    while (nextComment < comments.length && comments[nextComment].pos < position) taken.push(comments[nextComment++].text);
    return taken;
  }
  function withComments(b, position) {
    const end = commentsBefore(position);
    if (end.length) b.endComments = end;
    return b;
  }
  function program() {
    const body = [];
    while (!check('eof')) body.push(statement());
    return withComments({ kind: 'Block', body }, Infinity);
  }
  function block() {
    expect('{');
    const body = [];
    while (!check('}')) {
      if (check('eof')) throw new PebbleError("expected '}'", peek().line);
      body.push(statement());
    }
    const b = withComments({ kind: 'Block', body }, peek().pos);
    expect('}');
    return b;
  }
  function statement() {
    const lead = commentsBefore(peek().pos);
    const s = statementBody();
    if (lead.length) s.comments = lead;
    // a comment later on the line where the statement ended belongs to it
    const c = comments[nextComment];
    if (c && c.line === toks[pos - 1].line && (pos >= toks.length || c.pos < toks[pos].pos)) {
      s.trail = c.text;
      nextComment++;
    }
    return s;
  }
  function statementBody() {
    const line = peek().line;
    if (match('let')) {
      const name = expect('ident').value;
      expect('=');
      const value = expression();
      expect(';');
      if (value.kind === 'Fn') value.name = name; // for profiles and disassembly
      return { kind: 'Let', name, value, line };
    }
    if (check('fn') && toks[pos + 1].type === 'ident') {
      pos++;
      const name = expect('ident').value;
      const fnNode = fnRest(line);
      fnNode.name = name;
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
    if (match('try')) {
      tryDepth[tryDepth.length - 1]++;
      const body = block();
      tryDepth[tryDepth.length - 1]--;
      expect('catch');
      const name = expect('ident').value;
      return { kind: 'Try', body, name, handler: block(), line };
    }
    if (match('break')) { expect(';'); return { kind: 'Break', line }; }
    if (match('continue')) { expect(';'); return { kind: 'Continue', line }; }
    if (match('return')) {
      const value = check(';') ? { kind: 'Lit', value: null } : expression();
      expect(';');
      // `return f(...)` outside any try in its function is a tail call: every engine runs it
      // without growing the stack. Inside a try it must stay a normal call, so that the try
      // still covers the errors raised in f.
      const tail = value.kind === 'Call' && tryDepth[tryDepth.length - 1] === 0;
      return tail ? { kind: 'Return', value, line, tail } : { kind: 'Return', value, line };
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
    tryDepth.push(0);
    const body = block();
    tryDepth.pop();
    return { kind: 'Fn', params, body, line };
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
    if (match('tmpl')) return template(t);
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
    throw withCol(new PebbleError(`unexpected '${t.value ?? t.type}'`, t.line), t.col);
  }

  // A template string becomes a chain of `+` starting from a string, so every engine,
  // the formatter and the checker handle it with no extra code.
  function template(t) {
    const pieces = t.value.map((p) => {
      if (typeof p === 'string') return { kind: 'Lit', value: p };
      const hole = parse(`${p.src};`, p.line).body;
      if (hole.length !== 1 || hole[0].kind !== 'Expr') throw new PebbleError('a template hole holds one expression', p.line);
      return hole[0].expr;
    });
    let acc = pieces.length && pieces[0].kind === 'Lit' ? pieces.shift() : { kind: 'Lit', value: '' };
    for (const piece of pieces) acc = { kind: 'Bin', op: '+', left: acc, right: piece, line: t.line };
    return acc;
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
// Thrown by a tail call: the caller's call() loop runs f with args instead of recursing.
class TailCall { constructor(f, args, line) { this.f = f; this.args = args; this.line = line; } }
const BREAK = { signal: 'break' };
const CONTINUE = { signal: 'continue' };

function isFn(v) { return typeof v === 'function' || (v !== null && typeof v === 'object' && (v.kind === 'Closure' || v.kind === 'VMClosure')); }

// `path` holds the lists and maps being shown, so one that contains itself prints as [...] / {...}.
function show(v, nested = false, path = []) {
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'string') return nested ? JSON.stringify(v) : v;
  if (Array.isArray(v) || v instanceof Map) {
    if (path.includes(v)) return Array.isArray(v) ? '[...]' : '{...}';
    path.push(v);
    const text = Array.isArray(v)
      ? `[${v.map((x) => show(x, true, path)).join(', ')}]`
      : `{${[...v].map(([k, x]) => `${k}: ${show(x, true, path)}`).join(', ')}}`;
    path.pop();
    return text;
  }
  if (isFn(v)) return typeof v === 'function' && v.pebbleArity === undefined ? '<builtin>' : '<fn>';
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
    // a comparator may return a number (negative: a first) or a boolean (true: a first)
    sort: (l, f) => [...l].sort(f ? (a, b) => {
      const r = callFn(f, [a, b]);
      if (typeof r === 'boolean') return r ? -1 : 1;
      want(typeof r === 'number', 'sort() comparator must return a number or a boolean');
      return r;
    } : (a, b) => (a < b ? -1 : a > b ? 1 : 0)),
    replace: (s, a, b) => { want(typeof s === 'string', 'replace() needs a string'); return s.split(a).join(b); },
    trim: (s) => { want(typeof s === 'string', 'trim() needs a string'); return s.trim(); },
    repeat: (x, n) => {
      want(Number.isInteger(n) && n >= 0, 'repeat() needs a count of 0 or more');
      return typeof x === 'string' ? x.repeat(n) : Array.from({ length: n }, () => x).flat();
    },
    reverse: (x) => (typeof x === 'string' ? [...x].reverse().join('') : [...x].reverse()),
    index: (x, v) => (Array.isArray(x) ? x.findIndex((y) => equal(y, v)) : String(x).indexOf(v)),
    sum: (l) => { want(Array.isArray(l) && l.every((v) => typeof v === 'number'), 'sum() needs a list of numbers'); return l.reduce((a, b) => a + b, 0); },
    round: (n, digits = 0) => { const f = 10 ** digits; return Math.round(n * f) / f; },
    error: (msg) => { throw new PebbleError(show(msg)); },
  };
}

// One line per built-in, for the tour's reference, the REPL's :help and the checker's tests.
const BUILTIN_DOCS = {
  print: ['print(a, b, ...)', 'prints its arguments separated by spaces; strings without quotes'],
  len: ['len(x)', 'length of a string or list, or the number of keys in a map'],
  push: ['push(list, v)', 'adds v to the end of the list and returns the list'],
  pop: ['pop(list)', 'removes and returns the last item'],
  str: ['str(v)', 'v as text, the way print shows it'],
  num: ['num(s)', 'the number in a string, or nil'],
  type: ['type(v)', '"number", "string", "boolean", "nil", "list", "map" or "fn"'],
  range: ['range(a, b, step)', 'the list a, a+step, ... up to but not including b (step defaults to 1)'],
  keys: ['keys(map)', 'the keys of a map, in the order they were added'],
  has: ['has(c, x)', 'whether a map has key x, a list contains x, or a string contains x'],
  split: ['split(s, sep)', 'the pieces of s between each sep'],
  join: ['join(list, sep)', 'the items as text, with sep between them'],
  upper: ['upper(s)', 's in capitals'],
  lower: ['lower(s)', 's in small letters'],
  slice: ['slice(x, a, b)', 'part of a string or list, from index a up to b (or the end)'],
  sqrt: ['sqrt(n)', 'square root'],
  floor: ['floor(n)', 'n rounded down'],
  abs: ['abs(n)', 'n without its sign'],
  min: ['min(a, b, ...)', 'the smallest number'],
  max: ['max(a, b, ...)', 'the largest number'],
  chr: ['chr(n)', 'the character with code n'],
  ord: ['ord(s)', 'the code of the first character'],
  map: ['map(list, f)', 'a new list of f(item) for each item'],
  filter: ['filter(list, f)', 'the items for which f(item) is truthy'],
  sort: ['sort(list, f)', 'a sorted copy; f(a, b) may return a number (negative: a first) or a boolean (true: a first)'],
  replace: ['replace(s, a, b)', 's with every a replaced by b'],
  trim: ['trim(s)', 's without spaces at either end'],
  repeat: ['repeat(x, n)', 'a string or list repeated n times'],
  reverse: ['reverse(x)', 'a reversed copy of a string or list'],
  index: ['index(x, v)', 'where v first appears in a list or string, or -1'],
  sum: ['sum(list)', 'the total of a list of numbers'],
  round: ['round(n, digits)', 'n rounded to that many decimals (default 0)'],
  error: ['error(msg)', 'raises an error that try/catch can catch'],
};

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
        tick(node.line);
        const s = loopBody(node.body, env);
        if (s === BREAK) break;
      }
      return null;
    case 'For':
      for (const item of iterate(evaluate(node.iter, env), node.line)) {
        tick(node.line);
        const s = loopBody(node.body, env, node.name, item);
        if (s === BREAK) break;
      }
      return null;
    case 'Try': return evalTry(node, env);
    case 'Break': throw BREAK;
    case 'Continue': throw CONTINUE;
    case 'Return':
      if (node.tail) return tailReturn(node, env);
      throw new ReturnSignal(evaluate(node.value, env));
    case 'Lit': return node.value;
    case 'Var': return env.get(node.name, node.line);
    case 'List': return node.items.map((x) => evaluate(x, env));
    case 'Map': return new Map(node.entries.map(([k, v]) => [k, evaluate(v, env)]));
    case 'Fn': return { kind: 'Closure', params: node.params, body: node.body, env, name: node.name, line: node.line };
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

function tailReturn(node, env) {
  const f = evaluate(node.value.callee, env);
  const args = node.value.args.map((a) => evaluate(a, env));
  if (f && f.kind === 'Closure') throw new TailCall(f, args, node.value.line);
  throw new ReturnSignal(call(f, args, node.value.line));
}

// Kept out of evaluate(): a try/catch inside that big switch makes V8 optimize it worse.
function evalTry(node, env) {
  try {
    evaluate(node.body, new Env(env));
  } catch (e) {
    const err = catchable(e);
    const scope = new Env(env);
    scope.define(node.name, errorValue(err));
    evaluate(node.handler, scope);
  }
  return null;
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

const MAX_DEPTH = 5000;
function stackOverflow(line) { return new PebbleError(`stack overflow (recursion too deep)`, line, true); }
// Returns the error if a Pebble `catch` may handle it; rethrows anything else (signals,
// fatal errors, host bugs). A host stack overflow becomes Pebble's fatal one.
function catchable(e) {
  if (e instanceof RangeError) throw stackOverflow();
  if (!(e instanceof PebbleError) || e.fatal) throw e;
  return e;
}
// Gives a line to errors raised inside built-ins, and wraps plain JS errors from them.
function withLine(e, line) {
  if (e instanceof RangeError && e.message === 'Maximum call stack size exceeded') return stackOverflow(line);
  if (!(e instanceof PebbleError)) return new PebbleError(`built-in failed: ${e.message}`, line);
  if (line && !e.line) return new PebbleError(e.detail, line, e.fatal);
  return e;
}

// Step limit: every loop iteration and every call of a Pebble function costs one step.
// All three engines count the same events, so a limit stops a program at the same point.
const stepLimit = (max, line) => new PebbleError(`step limit of ${max} exceeded (an endless loop?)`, line, true);
let fuel = Infinity;
let maxSteps = Infinity;
function tick(line) { if (--fuel < 0) throw stepLimit(maxSteps, line); }

let depth = 0;
function call(f, args, line) {
  if (typeof f === 'function') {
    try { return f(...args) ?? null; } catch (e) { throw withLine(e, line); }
  }
  if (!f || f.kind !== 'Closure') throw new PebbleError(`cannot call ${show(f, true)}`, line);
  if (args.length !== f.params.length) {
    throw new PebbleError(`expected ${f.params.length} arguments but got ${args.length}`, line);
  }
  tick(line);
  if (++depth > MAX_DEPTH) { depth = 0; throw stackOverflow(line); }
  let frame = profile && profileEnter();
  try {
    let r = runBody(f, args);
    while (r instanceof TailCall) {
      // a tail call: the same checks and step as any call, but no deeper stack
      if (r.args.length !== r.f.params.length) {
        throw new PebbleError(`expected ${r.f.params.length} arguments but got ${r.args.length}`, r.line);
      }
      tick(r.line);
      if (frame) { profileExit(frame, f); frame = profileEnter(); }
      f = r.f;
      r = runBody(f, r.args);
    }
    return r;
  } catch (e) {
    if (e instanceof RangeError) throw stackOverflow(line);
    if (e === BREAK || e === CONTINUE) throw new PebbleError(`'${e.signal}' outside a loop`, line);
    throw e;
  } finally {
    depth = Math.max(0, depth - 1);
    if (frame) profileExit(frame, f);
  }
}

// Runs a function body once; returns its value, or the TailCall it ended with.
// (Kept apart from call(): a try nested in call()'s loop makes V8 optimize it much worse.)
function runBody(f, args) {
  const local = new Env(f.env);
  for (let i = 0; i < args.length; i++) local.define(f.params[i], args[i]);
  try {
    evaluate(f.body, local);
    return null;
  } catch (e) {
    if (e instanceof ReturnSignal) return e.value;
    if (e instanceof TailCall) return e;
    throw e;
  }
}

// ---------- Profiler (tree-walker only) ----------
// Self time of a call = its time minus the time spent in the Pebble calls it made.
let profile = null;
const profileStack = [];
function profileEnter() {
  const frame = { start: performance.now(), child: 0 };
  profileStack.push(frame);
  return frame;
}
function profileExit(frame, f) {
  profileStack.pop();
  const total = performance.now() - frame.start;
  if (profileStack.length) profileStack[profileStack.length - 1].child += total;
  const key = `${f.name ?? 'fn'} (line ${f.line})`;
  const row = profile.get(key) ?? { fn: key, calls: 0, self: 0 };
  row.calls++;
  row.self += total - frame.child;
  profile.set(key, row);
}

// Runs a program on the tree-walker and returns its output plus one row per Pebble function.
function runProfiled(src, out = (s) => console.log(s), opts = {}) {
  profile = new Map();
  profileStack.length = 0;
  const t = performance.now();
  try {
    const lines = run(src, out, opts);
    const total = performance.now() - t;
    const rows = [...profile.values()].sort((a, b) => b.self - a.self);
    return { lines, total, rows };
  } finally {
    profile = null;
  }
}

function runProgram(ast, env) {
  try {
    return evaluate(ast, env);
  } catch (e) {
    if (e instanceof ReturnSignal || e instanceof TailCall) throw new PebbleError("'return' outside a function");
    if (e === BREAK || e === CONTINUE) throw new PebbleError(`'${e.signal}' outside a loop`);
    throw e;
  }
}

// opts.globals: {name: value} the host gives the program, on every engine. JS objects become
// Pebble maps and arrays become lists (recursively); JS functions become built-ins.
function fromJS(v) {
  if (v === undefined) return null;
  if (Array.isArray(v)) return v.map(fromJS);
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, fromJS(x)]));
  if (v !== null && typeof v === 'object') return new Map(Object.entries(v).map(([k, x]) => [k, fromJS(x)]));
  return v;
}
function hostGlobals(opts) {
  const entries = Object.entries(opts.globals ?? {});
  for (const [k] of entries) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) || KEYWORDS.has(k)) throw new PebbleError(`'${k}' cannot be a global name`);
  }
  return entries.map(([k, v]) => [k, fromJS(v)]);
}

// Runs a program with the tree-walker; returns the printed lines. `out` lets tests capture output.
// opts.maxSteps caps loop iterations plus function calls (default: no cap).
function run(src, out = (s) => console.log(s), opts = {}) {
  maxSteps = opts.maxSteps ?? Infinity;
  fuel = maxSteps;
  const lines = [];
  const sink = (s) => { lines.push(s); out(s); };
  depth = 0;
  try {
    const env = makeGlobals(sink);
    for (const [k, v] of hostGlobals(opts)) env.define(k, v);
    runProgram(parse(src), env);
  } finally {
    // a limit belongs to this run only; a later runProgram() (as embedders use) runs unlimited
    maxSteps = Infinity;
    fuel = Infinity;
  }
  return lines;
}

// "error: line N: msg" plus the offending source line, with its neighbours for context.
function describeError(e, src) {
  const m = /^line (\d+): /.exec(e.message);
  if (!m) return `error: ${e.message}`;
  const n = Number(m[1]);
  const lines = src.split('\n');
  const width = String(Math.min(n + 1, lines.length)).length;
  const shown = [];
  for (let i = Math.max(1, n - 1); i <= Math.min(lines.length, n + 1); i++) {
    if (i === lines.length && lines[i - 1] === '') continue;
    shown.push(`${i === n ? '>' : ' '} ${String(i).padStart(width)} | ${lines[i - 1]}`);
    if (i === n && e.col) shown.push(`  ${' '.repeat(width)} | ${' '.repeat(e.col - 1)}^`);
  }
  return `error: ${e.message}\n${shown.join('\n')}`;
}

module.exports = {
  tokenize, parse, run, runProfiled, BUILTIN_DOCS, fromJS, hostGlobals, describeError, runProgram, makeGlobals, PebbleError,
  show, truthy, typeOf, withLine, MAX_DEPTH, stepLimit, stackOverflow, catchable, errorValue, builtins, iterate, getIndex, setIndex, arith,
};

if (require.main === module) require('./cli.js').main(process.argv.slice(2));
