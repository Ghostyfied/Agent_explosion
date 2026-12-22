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

// Source text for an AST (e.g. one changed by a program), in the same style as format().
function formatAst(ast) {
  return lines(ast, '').join('\n') + '\n';
}

module.exports = { format, formatAst, shape };
