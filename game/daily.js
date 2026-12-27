/* The daily puzzle, its points, and the learner's save. No page or Kolibri code (node --test tests/*.test.js).
 * Loaded in the page as window.SudokuDaily, after sudoku.js. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./sudoku.js"));
  else root.SudokuDaily = factory(root.Sudoku);
})(this, function (S) {
  "use strict";

  // ---------------------------------------------------------------- days (as in Sparkle)

  /** FNV-1a: a small, stable string hash. */
  function hash(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return h >>> 0;
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  /** "2026-12-27" for a Date, in the device's own time zone. */
  function dateKey(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
  function utc(key) { var p = key.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }

  /** Days since 1 January 2026. */
  function dayNumber(key) { return Math.round((utc(key) - Date.UTC(2026, 0, 1)) / 86400000); }

  /** Monday is 0, Sunday 6. */
  function weekday(key) { return (new Date(utc(key)).getUTCDay() + 6) % 7; }

  // ---------------------------------------------------------------- the puzzle

  /** Easy on Monday and Tuesday, medium to Friday, hard on the weekend. */
  var WEEK = [1, 1, 2, 2, 2, 3, 3];

  /** The day's level. setting: "week" (above), or "1", "2", "3" for the same every day. */
  function levelOn(key, setting) { return +setting || WEEK[weekday(key)]; }

  /** The day's puzzle: {size, box, givens, level}. puzzles is puzzles/9.json. Each player goes through a level's list one day
   *  at a time, from a starting point set by where they play (scope) and, when everyone gets their own, who they are. The
   *  numbers are swapped and the rows and columns moved around each time, so a puzzle isn't recognized when it comes back. */
  function puzzleOn(puzzles, key, scope, who, setting) {
    var level = levelOn(key, setting), list = puzzles.levels[level], cells = puzzles.size * puzzles.size;
    var many = list.length / cells, seed = hash("sudoku|" + scope + "|" + (who || ""));
    var at = (((dayNumber(key) + seed) % many) + many) % many;
    var spec = { size: puzzles.size, box: puzzles.box, givens: list.slice(at * cells, (at + 1) * cells) };
    spec = S.disguise(spec, S.seeded(hash(key + "|" + seed)));
    spec.level = level;
    return spec;
  }

  /** Solving is worth 10 points. Each hint takes 1 away, down to 5. */
  var MOST = 10, LEAST = 5;
  function points(hints) { return Math.max(LEAST, MOST - hints); }

  // ---------------------------------------------------------------- the save

  /** Kept small, for SCORM's 4,096 characters:
   *   {v: 1, p: {place: {d: "2026-12-27", l: level, g: givens, n: numbers so far, c: notes, h: hints, r: 1 when solved, p: points}},
   *    s: {place: [solved, points, last day solved (dayNumber), solved without a hint]},
   *    m: {place: {"2026-12": days solved, as bits}}}
   *  A place is "free", or "c<challenge id>" on the Edugame Hub games page. */
  var PLACES = 5, MONTHS = 2;

  function object(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function clean(saved) {
    var s = object(saved) && saved.v === 1 ? saved : { v: 1 };
    ["p", "s", "m"].forEach(function (k) { if (!object(s[k])) s[k] = {}; });
    return s;
  }
  function num(n) { return typeof n === "number" && isFinite(n) ? n : 0; }

  /** Notes (a mask for each cell) as text, two characters a cell; "" when there are none. */
  function packNotes(notes) {
    if (!notes.some(Boolean)) return "";
    return notes.map(function (m) { return pad36(m); }).join("");
  }
  function pad36(m) { var t = m.toString(36); return t.length < 2 ? "0" + t : t; }
  function unpackNotes(text, cells) {
    var out = [];
    for (var i = 0; i < cells; i++) out.push(text ? parseInt(text.substr(i * 2, 2), 36) || 0 : 0);
    return out;
  }

  function stats(save, place) {
    var a = Array.isArray(save.s[place]) ? save.s[place] : [];
    return { solved: num(a[0]), points: num(a[1]), last: a.length > 2 ? num(a[2]) : -1, alone: num(a[3]) };
  }
  function solvedOn(save, place, key) {
    var bits = object(save.m[place]) ? num(save.m[place][key.slice(0, 7)]) : 0;
    return !!(bits & (1 << (+key.slice(8) - 1)));
  }

  /** A puzzle solved: its points and its day go into the results. Returns the points. */
  function addSolved(save, place, key, hints) {
    var st = stats(save, place), got = points(hints);
    save.s[place] = [st.solved + 1, st.points + got, Math.max(st.last, dayNumber(key)), st.alone + (hints ? 0 : 1)];
    var months = object(save.m[place]) ? save.m[place] : (save.m[place] = {});
    var month = key.slice(0, 7);
    months[month] = num(months[month]) | (1 << (+key.slice(8) - 1));
    Object.keys(months).sort().slice(0, -MONTHS).forEach(function (old) { delete months[old]; });
    prune(save);
    return got;
  }

  /** Keep the places played most lately, so the save stays small. */
  function prune(save) {
    function last(k) { return Math.max(save.p[k] ? dayNumber(save.p[k].d) : -1, stats(save, k).last); }
    Object.keys(save.p).concat(Object.keys(save.s)).filter(function (k, i, all) { return all.indexOf(k) === i; })
      .sort(function (a, b) { return last(b) - last(a); }).slice(PLACES)
      .forEach(function (k) { delete save.p[k]; delete save.s[k]; delete save.m[k]; });
  }

  /** The month of a day, for the calendar: {blanks: empty places before the 1st (weeks start on Monday), days: [{key, solved}]}. */
  function month(save, place, key) {
    var p = key.split("-"), days = new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(), out = [];
    for (var d = 1; d <= days; d++) {
      var k = key.slice(0, 8) + pad(d);
      out.push({ key: k, day: d, solved: solvedOn(save, place, k) });
    }
    return { blanks: weekday(key.slice(0, 8) + "01"), days: out };
  }

  return {
    hash: hash, dateKey: dateKey, dayNumber: dayNumber, weekday: weekday, WEEK: WEEK, levelOn: levelOn, puzzleOn: puzzleOn,
    MOST: MOST, LEAST: LEAST, points: points, clean: clean, packNotes: packNotes, unpackNotes: unpackNotes, stats: stats,
    solvedOn: solvedOn, addSolved: addSolved, prune: prune, month: month
  };
});
