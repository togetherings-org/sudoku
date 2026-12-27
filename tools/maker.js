/* Makes puzzles for every kind of board, with the game's own rules (game/sudoku.js), so what's made is what's played.
 * The clues are drawn from a full board, then numbers are taken away while there's still only one solution.
 *
 *   const { make, KINDS } = require("./maker.js");
 *   make("killer", { size: 6, seed: 12, level: 2 })  ->  { size, box, rules, givens, answer, rating }
 *
 * The same kind, options, and seed always make the same puzzle. */
"use strict";
const S = require("../game/sudoku.js");

const BOXES = { 4: [2, 2], 6: [2, 3], 8: [2, 4], 9: [3, 3] };

function around(n, cell, diagonal) {
  const r = Math.floor(cell / n), c = cell % n, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if ((!dr && !dc) || (dr && dc && !diagonal)) continue;
    if (r + dr >= 0 && r + dr < n && c + dc >= 0 && c + dc < n) out.push((r + dr) * n + c + dc);
  }
  return out;
}

/** Lines drawn at random over a full board: fits(line, next) says whether a line may go on to a cell. */
function lines(b, full, random, { count, longest, shortest = 3, diagonal = true, fits, ends = () => true }) {
  const used = new Set(), out = [];
  for (let tries = 0; tries < 400 && out.length < count; tries++) {
    const line = [Math.floor(random() * b.total)];
    if (used.has(line[0])) continue;
    const want = shortest + Math.floor(random() * (longest - shortest + 1));
    while (line.length < want) {
      const next = S.shuffle(around(b.size, line[line.length - 1], diagonal), random)
        .find(x => !used.has(x) && !line.includes(x) && fits(line, x));
      if (next === undefined) break;
      line.push(next);
    }
    while (line.length >= shortest && !ends(line)) line.pop();
    if (line.length < shortest) continue;
    line.forEach(x => used.add(x));
    out.push(line);
  }
  return out;
}

function pairs(b, full, test) {
  const out = [];
  for (let x = 0; x < b.total; x++) for (const y of around(b.size, x)) {
    if (y < x) continue;
    const kind = test(full[x], full[y]);
    if (kind) out.push([x, y, kind]);
  }
  return out;
}

/** Every cell in a cage, of 1 to `most` cells, no number twice in one. */
function cages(b, full, random, most) {
  const free = new Set(full.keys()), out = [];
  for (const start of S.shuffle([...full.keys()], random)) {
    if (!free.has(start)) continue;
    const cells = [start], want = 2 + Math.floor(random() * (most - 1));
    free.delete(start);
    while (cells.length < want) {
      const next = S.shuffle([].concat(...cells.map(x => around(b.size, x))), random)
        .find(x => free.has(x) && !cells.some(y => full[y] === full[x]));
      if (next === undefined) break;
      cells.push(next);
      free.delete(next);
    }
    out.push(cells);
  }
  // A cell left on its own joins a cage beside it that can take it
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i].length > 1) continue;
    const x = out[i][0];
    const home = out.find(c => c.length > 1 && c.length <= most && c.some(y => around(b.size, y).includes(x)) && !c.some(y => full[y] === full[x]));
    if (home) { home.push(x); out.splice(i, 1); }
  }
  return out.map(cells => ({ cells: cells.sort((x, y) => x - y), sum: cells.reduce((a, x) => a + full[x], 0) }));
}

/** Odd-shaped regions: the usual boxes, with cells swapped between neighbours while each region stays in one piece. */
function jigsaw(size, random) {
  const box = BOXES[size], total = size * size, region = [];
  for (let i = 0; i < total; i++) region.push(Math.floor(Math.floor(i / size) / box[0]) * (size / box[1]) + Math.floor((i % size) / box[1]));
  function whole(id) {
    const mine = region.map((r, i) => (r === id ? i : -1)).filter(i => i >= 0), seen = new Set([mine[0]]), todo = [mine[0]];
    while (todo.length) for (const y of around(size, todo.pop())) if (region[y] === id && !seen.has(y)) { seen.add(y); todo.push(y); }
    return seen.size === mine.length;
  }
  for (let swaps = 0, tries = 0; swaps < size * 4 && tries < 5000; tries++) {
    const x = Math.floor(random() * total), a = region[x];
    const other = around(size, x).map(y => region[y]).filter(r => r !== a);
    if (!other.length) continue;
    const z = other[Math.floor(random() * other.length)];
    const back = [...region.keys()].filter(y => region[y] === z && around(size, y).some(w => region[w] === a && w !== x));
    if (!back.length) continue;
    const y = back[Math.floor(random() * back.length)];
    region[x] = z; region[y] = a;
    if (whole(a) && whole(z)) swaps++;
    else { region[x] = a; region[y] = z; }
  }
  return region.map(r => String.fromCharCode(97 + r)).join("");
}

/* Each kind: before (rules the full board has to keep from the start), and clues (drawn from the full board). */
const KINDS = {
  classic: {},
  jigsaw: { before: (n, random) => ({ regions: jigsaw(n, random) }) },
  diagonals: { before: () => ({ rules: { diagonals: true } }) },
  antiknight: { before: () => ({ rules: { antiknight: true } }) },
  antiking: { before: () => ({ rules: { antiking: true } }) },
  nonconsecutive: { before: () => ({ rules: { nonconsecutive: true } }) },
  killer: { clues: (b, full, random) => ({ cages: cages(b, full, random, b.size === 9 ? 4 : 3) }) },
  thermo: { clues: (b, full, random) => ({ thermos: lines(b, full, random, { count: Math.round(b.size * 0.7), longest: b.size > 6 ? 6 : 4,
    fits: (l, x) => full[x] > full[l[l.length - 1]] }) }) },
  arrow: { clues: (b, full, random) => ({ arrows: lines(b, full, random, { count: Math.round(b.size * 0.7), longest: 4,
    fits: (l, x) => l.slice(1).reduce((a, y) => a + full[y], 0) + full[x] <= full[l[0]],
    ends: l => l.slice(1).reduce((a, y) => a + full[y], 0) === full[l[0]] }).map(l => ({ circle: l[0], cells: l.slice(1) })) }) },
  kropki: { clues: (b, full, random) => ({ dots: S.shuffle(pairs(b, full, (v, w) => v === 2 * w || w === 2 * v ? "black" : Math.abs(v - w) === 1 ? "white" : null), random)
    .slice(0, b.size * 2).map(([x, y, kind]) => ({ cells: [x, y], kind })) }) },
  xv: { clues: (b, full, random) => ({ xv: S.shuffle(pairs(b, full, (v, w) => v + w === 10 || v + w === 5 ? v + w : null), random)
    .slice(0, b.size * 2).map(([x, y, sum]) => ({ cells: [x, y], sum })) }) },
  whispers: { clues: (b, full, random) => ({ whispers: lines(b, full, random, { count: Math.round(b.size / 2), longest: 6,
    fits: (l, x) => Math.abs(full[x] - full[l[l.length - 1]]) >= Math.ceil(b.size / 2) }) }) },
  renban: { clues: (b, full, random) => ({ renbans: lines(b, full, random, { count: Math.round(b.size / 2), longest: 5,
    fits: (l, x) => !l.some(y => full[y] === full[x]) && Math.max(...l.concat(x).map(y => full[y])) - Math.min(...l.concat(x).map(y => full[y])) < 5,
    ends: l => Math.max(...l.map(y => full[y])) - Math.min(...l.map(y => full[y])) === l.length - 1 }) }) },
  palindrome: { clues: (b, full, random) => ({ palindromes: lines(b, full, random, { count: Math.round(b.size / 2), longest: 7, fits: () => true,
    ends: l => l.every((x, i) => full[x] === full[l[l.length - 1 - i]]) }) }) },
  between: { clues: (b, full, random) => ({ between: lines(b, full, random, { count: Math.round(b.size / 2), longest: 5, fits: () => true,
    ends: l => { const p = full[l[0]], q = full[l[l.length - 1]]; return l.slice(1, -1).every(x => full[x] > Math.min(p, q) && full[x] < Math.max(p, q)); } }) }) },
  greater: { clues: (b, full, random) => ({ more: S.shuffle(pairs(b, full, () => true), random).slice(0, b.size * 3)
    .map(([x, y]) => (full[x] > full[y] ? [x, y] : [y, x])) }) },
  oddeven: { clues: (b, full, random) => { const some = S.shuffle([...full.keys()], random).slice(0, b.size * 3);
    return { odd: some.filter(x => full[x] % 2), even: some.filter(x => full[x] % 2 === 0) }; } }
};

function make(kind, { size = 9, seed = 1, level, least, symmetric = false } = {}) {
  const how = KINDS[kind];
  if (!how) throw new Error("No kind of board called " + kind);
  const random = S.seeded(seed);
  for (let t = 0; t < 40; t++) {
    const spec = Object.assign({ size, box: BOXES[size] }, how.before ? how.before(size, random) : {});
    if (spec.regions) delete spec.box;
    let b = S.board(spec);
    const full = S.fill(b, random);
    if (!full) { if (how.before && !spec.regions && t > 2) return null; continue; }
    if (how.clues) spec.rules = how.clues(b, full, random);
    b = S.board(spec);
    spec.givens = S.text(S.dig(b, full, { random, level, least, symmetric }));
    b = S.board(spec);
    const rating = S.rate(b);
    if (level && (!rating.solved || rating.level !== level) && t < 39) continue;
    return Object.assign(spec, { answer: S.text(full), rating });
  }
  return null;
}

module.exports = { make, KINDS, BOXES };
