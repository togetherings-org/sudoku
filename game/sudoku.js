/* Sudoku's rules, solver, hints, and puzzle maker, for every kind of board. No page or Kolibri code, so it can be tested
 * on its own (node --test tests/*.test.js), and tools/ makes puzzles with the same rules the game plays by.
 * Loaded in the page as window.Sudoku.
 *
 * A board is plain JSON:
 *   { size: 9, box: [3, 3], givens: "53..7....6..195..." }
 * size: 4, 6, or 9 (any from 2 to 9 works). box: a box's rows and columns; or regions: one letter for each cell, for
 * odd-shaped regions (jigsaw). givens: one character for each cell, "." or "0" for an empty one.
 * rules: more rules on top of the usual ones, any of them together. Cells are numbered from 0, row by row.
 *   diagonals: true          each long diagonal has every number once
 *   antiknight: true         no two equal numbers a chess knight's move apart
 *   antiking: true           ... or a king's move apart
 *   nonconsecutive: true     no two numbers next to each other (1 and 2, 2 and 3) side by side
 *   cages: [{cells, sum}]    killer cages: no number twice, adding up to sum (sum may be left out)
 *   thermos: [[cells]]       numbers go up from the bulb, the first cell
 *   arrows: [{circle, cells}]  the numbers along the arrow add up to the circle's
 *   dots: [{cells: [a, b], kind}]  Kropki dots: "white" one apart, "black" one twice the other
 *   xv: [{cells: [a, b], sum}]     X (10) and V (5)
 *   whispers: [[cells]]      German whispers: neighbours on the line differ by at least 5 (half the size, rounded up)
 *   renbans: [[cells]]       numbers in a row, in any order, like 4 2 3
 *   palindromes: [[cells]]   the same read from both ends
 *   between: [[cells]]       numbers on the line are between the two at its ends
 *   more: [[a, b]]           a is more than b
 *   odd: [cells], even: [cells]
 *
 * Numbers a cell can still have ("candidates", the learner's notes) are kept as bits: 1 is bit 0, 9 is bit 8. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Sudoku = factory();
})(this, function () {
  "use strict";

  // ---------------------------------------------------------------- bits

  var COUNT = [];
  for (var m = 0; m < 512; m++) COUNT[m] = m ? COUNT[m >> 1] + (m & 1) : 0;

  function bit(v) { return 1 << (v - 1); }
  function lowest(mask) { return 32 - Math.clz32(mask & -mask); }      // the smallest number in it; 0 when empty
  function highest(mask) { return 32 - Math.clz32(mask); }
  function numbers(mask) {
    var out = [];
    for (var v = 1; mask; v++, mask >>= 1) if (mask & 1) out.push(v);
    return out;
  }

  // -------------------------------------------------------------- boards

  /** Everything the game and the solver need to know about a board (see the top): its size, units (rows, columns,
   *  boxes, diagonals: each has every number once), groups (cages: no number twice), peers (the cells that can't share a
   *  cell's number), and its other rules. */
  function board(spec) {
    var n = spec.size, total = n * n, all = (1 << n) - 1, rules = spec.rules || {};
    if (!(n >= 2 && n <= 9)) throw new Error("A board's size is 2 to 9, not " + n);
    var b = { size: n, total: total, all: all, spec: spec, units: [], groups: [], peers: [], checks: [], start: [], region: [] };
    var i, r, c;

    function row(cell) { return Math.floor(cell / n); }
    function col(cell) { return cell % n; }

    var rows = [], cols = [], regions = {}, order = [];
    for (i = 0; i < n; i++) { rows.push([]); cols.push([]); }
    if (spec.regions && spec.regions.length !== total) throw new Error("regions needs one letter for each cell");
    if (!spec.regions && (!spec.box || spec.box[0] * spec.box[1] !== n)) throw new Error("box doesn't fit the size");
    for (i = 0; i < total; i++) {
      r = row(i); c = col(i);
      rows[r].push(i);
      cols[c].push(i);
      var id = spec.regions ? spec.regions[i]
        : String(Math.floor(r / spec.box[0]) * (n / spec.box[1]) + Math.floor(c / spec.box[1]));
      if (!regions[id]) { regions[id] = []; order.push(id); }
      regions[id].push(i);
      b.region.push(order.indexOf(id));
      b.start.push(all);
    }
    function unit(kind, cells, at) {
      if (cells.length !== n) throw new Error("A " + kind + " has " + cells.length + " cells, not " + n);
      b.units.push({ kind: kind, at: at, cells: cells });
    }
    order.forEach(function (key, k) { unit("box", regions[key], k); });
    rows.forEach(function (cells, k) { unit("row", cells, k); });
    cols.forEach(function (cells, k) { unit("column", cells, k); });
    if (rules.diagonals) {
      unit("diagonal", rows.map(function (cells, k) { return cells[k]; }), 0);
      unit("diagonal", rows.map(function (cells, k) { return cells[n - 1 - k]; }), 1);
    }

    // Cells that can't share a number
    var seen = [];
    for (i = 0; i < total; i++) seen.push({});
    function apart(x, y) { if (x !== y) { seen[x][y] = true; seen[y][x] = true; } }
    function allApart(cells) { cells.forEach(function (x) { cells.forEach(function (y) { apart(x, y); }); }); }
    b.units.forEach(function (u) { allApart(u.cells); });

    function steps(moves, fn) {
      for (var x = 0; x < total; x++) {
        moves.forEach(function (d) {
          var r2 = row(x) + d[0], c2 = col(x) + d[1];
          if (r2 >= 0 && r2 < n && c2 >= 0 && c2 < n) fn(x, r2 * n + c2);
        });
      }
    }
    if (rules.antiknight) steps([[1, 2], [2, 1], [1, -2], [2, -1]], apart);
    if (rules.antiking) steps([[1, 1], [1, -1]], apart);

    // The other rules. Each check has trim(cands, keep): keep(cell, mask) leaves only the numbers in mask.
    function check(kind, cells, trim) { b.checks.push({ kind: kind, cells: cells, trim: trim }); }

    /** Two cells whose numbers must fit together: fits(x, y) says so for each pair of numbers. */
    function pair(kind, x, y, fits) {
      var forX = [], forY = [];
      for (var v = 1; v <= n; v++) {
        forX[v] = 0; forY[v] = 0;
        for (var w = 1; w <= n; w++) {
          if (fits(v, w)) forX[v] |= bit(w);
          if (fits(w, v)) forY[v] |= bit(w);
        }
      }
      function left(mask, table, other) {
        var out = 0;
        for (var v = 1; v <= n; v++) if ((mask & bit(v)) && (table[v] & other)) out |= bit(v);
        return out;
      }
      check(kind, [x, y], function (cands, keep) {
        return keep(x, left(cands[x], forX, cands[y])) && keep(y, left(cands[y], forY, cands[x]));
      });
    }
    function along(kind, line, fits) { for (var k = 0; k + 1 < line.length; k++) pair(kind, line[k], line[k + 1], fits); }
    function up(x, y) { return x < y; }

    /** Different numbers, one from each cell, that together are one of the sets (as bits). */
    function sets(kind, cells, list) {
      check(kind, cells, function (cands, keep) {
        var can = 0, k, s;
        for (s = 0; s < list.length; s++) {
          var have = 0, fine = true;
          for (k = 0; k < cells.length; k++) {
            var here = cands[cells[k]] & list[s];
            if (!here) { fine = false; break; }
            have |= here;
          }
          if (fine && have === list[s]) can |= list[s];
        }
        for (k = 0; k < cells.length; k++) if (!keep(cells[k], can)) return false;
        return true;
      });
    }

    if (rules.nonconsecutive) steps([[0, 1], [1, 0]], function (x, y) { pair("nonconsecutive", x, y, function (v, w) { return Math.abs(v - w) !== 1; }); });
    (rules.cages || []).forEach(function (cage) {
      if (cage.cells.length > n) throw new Error("A cage has more than " + n + " cells");
      allApart(cage.cells);
      b.groups.push({ kind: "cage", cells: cage.cells, sum: cage.sum });
      if (cage.sum === undefined || cage.sum === null) return;
      var list = [];
      for (var s = 1; s <= all; s++) {
        if (COUNT[s] === cage.cells.length && numbers(s).reduce(function (a, v) { return a + v; }, 0) === cage.sum) list.push(s);
      }
      sets("cage", cage.cells, list);
    });
    (rules.renbans || []).forEach(function (line) {
      allApart(line);
      b.groups.push({ kind: "renban", cells: line });
      var list = [];
      for (var s = (1 << line.length) - 1; s <= all; s <<= 1) list.push(s);
      sets("renban", line, list);
    });
    (rules.thermos || []).forEach(function (line) { allApart(line); along("thermo", line, up); });
    (rules.more || []).forEach(function (p) { apart(p[0], p[1]); pair("more", p[1], p[0], up); });
    (rules.dots || []).forEach(function (d) {
      apart(d.cells[0], d.cells[1]);
      pair(d.kind === "black" ? "black-dot" : "white-dot", d.cells[0], d.cells[1], d.kind === "black"
        ? function (v, w) { return v === 2 * w || w === 2 * v; } : function (v, w) { return Math.abs(v - w) === 1; });
    });
    (rules.xv || []).forEach(function (d) {
      pair(d.sum === 5 ? "v" : "x", d.cells[0], d.cells[1], function (v, w) { return v + w === d.sum; });
    });
    var far = Math.ceil(n / 2);
    (rules.whispers || []).forEach(function (line) { along("whisper", line, function (v, w) { return Math.abs(v - w) >= far; }); });
    (rules.palindromes || []).forEach(function (line) {
      for (var k = 0; k < line.length - 1 - k; k++) pair("palindrome", line[k], line[line.length - 1 - k], function (v, w) { return v === w; });
    });
    (rules.arrows || []).forEach(function (a) {
      check("arrow", [a.circle].concat(a.cells), function (cands, keep) {
        var low = 0, high = 0, k, x;
        for (k = 0; k < a.cells.length; k++) { x = cands[a.cells[k]]; low += lowest(x); high += highest(x); }
        if (!keep(a.circle, range(low, high))) return false;
        var least = lowest(cands[a.circle]), most = highest(cands[a.circle]);
        for (k = 0; k < a.cells.length; k++) {
          x = cands[a.cells[k]];
          if (!keep(a.cells[k], range(least - (high - highest(x)), most - (low - lowest(x))))) return false;
        }
        return true;
      });
    });
    (rules.between || []).forEach(function (line) {
      var one = line[0], two = line[line.length - 1], inside = line.slice(1, -1);
      check("between", line, function (cands, keep) {
        var a = 0, z = 0, can = 0;
        for (var v = 1; v <= n; v++) {
          if (!(cands[one] & bit(v))) continue;
          for (var w = 1; w <= n; w++) {
            if (!(cands[two] & bit(w))) continue;
            var gap = range(Math.min(v, w) + 1, Math.max(v, w) - 1);
            if (!inside.every(function (x) { return cands[x] & gap; })) continue;
            a |= bit(v); z |= bit(w); can |= gap;
          }
        }
        return keep(one, a) && keep(two, z) && inside.every(function (x) { return keep(x, can); });
      });
    });
    function only(cells, mask) { (cells || []).forEach(function (x) { b.start[x] &= mask; }); }
    only(rules.odd, 0x155 & all);
    only(rules.even, 0x0aa & all);

    /** The numbers from low to high, as bits (none when low is more than high). */
    function range(low, high) {
      low = Math.max(1, low); high = Math.min(n, high);
      return low > high ? 0 : ((1 << high) - 1) & ~((1 << (low - 1)) - 1);
    }

    for (i = 0; i < total; i++) b.peers.push(Object.keys(seen[i]).map(Number));
    b.sees = seen;
    b.givens = values(b, spec.givens);
    return b;
  }

  /** "53..7" as a list of numbers, 0 for empty. */
  function values(b, text) {
    var out = [];
    for (var i = 0; i < b.total; i++) out.push(text ? +text[i] || 0 : 0);
    return out;
  }
  function text(list) { return list.map(function (v) { return v || "."; }).join(""); }

  // ------------------------------------------------------------ the solver

  /** Take out every number the rules rule out, again and again, until nothing changes. false: no solution from here. */
  function settle(b, cands, done) {
    var changed = true, i, k;
    function keep(cell, mask) {
      var left = cands[cell] & mask;
      if (left !== cands[cell]) { cands[cell] = left; changed = true; }
      return left !== 0;
    }
    while (changed) {
      changed = false;
      for (i = 0; i < b.total; i++) {
        var x = cands[i];
        if (!x) return false;
        if (done[i] || (x & (x - 1))) continue;
        done[i] = 1;
        for (k = 0; k < b.peers[i].length; k++) if ((cands[b.peers[i][k]] & x) && !keep(b.peers[i][k], ~x)) return false;
      }
      if (changed) continue;
      for (i = 0; i < b.units.length; i++) {
        var once = 0, twice = 0, cells = b.units[i].cells;
        for (k = 0; k < cells.length; k++) { twice |= once & cands[cells[k]]; once |= cands[cells[k]]; }
        if (once !== b.all) return false;
        once &= ~twice;
        for (k = 0; once && k < cells.length; k++) {
          var one = cands[cells[k]] & once;
          if (one && one !== cands[cells[k]]) { if (one & (one - 1)) return false; keep(cells[k], one); }
        }
      }
      if (changed) continue;
      for (i = 0; i < b.checks.length; i++) if (!b.checks[i].trim(cands, keep)) return false;
    }
    return true;
  }

  /** The board's solutions, each a list of numbers.
   *  options: limit (2: enough to know whether there's only one), random (a function like Math.random, to fill a board
   *  at random), most (stop after this many guesses: the answer then has gaveUp: true). */
  function solve(b, given, options) {
    options = options || {};
    var limit = options.limit || 2, random = options.random, most = options.most || Infinity, tries = 0;
    var out = [];
    given = given || b.givens;
    var first = b.start.map(function (mask, i) { return given[i] ? mask & bit(given[i]) : mask; });

    function go(cands, done) {
      if (!settle(b, cands, done)) return;
      var at = -1, fewest = 99, ties = 0;
      for (var i = 0; i < b.total; i++) {
        var c = COUNT[cands[i]];
        if (c < 2 || c > fewest) continue;
        if (c < fewest) { fewest = c; at = i; ties = 1; if (c === 2 && !random) break; }
        else if (random && random() * ++ties < 1) at = i;
      }
      if (at < 0) { out.push(cands.map(lowest)); return; }
      var list = numbers(cands[at]);
      if (random) shuffle(list, random);
      for (var k = 0; k < list.length && out.length < limit; k++) {
        if (++tries > most) { out.gaveUp = true; return; }
        var next = cands.slice();
        next[at] = bit(list[k]);
        go(next, done.slice());
        if (out.gaveUp) return;
      }
    }
    go(first, first.map(function () { return 0; }));
    return out;
  }

  /** The only solution, or null when there's none or more than one. */
  function solution(b, given) {
    var found = solve(b, given);
    return found.length === 1 ? found[0] : null;
  }

  // ------------------------------------------------------- while playing

  /** The cells that break a rule right now: two equal numbers in a row, a cage that can't reach its sum, and so on.
   *  {cell: true}. It never says a number is wrong when it only leads nowhere later. */
  function broken(b, now) {
    var bad = {};
    for (var i = 0; i < b.total; i++) {
      if (!now[i]) continue;
      if (!(b.start[i] & bit(now[i]))) bad[i] = true;
      b.peers[i].forEach(function (p) { if (now[p] === now[i]) bad[i] = true; });
    }
    var cands = now.map(function (v) { return v ? bit(v) : b.all; });
    b.checks.forEach(function (c) {
      var mine = cands.slice();
      var fine = c.trim(mine, function (cell, mask) { mine[cell] &= mask; return mine[cell] !== 0; });
      if (!fine) c.cells.forEach(function (x) { if (now[x]) bad[x] = true; });
    });
    return bad;
  }

  /** The numbers each empty cell can still have, from the numbers beside it alone (what "fill in the notes" writes). */
  function candidates(b, now) {
    return now.map(function (v, i) {
      if (v) return 0;
      var mask = b.start[i];
      b.peers[i].forEach(function (p) { if (now[p]) mask &= ~bit(now[p]); });
      return mask;
    });
  }

  function solved(b, now) {
    return now.every(Boolean) && !Object.keys(broken(b, now)).length;
  }

  // --------------------------------------------------- solving like a person

  /** The techniques, easiest first, with the level a puzzle that needs each one is. */
  var TECHNIQUES = [
    { id: "full-house", level: 1 }, { id: "hidden-single", level: 1 },
    { id: "naked-single", level: 2 }, { id: "rule", level: 2 }, { id: "pointing", level: 2 }, { id: "claiming", level: 2 },
    { id: "naked-pair", level: 3 }, { id: "hidden-pair", level: 3 }, { id: "naked-triple", level: 3 }, { id: "x-wing", level: 3 },
    { id: "hidden-triple", level: 4 }, { id: "xy-wing", level: 4 }, { id: "swordfish", level: 4 }
  ];
  var LEVEL = {};
  TECHNIQUES.forEach(function (x) { LEVEL[x.id] = x.level; });

  function combinations(list, k) {
    var out = [];
    (function add(from, chosen) {
      if (chosen.length === k) { out.push(chosen); return; }
      for (var i = from; i < list.length; i++) add(i + 1, chosen.concat([list[i]]));
    })(0, []);
    return out;
  }

  /** The next thing a person could see, with now (the numbers so far) and cands (what each empty cell can still have):
   *    {technique, place: {cell, value}, unit, cells}      a number to write
   *    {technique, remove: [{cell, mask}], unit, cells, values}  numbers a cell can't have after all
   *  unit is where to look, and cells what to look at. null when it takes a harder technique than the ones here. */
  function step(b, now, cands) {
    var i, k, found;

    function open(u) { return u.cells.filter(function (x) { return !now[x]; }); }
    function place(technique, cell, value, unit) {
      return { technique: technique, place: { cell: cell, value: value }, unit: unit || null, cells: unit ? open(unit) : [cell] };
    }
    function remove(technique, list, extra) {
      list = list.filter(function (x) { return cands[x.cell] & x.mask; })
        .map(function (x) { return { cell: x.cell, mask: cands[x.cell] & x.mask }; });
      if (!list.length) return null;
      var out = { technique: technique, remove: list };
      for (var key in extra) out[key] = extra[key];
      return out;
    }
    /** Empty cells that see every one of these. */
    function seeAll(cells) {
      return b.peers[cells[0]].filter(function (x) {
        return !now[x] && cells.indexOf(x) < 0 && cells.every(function (y) { return b.sees[y][x]; });
      });
    }
    function where(cells, v) { return cells.filter(function (x) { return cands[x] & bit(v); }); }

    // One empty cell left in a unit
    for (i = 0; i < b.units.length; i++) {
      var left = open(b.units[i]);
      if (left.length === 1 && cands[left[0]]) return place("full-house", left[0], lowest(cands[left[0]]), b.units[i]);
    }
    // One place for a number in a unit (boxes come first: they're the easiest to see)
    for (i = 0; i < b.units.length; i++) {
      for (var v = 1; v <= b.size; v++) {
        var spots = where(b.units[i].cells, v);
        if (spots.length === 1) return place("hidden-single", spots[0], v, b.units[i]);
      }
    }
    // One number for a cell
    for (i = 0; i < b.total; i++) if (COUNT[cands[i]] === 1) return place("naked-single", i, lowest(cands[i]));

    // What the board's other rules rule out: a cage's sums, a thermometer's order
    var full = cands.map(function (mask, x) { return now[x] ? bit(now[x]) : mask; });
    for (i = 0; i < b.checks.length; i++) {
      var mine = full.slice();
      b.checks[i].trim(mine, function (cell, mask) { mine[cell] &= mask; return true; });
      found = remove("rule", b.checks[i].cells.filter(function (x) { return !now[x]; }).map(function (x) {
        return { cell: x, mask: full[x] & ~mine[x] };
      }), { cells: b.checks[i].cells, rule: b.checks[i].kind });
      if (found) return found;
    }

    // A number's places in one unit all see another cell: it can't be there
    for (i = 0; i < b.units.length; i++) {
      for (v = 1; v <= b.size; v++) {
        spots = where(b.units[i].cells, v);
        if (spots.length < 2 || spots.length > b.size / 2 + 1) continue;
        found = remove(b.units[i].kind === "box" ? "pointing" : "claiming", seeAll(spots).map(function (x) { return { cell: x, mask: bit(v) }; }),
          { unit: b.units[i], cells: spots, values: [v] });
        if (found) return found;
      }
    }

    function naked(size, technique) {
      var places = b.units.concat(b.groups);
      for (var i = 0; i < places.length; i++) {
        var few = open(places[i]).filter(function (x) { return COUNT[cands[x]] >= 2 && COUNT[cands[x]] <= size; });
        var sets = combinations(few, size);
        for (var k = 0; k < sets.length; k++) {
          var mask = sets[k].reduce(function (a, x) { return a | cands[x]; }, 0);
          if (COUNT[mask] !== size) continue;
          var found = remove(technique, seeAll(sets[k]).map(function (x) { return { cell: x, mask: mask }; }),
            { unit: places[i], cells: sets[k], values: numbers(mask) });
          if (found) return found;
        }
      }
      return null;
    }
    function hidden(size, technique) {
      for (var i = 0; i < b.units.length; i++) {
        var cells = open(b.units[i]);
        if (cells.length <= size) continue;
        var few = [];
        for (var v = 1; v <= b.size; v++) { var c = where(cells, v).length; if (c >= 2 && c <= size) few.push(v); }
        var sets = combinations(few, size);
        for (var k = 0; k < sets.length; k++) {
          var mask = sets[k].reduce(function (a, v) { return a | bit(v); }, 0);
          var spots = cells.filter(function (x) { return cands[x] & mask; });
          if (spots.length !== size) continue;
          var found = remove(technique, spots.map(function (x) { return { cell: x, mask: b.all & ~mask }; }),
            { unit: b.units[i], cells: spots, values: sets[k] });
          if (found) return found;
        }
      }
      return null;
    }
    /** X-Wing (2 lines) and Swordfish (3): a number whose places in these rows are all in as many columns. */
    function fish(size, technique) {
      var kinds = ["row", "column"];
      for (var d = 0; d < 2; d++) {
        var lines = b.units.filter(function (u) { return u.kind === kinds[d]; });
        var across = b.units.filter(function (u) { return u.kind === kinds[1 - d]; });
        for (var v = 1; v <= b.size; v++) {
          var few = lines.map(function (u) { return { unit: u, spots: where(u.cells, v) }; })
            .filter(function (l) { return l.spots.length >= 2 && l.spots.length <= size; });
          var sets = combinations(few, size);
          for (var k = 0; k < sets.length; k++) {
            var spots = [].concat.apply([], sets[k].map(function (l) { return l.spots; }));
            var over = across.filter(function (u) { return spots.some(function (x) { return u.cells.indexOf(x) >= 0; }); });
            if (over.length !== size) continue;
            var out = [];
            over.forEach(function (u) { u.cells.forEach(function (x) { if (!now[x] && spots.indexOf(x) < 0) out.push({ cell: x, mask: bit(v) }); }); });
            var found = remove(technique, out, { cells: spots, values: [v], unit: null, lines: kinds[d] });
            if (found) return found;
          }
        }
      }
      return null;
    }
    function xyWing() {
      for (var p = 0; p < b.total; p++) {
        if (COUNT[cands[p]] !== 2) continue;
        var arms = b.peers[p].filter(function (x) { return COUNT[cands[x]] === 2 && COUNT[cands[x] & cands[p]] === 1; });
        for (var i = 0; i < arms.length; i++) {
          for (var k = i + 1; k < arms.length; k++) {
            var x = cands[arms[i]], y = cands[arms[k]], same = x & y & ~cands[p];
            if (COUNT[same] !== 1 || ((x | y) & cands[p]) !== cands[p]) continue;
            var found = remove("xy-wing", seeAll([arms[i], arms[k]]).map(function (c) { return { cell: c, mask: same }; }),
              { cells: [p, arms[i], arms[k]], values: numbers(same), unit: null });
            if (found) return found;
          }
        }
      }
      return null;
    }
    return naked(2, "naked-pair") || hidden(2, "hidden-pair") || naked(3, "naked-triple") || fish(2, "x-wing") ||
      hidden(3, "hidden-triple") || xyWing() || fish(3, "swordfish");
  }

  /** Do a step: now and cands change. */
  function apply(b, now, cands, s) {
    if (s.place) {
      now[s.place.cell] = s.place.value;
      cands[s.place.cell] = 0;
      b.peers[s.place.cell].forEach(function (p) { cands[p] &= ~bit(s.place.value); });
    } else {
      s.remove.forEach(function (x) { cands[x.cell] &= ~x.mask; });
    }
  }

  /** The steps from here to the next number (the last one places it): a hint. null when it takes a harder technique, or
   *  when a number so far is wrong. */
  function hint(b, now) {
    now = now.slice();
    var cands = candidates(b, now), out = [];
    for (;;) {
      var s = step(b, now, cands);
      if (!s) return null;
      out.push(s);
      if (s.place) return out;
      apply(b, now, cands, s);
    }
  }

  /** How hard a puzzle is for a person: {solved, level (1 easy, 2 medium, 3 hard, 4 expert), hardest, used: {technique: times}}.
   *  solved is false when it takes a harder technique than the ones here. */
  function rate(b, given) {
    var now = (given || b.givens).slice(), cands = candidates(b, now), used = {}, level = 1, hardest = null, s;
    while (now.some(function (v) { return !v; }) && (s = step(b, now, cands))) {
      used[s.technique] = (used[s.technique] || 0) + 1;
      if (!hardest || LEVEL[s.technique] > level) { level = Math.max(level, LEVEL[s.technique]); hardest = s.technique; }
      apply(b, now, cands, s);
    }
    return { solved: solved(b, now), level: level, hardest: hardest, used: used };
  }

  // ------------------------------------------------------- making puzzles

  /** The same "random" numbers every time for the same seed (mulberry32), so puzzles can be made again. */
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    for (var i = list.length - 1; i > 0; i--) {
      var k = Math.floor(random() * (i + 1)), x = list[i];
      list[i] = list[k];
      list[k] = x;
    }
    return list;
  }

  /** Take givens away from a full board while it still has only one solution.
   *  options: random, least (stop at this many givens), level (never go past this level), symmetric (take opposite cells
   *  together, as printed Sudoku does). Returns the givens. */
  function dig(b, full, options) {
    var random = options.random, given = full.slice(), order = [];
    for (var i = 0; i < b.total; i++) if (!options.symmetric || i <= b.total - 1 - i) order.push(i);
    shuffle(order, random);
    var left = b.total;
    order.forEach(function (x) {
      var both = options.symmetric && x !== b.total - 1 - x ? [x, b.total - 1 - x] : [x];
      if (left - both.length < (options.least || 0)) return;
      var before = both.map(function (c) { return given[c]; });
      both.forEach(function (c) { given[c] = 0; });
      var found = solve(b, given, { limit: 2, most: 20000 });
      var fine = found.length === 1 && !found.gaveUp;
      if (fine && options.level) { var r = rate(b, given); fine = r.solved && r.level <= options.level; }
      if (fine) left -= both.length;
      else both.forEach(function (c, k) { given[c] = before[k]; });
    });
    return given;
  }

  /** A full board at random that keeps the rules, or null when there isn't one (or it's too hard to find). */
  function fill(b, random) {
    for (var t = 0; t < 20; t++) {
      var found = solve(b, values(b, ""), { limit: 1, random: random, most: 2000 });
      if (found.length) return found[0];
    }
    return null;
  }

  /** The same puzzle in disguise: its numbers swapped, its rows and columns moved within their boxes, and turned on its side.
   *  It stays as hard, with one solution. Only for plain boards with boxes, not ones with rules or odd-shaped regions. */
  function disguise(spec, random) {
    if (spec.rules || spec.regions) throw new Error("Only a plain board can be disguised");
    var n = spec.size, high = spec.box[0], wide = spec.box[1], map = [0], i;
    var digits = [];
    for (i = 1; i <= n; i++) digits.push(i);
    map = map.concat(shuffle(digits, random));
    function moved(block) {
      var out = [], blocks = [];
      for (var k = 0; k < n / block; k++) blocks.push(k);
      shuffle(blocks, random).forEach(function (at) {
        var lines = [];
        for (var j = 0; j < block; j++) lines.push(at * block + j);
        out = out.concat(shuffle(lines, random));
      });
      return out;
    }
    var rows = moved(high), cols = moved(wide), turn = high === wide && random() < 0.5, out = "";
    for (i = 0; i < n * n; i++) {
      var r = Math.floor(i / n), c = i % n, v = +spec.givens[turn ? rows[c] * n + cols[r] : rows[r] * n + cols[c]] || 0;
      out += v ? map[v] : ".";
    }
    return { size: n, box: spec.box, givens: out };
  }

  return {
    bit: bit, count: function (mask) { return COUNT[mask]; }, numbers: numbers, lowest: lowest,
    board: board, values: values, text: text, solve: solve, solution: solution,
    broken: broken, candidates: candidates, solved: solved,
    TECHNIQUES: TECHNIQUES, step: step, apply: apply, hint: hint, rate: rate,
    seeded: seeded, shuffle: shuffle, dig: dig, fill: fill, disguise: disguise
  };
});
