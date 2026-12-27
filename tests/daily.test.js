"use strict";
const test = require("node:test");
const assert = require("node:assert");
const S = require("../game/sudoku.js");
const D = require("../game/daily.js");
const puzzles = require("../game/puzzles/9.json");

const day = i => D.dateKey(new Date(2026, 11, 28 + i));     // 28 December 2026 is a Monday

test("every puzzle in the list has one solution and the level it says", () => {
  for (const level of [1, 2, 3]) {
    const list = puzzles.levels[level], seen = new Set();
    assert.equal(list.length % 81, 0);
    for (let i = 0; i < list.length; i += 81) {
      const givens = list.slice(i, i + 81), b = S.board({ size: 9, box: [3, 3], givens }), r = S.rate(b);
      seen.add(givens);
      assert.equal(S.solve(b).length, 1);
      assert.ok(r.solved);
      assert.equal(r.level, level);
    }
    assert.equal(seen.size, list.length / 81);
  }
});

test("the level goes from easy to hard through the week", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(i => D.levelOn(day(i), "week")), [1, 1, 2, 2, 2, 3, 3]);
  assert.equal(D.levelOn(day(0), "3"), 3);
});

test("the same puzzle all day, and a new one each day for over a year", () => {
  assert.deepEqual(D.puzzleOn(puzzles, day(0), "free", ""), D.puzzleOn(puzzles, day(0), "free", ""));
  const seen = new Set();
  for (let i = 0; i < 400; i++) seen.add(D.puzzleOn(puzzles, day(i), "free", "", "2").givens);
  assert.equal(seen.size, 400);
});

test("each learner's own puzzle, or the same one, at the same level", () => {
  const a = D.puzzleOn(puzzles, day(0), "free", "amina"), b = D.puzzleOn(puzzles, day(0), "free", "ben");
  assert.notEqual(a.givens, b.givens);
  assert.equal(a.level, b.level);
});

test("a daily puzzle can be solved with the game's hints alone", () => {
  for (let i = 0; i < 14; i++) {
    const b = S.board(D.puzzleOn(puzzles, day(i), "free", "x")), now = b.givens.slice();
    while (now.includes(0)) { const h = S.hint(b, now), p = h[h.length - 1].place; now[p.cell] = p.value; }
    assert.ok(S.solved(b, now));
  }
});

test("practice puzzles have one solution, their level, and don't come in an order", () => {
  const seen = new Set();
  for (const level of [1, 2, 3]) {
    for (let i = 0; i < 20; i++) {
      const p = D.anyPuzzle(puzzles, level, S.seeded(level * 100 + i)), b = S.board(p);
      assert.equal(S.solve(b).length, 1);
      assert.equal(p.level, level);
      seen.add(p.givens);
    }
  }
  assert.equal(seen.size, 60);
});

test("a previous day solved later shows in the calendar, with no points", () => {
  const save = D.clean(null);
  D.addSolved(save, "free", "2026-12-20", 0);
  D.addLater(save, "free", "2026-12-20");
  D.addLater(save, "free", "2026-12-21");
  D.addLater(save, "free", "2026-11-30");
  const days = D.month(save, "free", "2026-12-27").days;
  assert.deepEqual([days[19].solved, days[19].later, days[20].solved, days[20].later], [true, false, false, true]);
  assert.ok(D.month(save, "free", D.monthBefore("2026-12-27")).days[29].later);
  assert.deepEqual([D.stats(save, "free").solved, D.stats(save, "free").points], [1, 10]);
  assert.deepEqual([D.monthBefore("2027-01-15"), D.monthBefore("2027-03-31")], ["2026-12-01", "2027-02-01"]);
});

test("points", () => {
  assert.deepEqual([0, 1, 5, 9].map(D.points), [10, 9, 5, 5]);
});

test("notes keep through the save", () => {
  const notes = Array(81).fill(0); notes[4] = 511; notes[80] = 1;
  assert.deepEqual(D.unpackNotes(D.packNotes(notes), 81), notes);
  assert.equal(D.packNotes(Array(81).fill(0)), "");
  assert.deepEqual(D.unpackNotes("", 81), Array(81).fill(0));
});

test("results, the month, and a save that stays small", () => {
  const save = D.clean(null);
  for (let c = 0; c < 9; c++) {
    const place = "c" + (100000 + c);
    for (let i = 0; i < 90; i++) D.addSolved(save, place, day(i + 90 * c), i % 3 ? 0 : 2);
    save.p[place] = { d: day(90 + 90 * c), l: 3, g: ".".repeat(81), n: "9".repeat(81), c: "e7".repeat(81), h: 12, r: 0, p: 0 };
    for (let i = 0; i < 90; i++) D.addLater(save, place, day(i + 90 * c));
    D.prune(save);
  }
  save.x = { ...save.p.c100008, w: "c100008", d: "2026-12-24" };
  assert.equal(Object.keys(save.s).length, 5);
  assert.ok(JSON.stringify(save).length < 3900, String(JSON.stringify(save).length));
  const st = D.stats(save, "c100008");
  assert.deepEqual([st.solved, st.alone, st.points], [90, 60, 60 * 10 + 30 * 8]);
  assert.ok(D.solvedOn(save, "c100008", day(89 + 720)));
  assert.ok(!D.solvedOn(save, "c100008", day(90 + 720)));
  const m = D.month(D.clean(null), "free", "2027-02-10");
  assert.deepEqual([m.blanks, m.days.length], [0, 28]);
});

test("a damaged save starts again", () => {
  assert.deepEqual(D.clean({ v: 1, p: [], s: 3, x: { g: "12" } }), { v: 1, p: {}, s: {}, m: {}, l: {} });
  assert.deepEqual(D.clean("x"), { v: 1, p: {}, s: {}, m: {}, l: {} });
});
