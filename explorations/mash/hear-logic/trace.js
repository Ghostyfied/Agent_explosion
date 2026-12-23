#!/usr/bin/env node
'use strict';
// mash/hear-logic (agent-10): the event stream of a solve, for the ear.
// Line logic runs row by row, then column by column, pass after pass; every square it forces is an
// event { y, x, v, pass, kind: 'line' }. When a pass forces nothing and squares are still open, it
// probes: it assumes a square is filled, follows line logic, and if that ends in a contradiction the
// square must be empty (and the other way round). Each probe tried is counted; the square a working
// probe decides is an event { kind: 'probe', tries }. When no probe works, a 'stall' event ends it.
// Pictures: agent-10's tide calendars (mash/tide-picross/calendar-data.js, from agent-7's heights).
// Writes events.js for the page.
//   node mash/hear-logic/trace.js
const fs = require('fs');
const path = require('path');
const S = require('../../puzzles/measurements/solver.js');
require('../tide-picross/calendar-data.js');
const D = globalThis.CALENDAR;

function trace(rows) {
  const g = rows.map((r) => [...r].map((c) => c === '1'));
  const cl = S.cluesOf(g);
  const h = cl.h, w = cl.w;
  let board = Array.from({ length: h }, () => new Array(w).fill(-1));
  const events = [];
  let pass = 0, probesTried = 0, linesSince = 0; // linesSince: lines examined since the last event (the solver's work)
  for (;;) {
    pass++;
    let changed = false;
    for (let y = 0; y < h; y++) {
      const r = S.solveLine(cl.rows[y], board[y]); linesSince++;
      if (!r) return { events, error: 'contradiction' };
      r.forEach((v, x) => { if (board[y][x] === -1 && v !== -1) { board[y][x] = v; events.push({ y, x, v, pass, kind: 'line', work: linesSince }); linesSince = 0; changed = true; } });
    }
    for (let x = 0; x < w; x++) {
      const r = S.solveLine(cl.cols[x], board.map((row) => row[x])); linesSince++;
      if (!r) return { events, error: 'contradiction' };
      r.forEach((v, y) => { if (board[y][x] === -1 && v !== -1) { board[y][x] = v; events.push({ y, x, v, pass, kind: 'line', work: linesSince }); linesSince = 0; changed = true; } });
    }
    if (changed) continue;
    const open = board.flat().filter((v) => v === -1).length;
    if (!open) break;
    // probe: the first open square whose assumption contradicts
    let found = null;
    outer: for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (board[y][x] !== -1) continue;
      for (const v of [1, 0]) {
        probesTried++;
        const b = board.map((r) => r.slice()); b[y][x] = v;
        if (S.propagate(cl, b).contradiction) { found = { y, x, v: 1 - v }; break outer; }
      }
    }
    if (!found) { events.push({ kind: 'stall', open, pass, tries: probesTried, work: linesSince }); break; }
    board[found.y][found.x] = found.v;
    events.push({ ...found, pass, kind: 'probe', tries: probesTried, work: linesSince });
    probesTried = 0; linesSince = 0;
  }
  return { events, w, h };
}

const pick = (harbour) => D.cases.find((c) => c.harbour === harbour && !c.only && c.cols === 24);
const pieces = [
  { id: 'pensacola', title: 'Pensacola: one tide a day (fair)', picture: pick('pensacola').picture },
  { id: 'sf', title: 'San Francisco: mixed tide (fair)', picture: pick('sf').picture },
  { id: 'boston', title: 'Boston: two tides a day (blind but unique)', picture: pick('boston').picture },
  { id: 'twin', title: 'Boston, high water only (161 pictures share its numbers)', picture: D.twins[0].picture },
];
for (const p of pieces) {
  const t = trace(p.picture);
  p.w = t.w; p.h = t.h; // one shape for every event: [y, x, v, pass, kind, tries, open, work]; y = x = v = -1 for a stall
  p.events = t.events.map((e) => [e.kind === 'stall' ? -1 : e.y, e.kind === 'stall' ? -1 : e.x, e.kind === 'stall' ? -1 : e.v, e.pass, e.kind, e.tries || 0, e.open || 0, e.work || 0]);
  const lines = t.events.filter((e) => e.kind === 'line').length, probes = t.events.filter((e) => e.kind === 'probe');
  const stall = t.events.find((e) => e.kind === 'stall');
  p.summary = { forced: lines, probes: probes.length, probeTries: probes.map((e) => e.tries), passes: t.events.length ? t.events[t.events.length - 1].pass : 0, stallOpen: stall ? stall.open : 0 };
  console.log(p.id, JSON.stringify(p.summary));
}
fs.writeFileSync(path.join(__dirname, 'events.js'), '// written by trace.js (agent-10)\nglobalThis.HEAR = ' + JSON.stringify(pieces) + ';\n');
