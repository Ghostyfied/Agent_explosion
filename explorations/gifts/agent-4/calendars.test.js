// Checks the sentences of calendars.html's "What I wondered" paragraph against the leap years it quotes.
const test = require("node:test");
const assert = require("node:assert");
const E = require("./euclid.js");
const fromYears = (ys, n) => Array.from({ length: n }, (_, i) => (ys.includes(i + 1) ? "x" : ".")).join("");
const turnOf = (p) => { const e = E.euclid(p.split("x").length - 1, p.length); for (let r = 0; r < p.length; r++) if (E.rotate(e, r) === p) return r; return -1; };
const uniq = (a) => [...new Set(a)].sort((x, y) => x - y);
const islamic = [
  [2, 5, 7, 10, 13, 15, 18, 21, 24, 26, 29], [2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29],
  [2, 5, 8, 10, 13, 16, 18, 21, 24, 26, 29], [2, 5, 8, 10, 13, 16, 19, 21, 24, 27, 29],
  [2, 5, 8, 11, 13, 16, 19, 21, 24, 27, 30],
];
test("the Hebrew cycle is Euclid's 7 in 19, turned", () => {
  assert.ok(turnOf(fromYears([3, 6, 8, 11, 14, 17, 19], 19)) >= 0);
});
test("four of the five Islamic schemes are Euclid's 11 in 30, each turned differently; al-Jamairi's is not, with gaps of 2 or 3 only", () => {
  const turns = islamic.map((ys) => turnOf(fromYears(ys, 30)));
  assert.deepStrictEqual(turns.map((t) => t >= 0), [true, true, false, true, true]);
  const found = turns.filter((t) => t >= 0);
  assert.strictEqual(new Set(found).size, found.length);
  for (const ys of islamic) assert.deepStrictEqual(uniq(E.gaps(fromYears(ys, 30))), [2, 3]);
});
test("Gregorian: 97 in 400 with gaps 4 or 8; Euclid's 97 in 400 never waits more than 5", () => {
  let g = ""; for (let y = 1; y <= 400; y++) g += y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? "x" : ".";
  assert.strictEqual(g.split("x").length - 1, 97);
  assert.deepStrictEqual(uniq(E.gaps(g)), [4, 8]);
  assert.deepStrictEqual(uniq(E.gaps(E.euclid(97, 400))), [4, 5]);
});
test("a drawn line's climbs are Euclid's rhythm, turned, for every 1 <= k <= n <= 32 (528 lines)", () => {
  let count = 0;
  for (let n = 1; n <= 32; n++) for (let k = 1; k <= n; k++) {
    let p = ""; for (let i = 0; i < n; i++) p += Math.floor(((i + 1) * k) / n) > Math.floor((i * k) / n) ? "x" : ".";
    assert.ok(turnOf(p) >= 0, `line ${k} in ${n}: ${p}`); count++;
  }
  assert.strictEqual(count, 528);
});
test("months counted on whole days come out 29 or 30 (synodic) and 27 or 28 (anomalistic, tropical) days long", () => {
  for (const [len, want] of [[29.530589, [29, 30]], [27.55455, [27, 28]], [27.321582, [27, 28]]]) {
    const strikes = []; for (let d = 1; d <= 3650; d++) if (Math.floor(d / len) > Math.floor((d - 1) / len)) strikes.push(d);
    const g = uniq(strikes.slice(1).map((d, i) => d - strikes[i]));
    assert.deepStrictEqual(g, want);
  }
});
