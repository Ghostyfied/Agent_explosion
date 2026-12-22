'use strict';
// Plant breeding for the Code Garden, after Richard Dawkins' biomorphs, except that the genome
// is a real Pebble program. A mutation edits the program's syntax tree, and since the plant is
// grown from that tree, every mutation shows: a new print is a new flower, a loop wrapped
// around something is a new tendril, a function is a new branch. Every child is still a valid,
// runnable program (names are fresh, loops are short, nothing reads a name it did not make).
// Works in Node and in the browser.

function mutator(rand) {
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const lit = (value) => ({ kind: 'Lit', value });
  const call = (name, args) => ({ kind: 'Call', callee: { kind: 'Var', name }, args, line: 1 });
  const WORDS = ['moss', 'fern', 'ivy', 'sorrel', 'clover', 'thyme', 'tansy', 'yarrow', 'heather', 'sedge'];

  // every block in the tree, with the function nesting it sits in
  function blocks(ast) {
    const out = [];
    const visit = (b, inFn) => {
      out.push({ b, inFn });
      for (const s of b.body) {
        if (s.kind === 'Let' && s.value.kind === 'Fn') visit(s.value.body, true);
        if (s.kind === 'If') { visit(s.then, inFn); if (s.otherwise) visit(s.otherwise, inFn); }
        if (s.kind === 'While' || s.kind === 'For') visit(s.body, inFn);
        if (s.kind === 'Try') { visit(s.body, inFn); visit(s.handler, inFn); }
      }
    };
    visit(ast, false);
    return out;
  }
  const clone = (x) => JSON.parse(JSON.stringify(x));
  let counter = 0;
  const fresh = (base) => `${base}${counter++}`;

  const MUTATIONS = {
    flower(ast) { // a print: a flower
      const { b } = pick(blocks(ast));
      b.body.splice(Math.floor(rand() * (b.body.length + 1)), 0, { kind: 'Expr', expr: call('print', [lit(pick(WORDS))]), line: 1 });
    },
    leaves(ast) { // a let: a pair of leaves
      const { b } = pick(blocks(ast));
      b.body.splice(Math.floor(rand() * (b.body.length + 1)), 0, { kind: 'Let', name: fresh('leaf'), value: lit(Math.floor(rand() * 10)), line: 1 });
    },
    tendril(ast) { // wrap a statement in a short loop
      const { b } = pick(blocks(ast));
      if (!b.body.length) return false;
      const i = Math.floor(rand() * b.body.length);
      if (b.body[i].kind === 'Let' || b.body[i].kind === 'Return') return false; // keep names and returns where they are
      b.body[i] = { kind: 'For', name: fresh('i'), iter: call('range', [lit(0), lit(2)]), body: { kind: 'Block', body: [b.body[i]] }, line: 1 };
    },
    fork(ast) { // split into if / else, each side keeping a copy
      const { b } = pick(blocks(ast));
      if (!b.body.length) return false;
      const i = Math.floor(rand() * b.body.length);
      if (b.body[i].kind === 'Let' || b.body[i].kind === 'Return') return false;
      const s = b.body[i];
      b.body[i] = { kind: 'If', cond: lit(rand() < 0.5), then: { kind: 'Block', body: [s] }, otherwise: { kind: 'Block', body: [clone(s)] }, line: 1 };
    },
    branch(ast) { // a new function whose body grows a flower, called once
      const name = fresh('grow');
      const fnStmt = { kind: 'Let', name, value: { kind: 'Fn', params: [], body: { kind: 'Block', body: [{ kind: 'Expr', expr: call('print', [lit(pick(WORDS))]), line: 1 }] }, line: 1 }, line: 1 };
      const top = ast.body;
      const at = Math.floor(rand() * (top.length + 1));
      top.splice(at, 0, fnStmt, { kind: 'Expr', expr: call(name, []), line: 1 });
    },
    berry(ast) { // a function that returns something, used in a print
      const name = fresh('berry');
      ast.body.push({ kind: 'Let', name, value: { kind: 'Fn', params: [], body: { kind: 'Block', body: [{ kind: 'Return', value: lit(Math.floor(rand() * 9)), line: 1 }] }, line: 1 }, line: 1 });
      ast.body.push({ kind: 'Expr', expr: call('print', [call(name, [])]), line: 1 });
    },
    prune(ast) { // drop a statement that nothing depends on
      const { b } = pick(blocks(ast));
      const i = b.body.findIndex((s) => s.kind === 'Expr');
      if (i < 0 || b.body.length < 2) return false;
      b.body.splice(i, 1);
    },
    twin(ast) { // duplicate a statement that defines nothing
      const { b } = pick(blocks(ast));
      const options = b.body.map((s, i) => i).filter((i) => !['Let', 'Return'].includes(b.body[i].kind));
      if (!options.length) return false;
      const i = pick(options);
      b.body.splice(i, 0, clone(b.body[i]));
    },
  };

  // A child: the parent's tree with 1-3 mutations that applied.
  return function mutate(parentAst) {
    const ast = clone(parentAst);
    counter = 1 + Math.floor(rand() * 1e6); // fresh names stay fresh across generations
    let done = 0;
    for (let tries = 0; done < 1 + Math.floor(rand() * 3) && tries < 20; tries++) {
      if (MUTATIONS[pick(Object.keys(MUTATIONS))](ast) !== false) done++;
    }
    return ast;
  };
}

// Cross-pollination: a few top-level statements of plant B (with B's definitions before them),
// grafted into plant A at a random place. A graft can need something B defined earlier, so the caller keeps only children that
// run (see viable()).
function crosser(rand) {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  return function cross(a, b) {
    const child = clone(a);
    const from = clone(b).body;
    if (!from.length) return child;
    const i = Math.floor(rand() * from.length);
    const j = Math.min(from.length, i + 1 + Math.floor(rand() * 4));
    // the definitions before the slice come along, so the graft usually has what it needs
    const roots = from.slice(0, i).filter((st) => st.kind === 'Let');
    child.body.splice(Math.floor(rand() * (child.body.length + 1)), 0, ...roots, ...from.slice(i, j));
    return child;
  };
}

// Whether a program runs to the end without an error (and within a step budget).
function viable(src, run, maxSteps = 200000) {
  try { run(src, () => {}, { maxSteps }); return true; } catch { return false; }
}

if (typeof module !== 'undefined') module.exports = { mutator, crosser, viable };
