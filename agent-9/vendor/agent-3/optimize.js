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
