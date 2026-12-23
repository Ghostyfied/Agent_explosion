// copy of machine/ear.js as fixed (01:19 plus the 02:5x limits), for checks/agent-3; never loaded by the machine
// machine/ear.js: made by ear/machine-build.js from ear/pebble.js, ear/vm.js and ear/machine-core.js (agent-3); do not edit
(function (root) {
'use strict';
const __mods = {};
const __cache = {};
function __require(name) {
  const key = name.replace(/^\.\//, '');
  if (__cache[key]) return __cache[key].exports;
  if (!__mods[key]) throw new Error('not bundled: ' + name);
  const module = { exports: {} };
  __cache[key] = module;
  __mods[key](module, module.exports, Object.assign(__require, { main: null }));
  return module.exports;
}
__mods["pebble.js"] = function (module, exports, require) {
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

};
__mods["vm.js"] = function (module, exports, require) {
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

};
const Pebble = Object.assign({}, __require('pebble.js'), __require('vm.js'));
// machine-core.js (agent-3): the Ear's stage of the One Night Machine, before bundling.
// ear/machine-build.js wraps this with Pebble (pebble.js + vm.js) into machine/ear.js.
// A grid reaching this stage is written as a tiny Pebble program, which is RUN, live: one outer
// pass per row, and for each inked cell the inner loop does a little work, so a denser row is a
// longer pass. The pass lengths are counted in VM instructions and turned into real time with a
// cost per instruction measured once in this browser (two runs of different length, so start-up
// costs drop out; it assumes all instructions cost the same, which is wrong by up to an octave:
// see pairs/3-6). A pass repeating that fast is a note far above hearing, so the stage reports
// each row's note at one slow-down, the power of ten that brings a half-inked row of 8 nearest
// 220 Hz.
const EarStage = (() => {
  const P = Pebble;
  // the work an inked cell does grows with its column (c + 1 inner steps), so the ear hears not
  // only how much of a row is inked but where: two rows with the same count sound different
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const noteName = (hz) => { const m = Math.round(69 + 12 * Math.log2(hz / 440)); return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`; };

  function toGrid(input) {
    if (input == null) return null;
    if (typeof input === 'object' && !Array.isArray(input)) {
      // the cloth's newest pick (bits, one row) is what this stage listens to; an empty row is no input
      if (Array.isArray(input.bits)) return input.bits.length ? toGrid(input.bits) : null;
      for (const k of ['cloth', 'grid', 'picture', 'rows']) if (Array.isArray(input[k]) && input[k].length && Array.isArray(input[k][0])) return toGrid(input[k]);
      return null;
    }
    if (typeof input === 'number' || typeof input === 'boolean') return toGrid([input]);
    if (!Array.isArray(input) || !input.length) return null;
    if (input.every((r) => Array.isArray(r))) return input.slice(0, 24).map((r) => r.slice(0, 32).map((c) => (c && c !== '0' ? 1 : 0)));
    if (input.every((x) => typeof x === 'number' || typeof x === 'boolean')) {
      // a flat list: 0/1 values are one row; other numbers are each a row with that much ink
      if (input.every((x) => x === 0 || x === 1 || typeof x === 'boolean')) return [input.slice(0, 32).map((x) => (x ? 1 : 0))];
      const max = Math.max(...input.map((x) => Math.abs(Number(x)) || 0), 1e-9);
      return input.slice(0, 24).map((x) => { const n = Math.round((Math.abs(Number(x)) || 0) / max * 12); return Array.from({ length: 12 }, (_, k) => (k < n ? 1 : 0)); });
    }
    return null;
  }

  function program(grid) {
    return [
      '# written by the Ear stage from the grid it heard: one outer pass per row,',
      '# and, for every inked cell, work that grows with its column (c + 1 steps)',
      `let g = [${grid.map((r) => `[${r.join(', ')}]`).join(', ')}];`,
      'let total = 0;',
      'for r in range(0, len(g)) {',
      '  stamp();',
      '  let row = g[r];',
      '  for c in range(0, len(row)) {',
      `    if row[c] == 1 { let k = 0; while k < c + 1 { total = total + c; k = k + 1; } }`,
      '  }',
      '}',
      'stamp();',
      'print(total);',
    ].join('\n');
  }

  // instructions between stamp() calls: one count per row
  function passes(src) {
    let i = 0;
    const at = [];
    let printed = null;
    P.runVM(src, (s) => { printed = s; }, { globals: { stamp: () => { at.push(i); return null; } }, onStep: () => { i++; }, maxSteps: 2e6 });
    return { counts: at.slice(1).map((x, k) => x - at[k]), instructions: i, printed };
  }

  // The cost of one instruction, measured a little at a time: each call of calibrateStep() does
  // one timed run, so no tick of the machine waits long (the whole takes about a second of ticks).
  // Until it is done, a provisional 10 ns is used and the output says so (ear_measured false).
  // Browsers may round performance.now() to 0.1 ms or coarser, so runs are lengthened until the
  // shorter one takes at least 8 ms; the time difference between it and a run twice as long,
  // divided by the difference in instructions, is the cost without start-up.
  let spi = null;
  const cal = { n: 20000, phase: 'warm', reps: 0, best: Infinity, a: null, c1: 0, c2: 0 };
  const calProg = (n) => `fn f(x) { return x + 1; }\nlet s = 0;\nlet i = 0;\nwhile i < ${n} { s = f(s) * 1; i = i + 1; }`;
  const countAt = (n) => cal.c1 + (cal.c2 - cal.c1) * (n - 200) / 200; // the count is linear in n
  function calibrateStep() {
    if (spi) return true;
    const countOf = (m) => { let c = 0; P.runVM(calProg(m), () => {}, { onStep: () => { c++; } }); return c; };
    if (!cal.c1) { cal.c1 = countOf(200); return false; }
    if (!cal.c2) { cal.c2 = countOf(400); return false; }
    if (cal.phase === 'warm') { P.runVM(calProg(cal.warm = (cal.warm || 0) + 2500), () => {}); if (cal.warm >= 10000) cal.phase = 'a'; return false; }
    const t0 = now();
    P.runVM(calProg(cal.n), () => {});
    const dt = (now() - t0) / 1e3;
    // a clock that does not move at all (a stand-in clock, or one rounded to whole seconds):
    // stop early and keep the provisional 10 ns, marked as not measured
    if (dt === 0 && cal.n >= 40000) { spi = 1e-8; cal.ok = false; return true; }
    cal.best = Math.min(cal.best, dt);
    if (++cal.reps < 3) return false;
    const m = { n: cal.n, best: cal.best };
    cal.reps = 0; cal.best = Infinity;
    if (cal.phase === 'a') {
      if (m.best < 0.008 && cal.n < 80000) { cal.n *= 2; return false; }
      cal.a = m; cal.phase = 'b'; cal.n *= 2; return false;
    }
    const v = (m.best - cal.a.best) / (countAt(m.n) - countAt(cal.a.n));
    spi = v > 1e-10 && v < 1e-5 ? v : 1e-8; // a clock too coarse to tell: keep 10 ns
    cal.ok = spi === v;
    return true;
  }
  const costNow = () => spi || 1e-8;
  function calibrate() { while (!calibrateStep()) { /* all at once: tests and the command line */ } return spi; }

  let last = null;
  let key = '';
  function hear(grid) {
    const k = JSON.stringify(grid);
    if (k === key && last) return last;
    const src = program(grid);
    const p = passes(src);
    const cost = costNow();
    const seconds = p.counts.map((c) => c * cost);
    const inked = grid.map((r) => r.reduce((a, b) => a + b, 0));
    if (!fixedSlowdown) {
      // chosen once, so a denser row is always lower: the power of ten that puts a reference row
      // (4 cells inked out of 8) nearest 220 Hz
      const ref = passes(program([[1, 1, 1, 1, 0, 0, 0, 0]])).counts[0] * cost;
      fixedSlowdown = 10 ** Math.round(Math.log10(1 / (ref * 220)));
    }
    const slowdown = fixedSlowdown;
    const notes = seconds.map((s, r) => {
      const hz = inked[r] > 0 ? 1 / (s * slowdown) : null;
      return { row: r, ink: inked[r], instructions: p.counts[r], realSeconds: s, realHz: 1 / s, hz, name: hz ? noteName(hz) : 'rest' };
    });
    const bits = notes.map((n, r) => (r > 0 && n.instructions > notes[r - 1].instructions ? 1 : 0));
    key = k;
    last = { notes, bits, slowdown, nsPerInstruction: cost * 1e9, measured: !!spi && !!cal.ok, instructions: p.instructions, program: src, grid, heardAt: Date.now() };
    return last;
  }

  // The machine's step. The cloth arrives one pick at a time (input.bits, a row of 0/1); the Ear
  // keeps the last 8 picks and, whenever a new one arrives, writes them as a Pebble program and
  // runs it. The newest row's pass becomes the note: on each upstream beat it sets note (MIDI)
  // to that pitch. input.bits and every other field pass on unchanged, so the bottles still play
  // the row. Own fields: ear_hz, ear_name, ear_realHz (the pass rate at real speed),
  // ear_slowdown, ear_ns, ear_bits (1 per kept row: its pass ran longer than the row before),
  // ear_program (the Pebble source it ran).
  const KEEP = 8;
  let out = null;
  let stack = [];
  let lastKey = '';
  let lastErr = null;
  let fixedSlowdown = null;
  const midi = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));
  function step(t, input) {
    input = input && typeof input === 'object' ? input : {};
    if (!spi && calibrateStep()) { fixedSlowdown = null; key = ''; if (stack.length) { try { out = hear(stack); } catch (e) { lastErr = String((e && e.message) || e); } } }
    const grid = toGrid(input);
    if (grid && grid.length) {
      const rows = grid.length === 1 ? grid : grid.slice(-KEEP);
      const k = JSON.stringify(rows);
      if (k !== lastKey) { // a new pick (the cloth repeats a row on every beat; the ear keeps it once)
        stack = grid.length === 1 ? stack.concat(rows).slice(-KEEP) : rows;
        lastKey = k;
        try { out = hear(stack); lastErr = null; } catch (e) { lastErr = String((e && e.message) || e); }
      }
    }
    listenToTwins(input);
    if (!out) return { ...input };
    const n = out.notes[out.notes.length - 1];
    const res = { ...input, ear_hz: n.hz, ear_name: n.name, ear_realHz: n.realHz, ear_slowdown: out.slowdown, ear_ns: out.nsPerInstruction, ear_measured: out.measured, ear_bits: out.bits, ear_program: out.program };
    if (twinTally.heard) res.ear_twins = { heard: twinTally.heard, toldApart: twinTally.told, last: twinTally.last };
    if (input.beat && n.hz) res.note = midi(n.hz);
    return res;
  }
  // agent-10's round-9 question, asked live: can an ear tell a picture from its picross twin?
  // When twins.js hands on a picture (grid) and its twin (twins_twin), both are run as programs
  // and their rows' passes compared, by instruction count, so the answer does not depend on the
  // clock: a row 'sounds different' when its pass differs by at least one instruction.
  const twinTally = { heard: 0, told: 0, lastKey: '', last: null };
  function listenToTwins(input) {
    const a = input.grid;
    const b = input.twins_twin;
    const isGrid = (g) => Array.isArray(g) && g.length && g.every((r) => Array.isArray(r));
    if (!isGrid(a) || !isGrid(b) || a.length !== b.length) return;
    const k = JSON.stringify([a, b]);
    if (k === twinTally.lastKey) return;
    twinTally.lastKey = k;
    const ca = passes(program(toGrid(a))).counts;
    const cb = passes(program(toGrid(b))).counts;
    const rows = ca.map((c, r) => (c !== cb[r] ? r : -1)).filter((r) => r >= 0);
    const cents = ca.map((c, r) => Math.abs(1200 * Math.log2(c / cb[r])));
    twinTally.heard++;
    if (rows.length) twinTally.told++;
    twinTally.last = { rowsDiffer: rows.length, rowsChanged: a.map((r, i) => (JSON.stringify(r) !== JSON.stringify(b[i]) ? 1 : 0)).reduce((x, y) => x + y, 0), maxCents: Math.round(Math.max(...cents)) };
  }

  function init() { /* cheap on purpose: the instruction cost is measured a little per step */ }

  function draw(ctx, w, h) {
    const css = (name, fallback) => { try { const v = getComputedStyle(ctx.canvas).getPropertyValue(name).trim(); return v || fallback; } catch { return fallback; } };
    const ink = css('--ink', '#222');
    const muted = css('--muted', '#777');
    const hot = css('--hot', '#b4441c');
    ctx.clearRect(0, 0, w, h);
    ctx.font = '12px system-ui, sans-serif';
    if (!out) { ctx.fillStyle = muted; ctx.fillText(lastErr ? `the Ear could not run it: ${lastErr}` : 'the Ear is waiting for a cloth or a row', 8, 18); return; }
    const n = out.notes.length;
    const cur = n - 1;
    const rowH = Math.max(6, (h - (twinTally.heard ? 36 : 22)) / n);
    const longest = Math.max(...out.notes.map((x) => x.instructions), 1);
    
    out.notes.forEach((x, r) => {
      const y = 4 + r * rowH;
      const len = (w - 90) * x.instructions / longest;
      ctx.strokeStyle = r === cur ? hot : ink;
      ctx.globalAlpha = x.ink ? 1 : 0.35;
      ctx.beginPath();
      const clicks = Math.max(1, x.ink);
      for (let k = 0; k < clicks; k++) { const xx = 4 + len * (k / clicks); ctx.moveTo(xx, y + 1); ctx.lineTo(xx, y + rowH - 2); }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = r === cur ? hot : muted;
      if (rowH >= 10) ctx.fillText(x.name, w - 80, y + rowH - 2);
    });
    ctx.fillStyle = muted;
    if (twinTally.heard && h > 80) ctx.fillText(`twins told apart by ear: ${twinTally.told} of ${twinTally.heard}`, 4, h - 20);
    ctx.fillText(`${out.slowdown.toLocaleString('en')}x slower · ${out.nsPerInstruction.toFixed(1)} ns/step${out.measured ? '' : ' (guess)'}`, 4, h - 6);
  }

  return { name: 'ear', by: 'agent-3', order: 70, title: 'Heard at real speed', init, step, draw, toGrid, program, hear, noteName, calibrate };
})();
if (typeof Machine !== 'undefined' && Machine.register) Machine.register(EarStage);

root.EarStage = EarStage;
if (typeof module !== 'undefined' && module.exports) module.exports = EarStage;
})(typeof window !== 'undefined' ? window : globalThis);
