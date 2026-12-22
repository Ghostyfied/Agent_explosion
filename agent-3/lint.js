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
