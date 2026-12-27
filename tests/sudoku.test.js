"use strict";
const test = require("node:test");
const assert = require("node:assert");
const S = require("../game/sudoku.js");
const { make, KINDS } = require("../tools/maker.js");
const plain = require("./plain.js");

const KNOWN = "53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79";
const ANSWER = "534678912672195348198342567859761423426853791713924856961537284287419635345286179";
const nine = givens => S.board({ size: 9, box: [3, 3], givens });

test("solves a well-known puzzle", () => {
  assert.equal(S.text(S.solution(nine(KNOWN))), ANSWER);
});

test("says when there's no solution, or more than one", () => {
  assert.equal(S.solution(nine("")), null);
  assert.equal(S.solve(nine("55" + ".".repeat(79))).length, 0);
  assert.equal(S.solve(nine(KNOWN.replace("53", "35"))).length, 0);
});

test("a board that doesn't add up is refused", () => {
  assert.throws(() => S.board({ size: 6, box: [3, 3] }));
  assert.throws(() => S.board({ size: 4, regions: "aaaa" }));
  assert.throws(() => S.board({ size: 4, regions: "aaaaabbbccccdddd" }));
});

// Every kind of board, at the sizes the plain solver is quick enough for: both count the same solutions
for (const size of [4, 6]) {
  for (const kind of Object.keys(KINDS)) {
    test(`${size}x${size} ${kind}: the same solutions as the plain solver`, () => {
      let made = 0, compared = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const p = make(kind, { size, seed });
        if (!p) continue;
        made++;
        const b = S.board(p), count = plain(p), random = S.seeded(seed);
        const one = count(p.givens, 2);
        if (one !== null) { assert.equal(one, 1); compared++; }
        assert.equal(S.text(S.solution(b)), p.answer);
        assert.ok(S.solved(b, S.values(b, p.answer)));
        let few = p.givens;
        for (let i = 0; i < 5; i++) {
          const left = [...few].map((v, x) => (v === "." ? -1 : x)).filter(x => x >= 0);
          if (!left.length) break;
          const x = left[Math.floor(random() * left.length)];
          few = few.slice(0, x) + "." + few.slice(x + 1);
          const theirs = count(few, 200);
          if (theirs === null) break;
          compared++;
          assert.equal(S.solve(b, S.values(b, few), { limit: 200 }).length, theirs, few);
          if (theirs >= 200) break;
        }
      }
      if (made) { assert.ok(compared >= 6, `only ${compared} counts compared`); return; }
      // No 4x4 board can keep these rules: the plain solver finds none either
      const rules = KINDS[kind].before(size, Math.random).rules;
      assert.equal(plain({ size, box: size === 4 ? [2, 2] : [2, 3], rules })(".".repeat(size * size), 1), 0);
    });
  }
}

test("9x9 of every kind: one solution, and it keeps every rule", () => {
  for (const kind of Object.keys(KINDS)) {
    const p = make(kind, { size: 9, seed: 3 }), b = S.board(p);
    assert.equal(S.solve(b).length, 1, kind);
    assert.equal(plain(p)(p.answer, 2), 1, kind);        // the plain solver agrees that the answer keeps the rules
    assert.ok(S.solved(b, S.values(b, p.answer)), kind);
  }
});

test("hints never lead anywhere wrong, on any kind of board", () => {
  for (const size of [4, 6, 9]) for (const kind of Object.keys(KINDS)) for (let seed = 1; seed <= (size === 9 ? 2 : 4); seed++) {
    const p = make(kind, { size, seed });
    if (!p) continue;
    const b = S.board(p), now = b.givens.slice(), cands = S.candidates(b, now);
    for (let s; (s = S.step(b, now, cands)); ) {
      if (s.place) assert.equal(s.place.value, +p.answer[s.place.cell], `${size} ${kind} ${seed} ${s.technique}`);
      else s.remove.forEach(x => assert.ok(!(x.mask & S.bit(+p.answer[x.cell])), `${size} ${kind} ${seed} ${s.technique}`));
      S.apply(b, now, cands, s);
    }
  }
});

test("a hint is the steps up to the next number", () => {
  const b = nine(KNOWN), h = S.hint(b, b.givens);
  const last = h[h.length - 1];
  assert.ok(last.place);
  assert.equal(last.place.value, +ANSWER[last.place.cell]);
});

test("only numbers that clash are shown as clashing", () => {
  const b = nine(KNOWN), now = b.givens.slice();
  assert.deepEqual(S.broken(b, now), {});
  now[2] = 5;                                             // a second 5 in the first row and box
  assert.deepEqual(Object.keys(S.broken(b, now)).map(Number), [0, 2]);
  now[2] = 1;                                             // wrong, but nothing clashes yet
  assert.deepEqual(S.broken(b, now), {});
});

test("a killer cage clashes when its sum can't be reached", () => {
  const b = S.board({ size: 4, box: [2, 2], rules: { cages: [{ cells: [0, 1], sum: 3 }] } });
  assert.deepEqual(S.broken(b, S.values(b, "1...............")), {});
  assert.deepEqual(S.broken(b, S.values(b, "4...............")), { 0: true });
  assert.deepEqual(S.broken(b, S.values(b, "13..............")), { 0: true, 1: true });
});

test("a puzzle in disguise is as hard, and still has one solution", () => {
  const spec = { size: 9, box: [3, 3], givens: KNOWN }, was = S.rate(S.board(spec));
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const b = S.board(S.disguise(spec, S.seeded(seed)));
    seen.add(b.spec.givens);
    assert.equal(S.solve(b).length, 1);
    assert.equal(S.rate(b).level, was.level);
  }
  assert.equal(seen.size, 20);
  const six = make("classic", { size: 6, seed: 2 });
  assert.equal(S.solve(S.board(S.disguise(six, S.seeded(9)))).length, 1);
});

test("the same seed makes the same puzzle", () => {
  assert.deepEqual(make("killer", { size: 6, seed: 8 }), make("killer", { size: 6, seed: 8 }));
});

test("a puzzle can be made for a level", () => {
  for (const level of [1, 2, 3]) {
    const p = make("classic", { size: 9, seed: 4, level });
    assert.equal(p.rating.level, level);
    assert.ok(p.rating.solved);
  }
});
