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

  /** With the coach's "week" setting: easy on Monday and Tuesday, medium to Friday, hard on the weekend. */
  var WEEK = [1, 1, 2, 2, 2, 3, 3];

  /** The day's level. setting: "week" (above), or "1", "2", "3" for the same every day. Medium without one. */
  function levelOn(key, setting) { return setting === "week" ? WEEK[weekday(key)] : +setting || 2; }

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

  /** A practice puzzle of a level: any of the list's, with its numbers swapped and its rows and columns moved around. */
  function anyPuzzle(puzzles, level, random) {
    random = random || Math.random;
    var list = puzzles.levels[level], cells = puzzles.size * puzzles.size, at = Math.floor(random() * (list.length / cells));
    var spec = { size: puzzles.size, box: puzzles.box, givens: list.slice(at * cells, (at + 1) * cells) };
    spec = S.disguise(spec, S.seeded(Math.floor(random() * 4294967296)));
    spec.level = level;
    return spec;
  }

  /** A day's puzzle is worth 10 points on its day and the two after it (a learner may have no power or device for a while), then 1
   *  less for each day. Each hint takes 1 away too. */
  var MOST = 10, GRACE = 2;
  function late(key, today) { return Math.max(0, dayNumber(today) - dayNumber(key) - GRACE); }
  function points(key, today, hints) { return Math.max(0, MOST - late(key, today) - (hints || 0)); }

  // ---------------------------------------------------------------- the save

  /** Kept small, for SCORM's 4,096 characters:
   *   {v: 1, p: {place: {d: "2026-12-27", l: level, g: givens, n: numbers so far, c: corner notes, k: center notes, h: hints, r: 1 when solved, p: points}},
   *    s: {place: [days' puzzles solved, points, last day solved (dayNumber), solved without a hint]},
   *    m: {place: {"2026-12": days solved, as bits}},
   *    l: {place: the same, for days solved when they were worth less, or nothing},
   *    f: 1 when the player chooses the number first,
   *    x: the other puzzle being played: a previous day's or a practice one, as in p, with w: its place, and d: "" for one that isn't a day's}
   *  A place is "free", or "c<challenge id>" on the Edugame Hub games page. */
  var PLACES = 5, MONTHS = 2;

  function object(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
  function clean(saved) {
    var s = object(saved) && saved.v === 1 ? saved : { v: 1 };
    ["p", "s", "m", "l"].forEach(function (k) { if (!object(s[k])) s[k] = {}; });
    if (!object(s.x) || String(s.x.g).length !== 81 || String(s.x.n).length !== 81) delete s.x;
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
  function has(months, key) { return !!((object(months) ? num(months[key.slice(0, 7)]) : 0) & (1 << (+key.slice(8) - 1))); }
  function mark(all, place, key) {
    var months = object(all[place]) ? all[place] : (all[place] = {}), month = key.slice(0, 7);
    months[month] = num(months[month]) | (1 << (+key.slice(8) - 1));
    Object.keys(months).sort().slice(0, -MONTHS).forEach(function (old) { delete months[old]; });
  }
  function solvedOn(save, place, key) { return has(save.m[place], key); }
  function solvedLater(save, place, key) { return has(save.l[place], key); }

  /** Whether a day's puzzle still gives points: it's recent enough, and not solved yet. */
  function counts(save, place, key, today) {
    return key <= today && points(key, today) > 0 && !solvedOn(save, place, key) && !solvedLater(save, place, key);
  }

  /** A day's puzzle solved: its points and its day go into the results. Returns the points. */
  function addSolved(save, place, key, hints, today) {
    var st = stats(save, place), got = points(key, today || key, hints);
    save.s[place] = [st.solved + 1, st.points + got, Math.max(st.last, dayNumber(key)), st.alone + (hints ? 0 : 1)];
    mark(late(key, today || key) ? save.l : save.m, place, key);
    prune(save);
    return got;
  }
  /** A previous day's puzzle solved when it's worth nothing: only the calendar shows it. */
  function addLater(save, place, key) { if (!solvedOn(save, place, key)) mark(save.l, place, key); prune(save); }

  /** Keep the places played most lately, so the save stays small. */
  function prune(save) {
    function last(k) { return Math.max(save.p[k] ? dayNumber(save.p[k].d) : -1, stats(save, k).last); }
    Object.keys(save.p).concat(Object.keys(save.s), Object.keys(save.l)).filter(function (k, i, all) { return all.indexOf(k) === i; })
      .sort(function (a, b) { return last(b) - last(a); }).slice(PLACES)
      .forEach(function (k) { delete save.p[k]; delete save.s[k]; delete save.m[k]; delete save.l[k]; });
  }

  /** Notes take the most room. If the save gets near SCORM's limit, the notes of puzzles that aren't being played go first. */
  var ROOM = 3500;
  function fit(save, playing) {
    var others = Object.keys(save.p).map(function (k) { return save.p[k]; }).concat(save.x || [])
      .filter(function (r) { return r !== playing && (r.c || r.k); }).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    while (others.length && JSON.stringify(save).length > ROOM) { var r = others.shift(); r.c = r.k = ""; }
  }

  /** The month of a day, for the calendar: {blanks: empty places before the 1st (weeks start on Monday), days: [{key, day, solved, later}]}. */
  function month(save, place, key) {
    var p = key.split("-"), days = new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(), out = [];
    for (var d = 1; d <= days; d++) {
      var k = key.slice(0, 8) + pad(d);
      out.push({ key: k, day: d, solved: solvedOn(save, place, k), later: solvedLater(save, place, k) });
    }
    return { blanks: weekday(key.slice(0, 8) + "01"), days: out };
  }

  /** The first day of the month before a day's. */
  function monthBefore(key) { return new Date(utc(key.slice(0, 8) + "01") - 86400000).toISOString().slice(0, 8) + "01"; }

  return {
    hash: hash, dateKey: dateKey, dayNumber: dayNumber, weekday: weekday, WEEK: WEEK, levelOn: levelOn, puzzleOn: puzzleOn,
    MOST: MOST, points: points, counts: counts, clean: clean, packNotes: packNotes, unpackNotes: unpackNotes, stats: stats,
    anyPuzzle: anyPuzzle, solvedOn: solvedOn, solvedLater: solvedLater, addSolved: addSolved, addLater: addLater, prune: prune, fit: fit,
    month: month, monthBefore: monthBefore
  };
});
