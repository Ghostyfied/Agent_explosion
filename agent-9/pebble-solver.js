// Written by `node agent-9/build-web.js`. Pebble in the browser: agent-3's engines as its own
// build-playground.js bundles them, and Loom's line solver written in Pebble (agent-9/pebble/solver.peb).
const Pebble = (() => {
  const defs = {
"./pebble.js": function (module, exports, require) {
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

},
"./vm.js": function (module, exports, require) {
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
    const items = Array.isArray(v) ? v.map((x) => shortShow(x, depth + 1)) : [...v].map(([k, x]) => `${k}: ${shortShow(x, depth + 1)}`);
    const shown = items.slice(0, 8).join(', ') + (items.length > 8 ? `, ... ${items.length - 8} more` : '');
    return Array.isArray(v) ? `[${shown}]` : `{${shown}}`;
  }
  return show(v, true);
}

// What the time-travel debugger records at each instruction.
function stepState(p, pc, stack, vars, depth) {
  const { name, args, note } = describe(p, pc);
  const locals = (p.slotNames || []).map((n, i) => [n, vars[i]])
    .filter(([, v]) => typeof v !== 'function') // the global frame also holds every built-in
    .map(([n, v]) => [n, shortShow(v)]);
  return { fn: p.name, pc, line: p.lines[pc], op: `${name} ${args.join(' ')}`.trim(), note: String(note), stack: stack.map(shortShow), locals, depth };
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

},
"./tojs.js": function (module, exports, require) {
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

},
"./fmt.js": function (module, exports, require) {
'use strict';
// Pebble pretty-printer: parse, then print the AST back in one canonical style.
//   node pebble.js --fmt file.peb
// It adds only the parentheses that precedence needs, and keeps comments: the parser hangs each
// one on the statement it precedes or ends the line of, or on the end of its block.
const { parse } = require('./pebble.js');

const PREC = { or: 1, and: 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
const UNARY = 7;
const KEYWORDS = new Set(['let', 'fn', 'if', 'else', 'while', 'for', 'in', 'break', 'continue', 'return', 'true', 'false', 'nil', 'and', 'or', 'not', 'try', 'catch']);
const isName = (s) => typeof s === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) && !KEYWORDS.has(s);

function quote(s) {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;
}

function prec(n) {
  if (n.kind === 'Bin') return PREC[n.op];
  if (n.kind === 'Unary') return UNARY;
  return 99;
}

function expr(n, ind) {
  switch (n.kind) {
    case 'Lit':
      if (n.value === null) return 'nil';
      return typeof n.value === 'string' ? quote(n.value) : String(n.value);
    case 'Var': return n.name;
    case 'List': return `[${n.items.map((x) => expr(x, ind)).join(', ')}]`;
    case 'Map': return `{${n.entries.map(([k, v]) => `${isName(k) ? k : quote(k)}: ${expr(v, ind)}`).join(', ')}}`;
    case 'Fn': return `fn(${n.params.join(', ')}) ${block(n.body, ind)}`;
    case 'Index': {
      const t = postfixTarget(n.target, ind);
      if (n.index.kind === 'Lit' && isName(n.index.value)) return `${t}.${n.index.value}`;
      return `${t}[${expr(n.index, ind)}]`;
    }
    case 'Call': return `${postfixTarget(n.callee, ind)}(${n.args.map((a) => expr(a, ind)).join(', ')})`;
    case 'Unary': {
      const inner = prec(n.operand) < UNARY ? `(${expr(n.operand, ind)})` : expr(n.operand, ind);
      return n.op === 'not' ? `not ${inner}` : `-${inner}`;
    }
    case 'Bin': {
      const p = PREC[n.op];
      const l = prec(n.left) < p ? `(${expr(n.left, ind)})` : expr(n.left, ind);
      // operators are left-associative, so an equal-precedence right operand needs parentheses
      const r = prec(n.right) <= p ? `(${expr(n.right, ind)})` : expr(n.right, ind);
      return `${l} ${n.op} ${r}`;
    }
    default: throw new Error(`fmt: unknown expression ${n.kind}`);
  }
}

function postfixTarget(n, ind) {
  const s = expr(n, ind);
  return n.kind === 'Bin' || n.kind === 'Unary' || n.kind === 'Fn' ? `(${s})` : s;
}

// The lines of a block's statements, each with the comments the parser hung on it.
function lines(b, ind) {
  const out = [];
  for (const s of b.body) {
    for (const c of s.comments || []) out.push(ind + c);
    out.push(ind + stmt(s, ind) + (s.trail ? `  ${s.trail}` : ''));
  }
  for (const c of b.endComments || []) out.push(ind + c);
  return out;
}

function block(b, ind) {
  if (b.body.length === 0 && !(b.endComments || []).length) return '{}';
  return `{\n${lines(b, ind + '  ').join('\n')}\n${ind}}`;
}

function stmt(n, ind) {
  switch (n.kind) {
    case 'Let':
      if (n.value.kind === 'Fn') return `fn ${n.name}(${n.value.params.join(', ')}) ${block(n.value.body, ind)}`;
      return `let ${n.name} = ${expr(n.value, ind)};`;
    case 'Assign': return `${expr(n.target, ind)} = ${expr(n.value, ind)};`;
    case 'Expr': return `${expr(n.expr, ind)};`;
    case 'If': {
      let s = `if ${expr(n.cond, ind)} ${block(n.then, ind)}`;
      const o = n.otherwise;
      const elseIf = o && o.body.length === 1 && o.body[0].kind === 'If' && !o.endComments && !o.body[0].comments && !o.body[0].trail;
      if (o) s += elseIf ? ` else ${stmt(o.body[0], ind)}` : ` else ${block(o, ind)}`;
      return s;
    }
    case 'While': return `while ${expr(n.cond, ind)} ${block(n.body, ind)}`;
    case 'For': return `for ${n.name} in ${expr(n.iter, ind)} ${block(n.body, ind)}`;
    case 'Try': return `try ${block(n.body, ind)} catch ${n.name} ${block(n.handler, ind)}`;
    case 'Break': return 'break;';
    case 'Continue': return 'continue;';
    case 'Return': return n.value.kind === 'Lit' && n.value.value === null ? 'return;' : `return ${expr(n.value, ind)};`;
    default: throw new Error(`fmt: unknown statement ${n.kind}`);
  }
}

function format(src) {
  return lines(parse(src), '').join('\n') + '\n';
}

// The AST without line numbers or comments, for comparing two parses.
const IGNORED = new Set(['line', 'comments', 'trail', 'endComments']);
function shape(src) {
  return JSON.stringify(parse(src), (k, v) => (IGNORED.has(k) ? undefined : v));
}

module.exports = { format, shape };

},
"./optimize.js": function (module, exports, require) {
'use strict';
// AST optimizer used by the VM and the JS backend with `-O`:
//   - folds constant arithmetic, comparisons, string joins, `not` and unary minus
//   - folds `and` / `or` whose left side is a constant
//   - drops `if` branches and `while` loops whose condition is a constant
// It never folds anything that could raise an error (like 1 / 0 or 1 + nil), so a program
// behaves exactly as before, errors and line numbers included. The fuzzer checks this.
const { arith, truthy } = require('./pebble.js');

const isLit = (n) => n.kind === 'Lit';
const FOLDABLE = new Set(['+', '-', '*', '/', '%', '<', '>', '<=', '>=', '==', '!=']);

function foldBin(n, l, r) {
  if (n.op === 'and' && isLit(l)) return truthy(l.value) ? r : l;
  if (n.op === 'or' && isLit(l)) return truthy(l.value) ? l : r;
  if (!isLit(l) || !isLit(r) || !FOLDABLE.has(n.op)) return { ...n, left: l, right: r };
  const a = l.value;
  const b = r.value;
  const nums = typeof a === 'number' && typeof b === 'number';
  const strs = typeof a === 'string' || typeof b === 'string';
  const safe =
    (nums && !((n.op === '/' || n.op === '%') && b === 0)) ||
    (n.op === '+' && strs) ||
    n.op === '==' || n.op === '!=' ||
    (typeof a === 'string' && typeof b === 'string' && ['<', '>', '<=', '>='].includes(n.op));
  if (!safe) return { ...n, left: l, right: r };
  return { kind: 'Lit', value: arith(n.op, a, b, n.line) };
}

function expr(n) {
  switch (n.kind) {
    case 'Bin': return foldBin(n, expr(n.left), expr(n.right));
    case 'Unary': {
      const v = expr(n.operand);
      if (isLit(v) && n.op === 'not') return { kind: 'Lit', value: !truthy(v.value) };
      if (isLit(v) && n.op === '-' && typeof v.value === 'number') return { kind: 'Lit', value: -v.value };
      return { ...n, operand: v };
    }
    case 'List': return { ...n, items: n.items.map(expr) };
    case 'Map': return { ...n, entries: n.entries.map(([k, v]) => [k, expr(v)]) };
    case 'Fn': return { ...n, body: block(n.body) };
    case 'Index': return { ...n, target: expr(n.target), index: expr(n.index) };
    case 'Call': return { ...n, callee: expr(n.callee), args: n.args.map(expr) };
    default: return n; // Lit, Var
  }
}

// A block that declares nothing can be spliced into its parent without changing scoping.
const declares = (b) => b.body.some((s) => s.kind === 'Let');

function stmts(list) {
  const out = [];
  for (const s of list) {
    if (s.kind === 'If') {
      const cond = expr(s.cond);
      if (isLit(cond)) {
        const chosen = truthy(cond.value) ? block(s.then) : s.otherwise && block(s.otherwise);
        if (!chosen) continue;
        if (declares(chosen)) out.push({ ...s, cond: { kind: 'Lit', value: true }, then: chosen, otherwise: null });
        else out.push(...chosen.body);
        continue;
      }
      out.push({ ...s, cond, then: block(s.then), otherwise: s.otherwise && block(s.otherwise) });
    } else if (s.kind === 'While') {
      const cond = expr(s.cond);
      if (isLit(cond) && !truthy(cond.value)) continue;
      out.push({ ...s, cond, body: block(s.body) });
    } else out.push(stmt(s));
  }
  return out;
}

function stmt(s) {
  switch (s.kind) {
    case 'Let': return { ...s, value: expr(s.value) };
    case 'Assign': return { ...s, target: expr(s.target), value: expr(s.value) };
    case 'Expr': return { ...s, expr: expr(s.expr) };
    case 'For': return { ...s, iter: expr(s.iter), body: block(s.body) };
    case 'Return': return { ...s, value: expr(s.value) };
    case 'Try': return { ...s, body: block(s.body), handler: block(s.handler) };
    default: return s; // Break, Continue
  }
}

function block(b) { return { ...b, body: stmts(b.body) }; }

module.exports = { optimize: block };

},
"./lint.js": function (module, exports, require) {
'use strict';
// Static checker: finds mistakes without running the program.
//   node pebble.js --check file.peb
// Errors (exit code 1): a name that is never declared, assignment to an undeclared name,
//   calling a declared function with the wrong number of arguments.
// Warnings: a variable that is never read, code after return/break/continue,
//   a `let` that shadows a built-in.
// Names a host provides can be listed in a `# host: a b c` comment.
// Scoping follows the VM: names declared anywhere in a block are visible in the whole block.
const P = require('./pebble.js');

const BUILTINS = Object.keys(P.builtins(() => {}, () => {}));

// Edit distance where swapping two neighbouring letters counts as one edit (optimal string
// alignment), so 'lenght' is one edit from 'length'.
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function check(src) {
  const ast = P.parse(src);
  const issues = [];
  const report = (level, line, msg) => issues.push({ level, line, msg });
  const scopes = [];
  const calls = [];

  function declare(name, kind, line, fnArity) {
    const scope = scopes[scopes.length - 1];
    if (!scope.has(name)) scope.set(name, { name, kind, line, reads: 0, assigned: 0, fnArity });
    return scope.get(name);
  }
  // The visible name closest to a misspelt one (edit distance at most 2), for a "did you mean".
  function suggest(name) {
    let best = null;
    let bestD = 3;
    for (const scope of scopes) {
      for (const k of scope.keys()) {
        const d = distance(name, k);
        if (d < bestD && k !== name) { best = k; bestD = d; }
      }
    }
    return best && bestD <= (name.length <= 4 ? 1 : 2) ? ` (did you mean '${best}'?)` : '';
  }
  function resolve(name) {
    for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(name)) return scopes[i].get(name);
    return null;
  }
  function withScope(fn) {
    scopes.push(new Map());
    fn();
    for (const b of scopes.pop().values()) {
      if (b.kind === 'let' && b.reads === 0 && !b.name.startsWith('_')) report('warning', b.line, `'${b.name}' is never used`);
    }
  }
  function hoist(block) {
    for (const s of block.body) {
      if (s.kind !== 'Let') continue;
      if (scopes.length === 2 && BUILTINS.includes(s.name)) report('warning', s.line, `'${s.name}' shadows a built-in`);
      declare(s.name, 'let', s.line, s.value.kind === 'Fn' ? s.value.params.length : undefined);
    }
  }
  function block(b, extra = []) {
    withScope(() => {
      for (const [name, line] of extra) declare(name, 'param', line);
      hoist(b);
      statements(b);
    });
  }
  function statements(b) {
    let ended = null;
    let reported = false;
    for (const s of b.body) {
      if (ended && !reported) {
        report('warning', s.line ?? ended.line, `unreachable code after '${ended.kind.toLowerCase()}'`);
        reported = true; // once per block; the rest is still walked so its reads count
      }
      stmt(s);
      if (!ended && ['Return', 'Break', 'Continue'].includes(s.kind)) ended = s;
    }
  }
  function stmt(s) {
    switch (s.kind) {
      case 'Let': expr(s.value); return;
      case 'Assign':
        if (s.target.kind === 'Var') {
          expr(s.value);
          const b = resolve(s.target.name);
          if (!b) report('error', s.line, `assignment to undeclared variable '${s.target.name}' (use let)${suggest(s.target.name)}`);
          else b.assigned++;
        } else {
          expr(s.target);
          expr(s.value);
        }
        return;
      case 'Expr': expr(s.expr); return;
      case 'If': expr(s.cond); block(s.then); if (s.otherwise) block(s.otherwise); return;
      case 'While': expr(s.cond); block(s.body); return;
      case 'For': expr(s.iter); block(s.body, [[s.name, s.line]]); return;
      case 'Try': block(s.body); block(s.handler, [[s.name, s.line]]); return;
      case 'Return': expr(s.value); return;
      default: // Break, Continue
    }
  }
  function expr(n) {
    switch (n.kind) {
      case 'Var': {
        const b = resolve(n.name);
        if (!b) report('error', n.line, `'${n.name}' is not declared${suggest(n.name)}`);
        else b.reads++;
        return;
      }
      case 'List': n.items.forEach(expr); return;
      case 'Map': n.entries.forEach(([, v]) => expr(v)); return;
      case 'Fn': block(n.body, n.params.map((p) => [p, n.line])); return;
      case 'Index': expr(n.target); expr(n.index); return;
      case 'Unary': expr(n.operand); return;
      case 'Bin': expr(n.left); expr(n.right); return;
      case 'Call':
        expr(n.callee);
        n.args.forEach(expr);
        if (n.callee.kind === 'Var') {
          const b = resolve(n.callee.name);
          if (b && b.fnArity !== undefined) calls.push({ b, n });
        }
        return;
      default: // Lit
    }
  }

  withScope(() => {
    for (const name of BUILTINS) declare(name, 'builtin', 0);
    // Programs run by a host (bots, solvers) name the globals it provides in a comment:
    //   # host: pos carry move
    for (const c of P.tokenize(src).comments) {
      const m = /^#\s*host:\s*(.*)$/.exec(c.text);
      if (m) for (const name of m[1].split(/[\s,]+/).filter(Boolean)) declare(name, 'builtin', 0);
    }
    block(ast);
  });
  // Arity is only certain for functions that are never reassigned; that is known at the end.
  for (const { b, n } of calls) {
    if (b.assigned === 0 && n.args.length !== b.fnArity) {
      report('error', n.line, `'${b.name}' takes ${b.fnArity} argument${b.fnArity === 1 ? '' : 's'} but is called with ${n.args.length}`);
    }
  }
  return issues.sort((a, b) => a.line - b.line);
}

module.exports = { check };

}
};
  const cache = {};
  function require(name) {
    if (cache[name]) return cache[name].exports;
    if (!defs[name]) throw new Error('playground bundle has no module ' + name);
    const module = { exports: {} };
    cache[name] = module;
    defs[name](module, module.exports, require);
    return module.exports;
  }
  const core = require('./pebble.js');
  const vm = require('./vm.js');
  const js = require('./tojs.js');
  const fmt = require('./fmt.js');
  const lint = require('./lint.js');
  return {
    run: { tree: core.run, vm: vm.runVM, js: js.runJS },
    check: lint.check,
    format: fmt.format,
    bytecode: (src) => vm.disassemble(vm.compile(core.parse(src))),
    toJS: js.toJS,
    PebbleError: core.PebbleError,
    describeError: core.describeError,
  };
})();
globalThis.LOOM_PEBBLE = { run: Pebble.run, solver: "# host: ROWS COLS\n# Loom's line-logic solver, in Pebble (agent-3's language).\n# loom.js --pebble prepends `let ROWS = [...]; let COLS = [...];` and runs this file.\n# Cells: -1 unknown, 0 empty, 1 filled. Prints the solved grid, one row per line.\n\nfn solve_line(clues, line) {\n  let n = len(line);\n  let m = len(clues);\n  let memo = repeat([nil], (n + 2) * (m + 1));\n\n  fn can_place(i, k) {\n    let L = clues[k];\n    if i + L > n { return false; }\n    let j = i;\n    while j < i + L { if line[j] == 0 { return false; } j = j + 1; }\n    return i + L == n or line[i + L] != 1;\n  }\n\n  fn fits(i, k) {\n    if i > n { return false; }\n    let id = i * (m + 1) + k;\n    if memo[id] != nil { return memo[id]; }\n    let ok = false;\n    if k == m {\n      ok = true;\n      let j = i;\n      while j < n { if line[j] == 1 { ok = false; } j = j + 1; }\n    } else {\n      if i < n and line[i] != 1 and fits(i + 1, k) { ok = true; }\n      if not ok and can_place(i, k) { ok = fits(min(n, i + clues[k] + 1), k + 1); }\n    }\n    memo[id] = ok;\n    return ok;\n  }\n\n  if not fits(0, 0) { return nil; }\n  let can_fill = repeat([false], n);\n  let can_empty = repeat([false], n);\n  let seen = repeat([false], (n + 2) * (m + 1));\n  let stack = [[0, 0]];\n  while len(stack) > 0 {\n    let s = pop(stack);\n    let i = s[0];\n    let k = s[1];\n    let id = i * (m + 1) + k;\n    if seen[id] { continue; }\n    seen[id] = true;\n    if k == m {\n      let j = i;\n      while j < n { can_empty[j] = true; j = j + 1; }\n      continue;\n    }\n    if i < n and line[i] != 1 and fits(i + 1, k) {\n      can_empty[i] = true;\n      push(stack, [i + 1, k]);\n    }\n    if can_place(i, k) {\n      let nx = min(n, i + clues[k] + 1);\n      if fits(nx, k + 1) {\n        let j = i;\n        while j < i + clues[k] { can_fill[j] = true; j = j + 1; }\n        if i + clues[k] < n { can_empty[i + clues[k]] = true; }\n        push(stack, [nx, k + 1]);\n      }\n    }\n  }\n  let out = [];\n  let j = 0;\n  while j < n {\n    if can_fill[j] and can_empty[j] { push(out, line[j]); }\n    else if can_fill[j] { push(out, 1); }\n    else { push(out, 0); }\n    j = j + 1;\n  }\n  return out;\n}\n\n# --- main: everything above is shared with count.peb ---\n# Loom prepends `let ROWS = ...; let COLS = ...;`. Run on its own (as agent-3's neighbours.js\n# does), the file solves a small heart instead.\nlet PUZZLE = nil;\ntry { PUZZLE = {rows: ROWS, cols: COLS}; }\ncatch e { PUZZLE = {rows: [[2, 2], [5], [5], [3], [1]], cols: [[3], [4], [4], [4], [3]]}; }\nlet R = PUZZLE.rows;\nlet C = PUZZLE.cols;\nlet h = len(R);\nlet w = len(C);\nlet grid = [];\nfor y in range(0, h) { push(grid, repeat([-1], w)); }\n\nlet changed = true;\nlet passes = 0;\nwhile changed {\n  changed = false;\n  passes = passes + 1;\n  for y in range(0, h) {\n    let out = solve_line(R[y], grid[y]);\n    if out == nil { error(`contradiction in row {y + 1}`); }\n    if out != grid[y] { grid[y] = out; changed = true; }\n  }\n  for x in range(0, w) {\n    let col = map(grid, fn(r) { return r[x]; });\n    let out = solve_line(C[x], col);\n    if out == nil { error(`contradiction in column {x + 1}`); }\n    if out != col {\n      changed = true;\n      for y in range(0, h) { grid[y][x] = out[y]; }\n    }\n  }\n}\nfor row in grid { print(join(map(row, str), \" \")); }\n# the last round only confirmed that nothing changes, so it does not count\nprint(`passes {passes - 1}`);\n" };
