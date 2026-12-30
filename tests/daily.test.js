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

test("the level: medium, one the coach chooses, or easy to hard through the week", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(i => D.levelOn(day(i), "week")), [1, 1, 2, 2, 2, 3, 3]);
  assert.equal(D.levelOn(day(0), "3"), 3);
  for (let i = 0; i < 7; i++) assert.equal(D.levelOn(day(i)), 2, "medium every day without a setting");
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

test("a previous day solved for nothing shows in the calendar, with no points", () => {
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
  const ago = (days, hints) => D.points(day(0), day(days), hints);
  assert.deepEqual([0, 1, 2, 3, 4, 11, 12, 40].map(d => ago(d, 0)), [10, 10, 10, 9, 8, 1, 0, 0]);
  assert.deepEqual([1, 9, 10, 15].map(h => ago(0, h)), [9, 1, 0, 0]);
  assert.deepEqual([ago(4, 3), ago(4, 8), ago(4, 9)], [5, 0, 0]);
});

test("each day gives points once, while it's recent", () => {
  const save = D.clean(null), today = "2026-12-27", counts = key => D.counts(save, "free", key, today);
  assert.deepEqual(["2026-12-28", "2026-12-27", "2026-12-25", "2026-12-16", "2026-12-15"].map(counts), [false, true, true, true, false]);
  assert.equal(D.addSolved(save, "free", "2026-12-25", 0, today), 10);
  assert.equal(D.addSolved(save, "free", "2026-12-20", 2, today), 3);
  assert.deepEqual(["2026-12-25", "2026-12-20"].map(counts), [false, false]);
  const st = D.stats(save, "free"), days = D.month(save, "free", today).days;
  assert.deepEqual([st.solved, st.points, st.alone], [2, 13, 1]);
  assert.deepEqual([days[24].solved, days[24].later, days[19].solved, days[19].later], [true, false, false, true]);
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

test("the save stays under SCORM's limit with both kinds of notes everywhere: the puzzle being played keeps its own", () => {
  const save = D.clean(null), full = D.packNotes(new Array(81).fill(511)), text = "123456789".repeat(9);
  for (let i = 0; i < 5; i++) {
    save.p["c10000" + i] = { d: "2026-12-2" + i, l: 2, g: text, n: text, c: full, k: full, h: 3, r: 0, p: 0 };
    D.addSolved(save, "c10000" + i, "2026-12-1" + i, 0, "2026-12-1" + i);
  }
  const playing = save.p.c100000;
  D.fit(save, playing);
  assert.ok(JSON.stringify(save).length <= 3500, String(JSON.stringify(save).length));
  assert.equal(playing.k, full);
  assert.equal(save.p.c100004.c.length + save.p.c100004.k.length > 0 || save.p.c100001.c === "", true);
});
