/* Sudoku: a puzzle a day. Made with Edugame Kit: edugame.js saves and scores the same way wherever the game is played.
 * The rules, solver, and hints are in sudoku.js; the daily puzzle, its points, and the save in daily.js. */
(function () {
  "use strict";
  var E = window.EduGame, S = window.Sudoku, D = window.SudokuDaily;
  var $ = function (id) { return document.getElementById(id); };
  var t = function (key, vars) { return E.t(key, vars); };

  var app = { info: null, puzzles: null, save: D.clean(null), place: "free", who: "", settings: {}, today: D.dateKey(new Date()),
    from: "",        // the day the coach's challenge opened
    before: false,   // the calendar shows the month before
    wanted: null };  // the puzzle to start, once the learner says to leave the one being played
  var game = null;   // the puzzle being played
  var cells = [];    // its cells on the page

  // ---------------------------------------------------------------- words

  function dateText(key, how) {
    var p = key.split("-");
    try { return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(E.language(), how || { weekday: "long", day: "numeric", month: "long" }); }
    catch (e) { return key; }
  }
  /** "2, 5, and 8" the plain way: "2 and 5", "2, 5 and 8" */
  function list(numbers) {
    return numbers.slice(1).reduce(function (a, n, i) {
      return t(i === numbers.length - 2 ? "and" : "comma", { a: a, b: n });
    }, String(numbers[0]));
  }
  function showLevel(el, level) {
    el.textContent = t("level." + level);
    for (var i = 1; i <= 3; i++) {
      var pip = document.createElement("i");
      if (i <= level) pip.className = "on";
      el.appendChild(pip);
    }
  }

  function persist() {
    return E.save(JSON.parse(JSON.stringify(app.save))).catch(function (err) { console.warn("Sudoku couldn't save:", err && err.message); });
  }

  // ---------------------------------------------------------------- home

  /** A day's puzzle left unfinished goes with the other puzzles, so today's can always be played. */
  function tidy() {
    var rec = app.save.p[app.place], x = kept();
    if (!rec || rec.r || rec.d >= app.today || (rec.n !== rec.g && x)) return;
    delete app.save.p[app.place];
    if (rec.n !== rec.g) { rec.w = app.place; app.save.x = rec; }
  }

  function renderHome() {
    tidy();
    var rec = app.save.p[app.place], st = D.stats(app.save, app.place), done = D.solvedOn(app.save, app.place, app.today);
    var going = rec && !rec.r && rec.n !== rec.g;
    var date = going ? rec.d : app.today;
    $("home-date").textContent = dateText(date);
    showLevel($("home-level"), going ? rec.l : D.levelOn(date, app.settings.level));
    $("home-text").textContent = done && !going ? t("home.solved", { points: t("points", { n: rec && rec.r ? rec.p : D.MOST }) })
      : going ? t("home.going", { n: rec.n.split(".").length - 1 }) : t("home.new");
    $("play").textContent = t(done && !going ? "look" : going ? "continue" : "play");
    $("play").classList.toggle("eg-next", !done || !!going);
    $("play").disabled = !app.puzzles || (done && !going && !(rec && rec.d === app.today));
    $("st-points").textContent = E.number(st.points);
    $("st-solved").textContent = E.number(st.solved);
    $("st-alone").textContent = E.number(st.alone);

    renderMonth();
    renderKept();
    renderPractice();
    window.SudokuSea.light(st.solved);
    $("leave").hidden = !(app.info && app.info.canExit);
    loadScores();
  }

  /** The calendar. A previous day is a button that opens its puzzle, if it still gives points or practice is allowed. */
  function renderMonth() {
    var shown = app.before ? D.monthBefore(app.today) : app.today, month = D.month(app.save, app.place, shown), box = $("month");
    $("month-name").textContent = dateText(shown, { month: "long", year: "numeric" });
    $("month-before").disabled = app.before;
    $("month-after").disabled = !app.before;
    $("month-before").hidden = $("month-after").hidden = !practicing();
    box.textContent = "";
    month.days.forEach(function (d, i) {
      var li = document.createElement("li");
      var text = d.key > app.today ? dateText(d.key) : t(d.solved ? "day.solved" : d.later ? "day.later" : "day.not", { date: dateText(d.key) }), on = li;
      if (counts(d.key)) text += ", " + t("points", { n: D.points(d.key, app.today) });
      if (d.key <= app.today && (practicing() || counts(d.key) || d.key === app.today)) {
        on = document.createElement("button");
        on.type = "button";
        on.disabled = !app.puzzles;
        on.onclick = function () { choosePuzzle({ d: d.key }); };
        li.appendChild(on);
      }
      on.textContent = d.day;
      on.setAttribute("aria-label", text);
      if (!i) li.style.gridColumnStart = month.blanks + 1;
      li.className = (d.solved ? "solved " : d.later ? "solved-later " : "") + (d.key === app.today ? "now " : "") + (d.key > app.today ? "later" : "");
      box.appendChild(li);
    });
  }

  // ---------------------------------------------------------------- other puzzles: previous days', and practice

  function practicing() { return app.settings.practice !== false; }
  /** A day's puzzle gives points while it's recent, and in a challenge only from the day it opened. */
  function counts(key) { return !!key && key >= app.from && D.counts(app.save, app.place, key, app.today); }
  /** The other puzzle being played here, if one is. */
  function kept() { var x = app.save.x; return x && x.w === app.place && !x.r && x.n !== x.g ? x : null; }
  function shortDate(key) { return dateText(key, { day: "numeric", month: "long" }); }

  function renderKept() {
    var x = kept(), wanted = app.wanted;
    $("kept").hidden = !x;
    if (!x) return;
    $("kept-text").textContent = t("kept.text", { name: x.d ? shortDate(x.d) : t("level." + x.l), left: t("left", { n: x.n.split(".").length - 1 }) });
    $("kept-continue").disabled = !app.puzzles;
    $("kept-continue").onclick = function () { app.wanted = null; play(x); };
    $("kept-replace").hidden = !wanted;             // another puzzle is chosen while this one is being played
    $("kept-replace").onclick = function () { begin(wanted); };
    if (!wanted) return;
    $("kept").scrollIntoView({ block: "nearest" });
    $("kept-continue").focus({ preventScroll: true });
  }
  function renderPractice() {
    $("practice").hidden = !practicing();
    Array.prototype.forEach.call($("practice-levels").children, function (b) {
      b.textContent = t("level." + b.dataset.l);
      b.disabled = !app.puzzles;
    });
  }

  /** what: {d: a day} or {l: a level}. A puzzle being played is only left when the learner says so. */
  function choosePuzzle(what) {
    var x = kept(), daily = app.save.p[app.place];
    if (what.d && (what.d === app.today || (daily && !daily.r && daily.d === what.d))) return start();
    if (x && what.d && x.d === what.d) return play(x);
    if (x) { app.wanted = what; return renderKept(); }
    begin(what);
  }
  /** A new puzzle: a previous day's, or one of a level. */
  function begin(what) {
    app.wanted = null;
    var p = what.d ? puzzleOn(what.d) : D.anyPuzzle(app.puzzles, what.l);
    play({ w: app.place, d: what.d || "", l: p.level, g: p.givens, n: p.givens, c: "", h: 0, r: 0, p: 0 });
  }
  function play(rec) {
    problem("");
    (counts(rec.d) ? attempt() : Promise.resolve()).then(function () {
      app.save.x = rec;
      persist();
      open(rec);
    }).catch(function (err) { problem(err.message); });
  }

  /** The scoreboard, on the Edugame Hub games page only. */
  function loadScores() {
    E.scoreboard({}).then(function (data) {
      var rows = (data && data.rows) || [], body = $("scores").querySelector("tbody");
      body.textContent = "";
      rows.slice(0, 10).forEach(function (r) {
        var tr = document.createElement("tr");
        if (r.me) tr.className = "me";
        [r.rank, r.me ? t("you", { name: r.name }) : r.name, E.number(r.values && r.values.score !== undefined ? r.values.score : r.score)].forEach(function (v) {
          var td = document.createElement("td");
          td.textContent = v;
          tr.appendChild(td);
        });
        body.appendChild(tr);
      });
      $("board-wrap").hidden = !rows.length;
    }).catch(function () { $("board-wrap").hidden = true; });
  }

  function screen(name) {
    $("home").hidden = name !== "home";
    $("game").hidden = name !== "game";
    document.body.classList.toggle("playing", name === "game");
    E.setBack(name === "game" ? { label: "back", run: goHome } : null);
    window.scrollTo(0, 0);
  }
  function goHome() { game = null; app.wanted = null; renderHome(); screen("home"); $("play").focus(); }
  function problem(text) { $("error").textContent = text || ""; $("error").hidden = !text; }

  // ---------------------------------------------------------------- a puzzle

  function puzzleOn(key) {
    return D.puzzleOn(app.puzzles, key, app.place, app.settings.puzzle_mode === "same" ? "" : app.who, app.settings.level);
  }

  /** A round that gives points begins. On the Edugame Hub games page the server's clock then says which day it is (its attempt may
   *  have begun earlier: elapsed is the seconds since); elsewhere the device's does. */
  function attempt() {
    return E.start({ resume: true }).then(function (res) {
      var at = res && res.attempt && res.attempt.started_at;
      app.today = D.dateKey(at ? new Date(new Date(at).getTime() + (res.elapsed || 0) * 1000) : new Date());
    });
  }

  function start() {
    var rec = app.save.p[app.place];
    problem("");
    if (rec && rec.r && rec.d === app.today) return open(rec);         // look at the solved board again
    attempt().then(function () {
      tidy();
      rec = app.save.p[app.place];
      if (!rec || rec.r) {
        var date = app.today;
        if (D.solvedOn(app.save, app.place, date)) {
          return E.abandon().then(function () { renderHome(); problem(t("already", { date: dateText(date) })); });
        }
        var p = puzzleOn(date);
        rec = app.save.p[app.place] = { d: date, l: p.level, g: p.givens, n: p.givens, c: "", h: 0, r: 0, p: 0 };
        persist();
      }
      open(rec);
    }).catch(function (err) { problem(err.message); });
  }

  function open(rec) {
    var board = S.board({ size: 9, box: [3, 3], givens: rec.g });
    game = {
      rec: rec, board: board, now: S.values(board, rec.n), answer: S.solution(board),
      notes: { corner: D.unpackNotes(rec.c, board.total), center: D.unpackNotes(rec.k, board.total) },
      mode: "number",            // what the keypad writes: a number, or a corner or center note
      held: 0,                   // with number first: the number that goes in the cells tapped next
      at: board.givens.indexOf(0), past: [], hint: null, over: !!rec.r, counts: counts(rec.d)
    };
    build();
    heading();
    $("game").classList.toggle("over", game.over);
    $("result").hidden = !game.over;
    screen("game");
    if (game.over) showResult(rec.p); else say("", t(app.save.f ? "first.start" : "start"));
    draw();
    focus();
  }

  function heading() {
    var rec = game.rec;
    $("game-name").textContent = !rec.d ? t("practice") : rec.d === app.today ? t("today") : shortDate(rec.d);
    $("game-level").textContent = t("level." + rec.l);
  }

  function build() {
    var box = $("board"), n = game.board.size, spec = game.board.spec;
    box.textContent = "";
    cells = game.now.map(function (v, i) {
      var r = Math.floor(i / n), c = i % n, el = document.createElement("div");
      el.className = "cell";
      el.setAttribute("role", "button");
      el.dataset.edges = ((c + 1) % spec.box[1] === 0 && c + 1 < n ? " right" : "") + ((r + 1) % spec.box[0] === 0 && r + 1 < n ? " bottom" : "") +
        (c + 1 === n ? " last" : "") + (r + 1 === n ? " end" : "");
      el.dataset.i = i;
      box.appendChild(el);
      return el;
    });
    var pad = $("pad");
    pad.textContent = "";
    for (var v = 1; v <= n; v++) {
      var b = document.createElement("button");
      b.type = "button";
      b.dataset.v = v;
      b.appendChild(document.createTextNode(v));
      b.appendChild(document.createElement("small"));
      pad.appendChild(b);
    }
  }

  /** A cell's small numbers. kind: "corner" and "center", the learner's own notes, or "marks", every number a hint says is left,
   *  each in its own place. same: the number being looked at, lit up here too. out: the ones the hint rules out. */
  function noteBox(kind, mask, same, out) {
    var box = document.createElement("span"), numbers = S.numbers(mask);
    box.className = kind;
    box.dataset.n = numbers.length;
    for (var k = 1; k <= game.board.size; k++) {
      if (!(mask & S.bit(k)) && kind !== "marks") continue;
      var m = document.createElement("span");
      if (mask & S.bit(k)) m.textContent = k;
      m.className = out & S.bit(k) ? "out" : k === same && mask & S.bit(k) ? "lit" : "";
      box.appendChild(m);
    }
    return box;
  }

  function draw() {
    var b = game.board, now = game.now, bad = S.broken(b, now), here = game.at, h = game.hint;
    var look = {}, held = app.save.f && game.held, near = held ? {} : b.sees[here], same = held || now[here], out = {}, marks = null;
    if (h) {                                   // show what the hint is about, not the cell chosen before it
      near = {};
      same = h.value;
      (h.unit || []).forEach(function (x) { near[x] = true; });
      h.cells.forEach(function (x) { look[x] = true; });
      if (h.cands) { marks = h.cands; (h.remove || []).forEach(function (x) { out[x.cell] = x.mask; }); }
    }
    cells.forEach(function (el, i) {
      var v = now[i], given = b.givens[i], what;
      el.className = "cell" + el.dataset.edges + (given ? " given" : "") + (game.over ? "" :
        (near[i] ? " near" : "") + (same && v === same ? " same" : "") + (look[i] ? " look" : "") + (bad[i] ? " bad" : "") +
        (i === here && (!h || look[i]) ? " here" : ""));
      el.tabIndex = i === here ? 0 : -1;
      el.textContent = v || "";
      var corner = game.notes.corner[i], center = game.notes.center[i];
      if (!v && marks && (look[i] || out[i])) el.appendChild(noteBox("marks", marks[i], same, out[i]));
      else if (!v) {
        if (corner) el.appendChild(noteBox("corner", corner, same));
        if (center) el.appendChild(noteBox("center", center, same));
      }
      what = v ? (bad[i] ? t("cell.clash", { n: v }) : given ? t("cell.given", { n: v }) : v)
        : [corner && t("cell.corner", { list: S.numbers(corner).join(" ") }), center && t("cell.center", { list: S.numbers(center).join(" ") })]
          .filter(Boolean).join(", ") || t("cell.empty");
      el.setAttribute("aria-label", t("cell", { r: Math.floor(i / b.size) + 1, c: i % b.size + 1, what: what }));
    });
    Array.prototype.forEach.call($("pad").children, function (btn) {
      var v = +btn.dataset.v, left = Math.max(0, b.size - now.filter(function (x) { return x === v; }).length);
      btn.lastChild.textContent = left || "✓";
      btn.classList.toggle("full", !left);
      if (app.save.f) btn.setAttribute("aria-pressed", String(v === held)); else btn.removeAttribute("aria-pressed");
      btn.setAttribute("aria-label", t("number_left", { v: v, n: left }));
    });
    $("keypad").dataset.mode = game.mode;
    Array.prototype.forEach.call($("modes").children, function (btn) { btn.setAttribute("aria-pressed", String(btn.dataset.m === game.mode)); });
    $("first").setAttribute("aria-pressed", String(!!app.save.f));
    // The points left, one less with each hint. The result says them once it's solved.
    $("worth").textContent = game.over || !game.rec.d ? "" : t("points", { n: game.counts ? D.points(game.rec.d, app.today, game.rec.h) : 0 });
    $("undo").disabled = !game.past.length;
    $("game").classList.toggle("hinting", !!h);
    return bad;
  }

  function focus() { if (!game.over) cells[game.at].focus({ preventScroll: true }); }

  /** The message beside the board, read out by screen readers. button: {label, run}. */
  function say(title, text, button) {
    $("message-title").textContent = title;
    $("message-title").hidden = !title;
    $("message-text").textContent = text;
    $("message-do").hidden = !button;
    $("message").classList.toggle("plain", !title);
    if (button) { $("message-do").textContent = button.label; $("message-do").onclick = button.run; }
    if (text) E.say((title ? title + ". " : "") + text);
  }

  function keep() {
    game.rec.n = S.text(game.now);
    game.rec.c = D.packNotes(game.notes.corner);
    game.rec.k = D.packNotes(game.notes.center);
    D.fit(app.save, game.rec);
    persist();
  }

  // ---------------------------------------------------------------- playing

  function choose(i) { game.at = i; draw(); focus(); }

  /** Changes the cell being played, unless it's one of the puzzle's own numbers. */
  function change(fn) { if (game && !game.board.givens[game.at]) edit(fn); }
  /** Any change to the board that Undo takes back. fn returns false when it changed nothing. */
  function edit(fn) {
    if (!game || game.over) return;
    var was = { now: game.now.slice(), notes: { corner: game.notes.corner.slice(), center: game.notes.center.slice() }, at: game.at };
    if (fn() === false) return;
    game.past.push(was);
    if (game.past.length > 200) game.past.shift();
    after();
  }

  function after() {
    game.hint = null;
    keep();
    var bad = Object.keys(draw()).map(Number), left = game.now.filter(function (v) { return !v; }).length;
    if (!left && !bad.length) return win();
    if (bad.length) {
      var v = game.now[bad.indexOf(game.at) >= 0 ? game.at : bad[0]];
      say("", left ? t("clash", { n: v }) : t("full"));
    } else say("", t("left", { n: left }));
  }

  function write(v) {
    var i = game && game.at;
    if (!game || game.over) return;
    if (game.mode !== "number") {
      return change(function () { if (game.now[i]) return false; game.notes[game.mode][i] ^= S.bit(v); });
    }
    change(function () {
      if (game.now[i] === v) { game.now[i] = 0; return; }
      game.now[i] = v;
      [game.notes.corner, game.notes.center].forEach(function (notes) {
        notes[i] = 0;
        game.board.peers[i].forEach(function (p) { notes[p] &= ~S.bit(v); });
      });
    });
  }
  /** A number from the keypad or the keyboard: written at once or, with number first, held for the cells tapped next. */
  function number(v) {
    if (!game || game.over) return;
    if (!app.save.f) return write(v);
    game.held = v;
    game.hint = null;
    say("", t("first.held", { n: v }));
    draw();
  }
  /** A cell is tapped. With number first, the number held goes in it (or, there already, comes out); a cell with another number
   *  gives that number to hold instead, so nothing is written over by accident. */
  function tap(i) {
    var v = game.now[i], hinted = !!game.hint;
    if (hinted) { game.hint = null; say("", t("left", { n: game.now.filter(function (x) { return !x; }).length })); }
    game.at = i;
    if (app.save.f && !hinted) {
      if (v && (game.board.givens[i] || v !== game.held || game.mode !== "number")) number(v);
      else if (game.held) write(game.held);
    }
    if (game && !game.over) choose(i);
  }
  function toggleFirst() {
    if (!game || game.over) return;
    if (app.save.f) delete app.save.f; else app.save.f = 1;
    game.held = 0;
    game.hint = null;
    persist();
    say("", t(app.save.f ? "first.start" : "start"));
    draw();
  }

  /** Center notes in every empty cell: each number that isn't in its row, column, or box yet. They replace the ones there. */
  function fillNotes() {
    edit(function () {
      var all = S.candidates(game.board, game.now);
      if (all.join() === game.notes.center.join()) return false;
      game.notes.center = all;
    });
    if (game && !game.over) say("", t("filled"));
  }
  function erase() {
    change(function () {
      var i = game.at, notes = game.notes;
      if (!game.now[i] && !notes.corner[i] && !notes.center[i]) return false;
      game.now[i] = notes.corner[i] = notes.center[i] = 0;
    });
  }
  function undo() {
    var was = game && !game.over && game.past.pop();
    if (!was) return;
    game.now = was.now; game.notes = was.notes; game.at = was.at;
    after();
    focus();
  }
  /** What the keypad writes from now on. The keys turn a kind of note on and off again. */
  function setMode(mode) { if (game && !game.over) { game.mode = mode; draw(); } }
  function toggle(mode) { if (game) setMode(game.mode === mode ? "number" : mode); }

  /** A hint: a wrong number first, and otherwise the next step a person could take, one part at a time. */
  function hint() {
    if (!game || game.over || game.hint) return;
    game.rec.h += 1;
    var wrong = -1;
    game.now.forEach(function (v, i) { if (v && v !== game.answer[i] && wrong < 0) wrong = i; });
    if (wrong >= 0) {
      game.at = wrong;
      game.hint = { cells: [wrong] };
      say(t("wrong.title"), t("wrong"), { label: t("wrong.do"), run: function () { erase(); focus(); } });
      keep();
      return draw();
    }
    var steps = S.hint(game.board, game.now), cands = S.candidates(game.board, game.now), k = 0;
    if (!steps) steps = [{ technique: "naked-single", place: { cell: game.now.indexOf(0) }, cells: [game.now.indexOf(0)] }];
    keep();
    (function show() {
      var s = steps[k], cell = s.place && s.place.cell, n = s.place ? game.answer[cell] : list(s.values);
      var words = { n: n, unit: s.unit ? t("unit." + s.unit.kind) : "" };
      game.hint = s.place ? { cells: [cell] } : { cells: s.cells, remove: s.remove, cands: cands.slice() };
      game.hint.unit = s.unit && s.unit.cells;
      game.hint.value = s.place ? n : s.values.length === 1 ? s.values[0] : 0;
      if (s.place) game.at = cell;
      say(t("t." + s.technique), t("h." + s.technique, words), s.place
        ? { label: t("write", { n: n }), run: function () { game.at = cell; game.mode = "number"; write(n); focus(); } }
        : { label: t("next"), run: function () { S.apply(game.board, game.now.slice(), cands, s); k += 1; show(); $("message-do").focus(); } });
      draw();
    })();
  }

  // ---------------------------------------------------------------- solved

  function win() {
    var rec = game.rec, key = rec.d;
    game.over = true;
    rec.r = 1;
    if (game.counts) rec.p = D.addSolved(app.save, app.place, key, rec.h, app.today);
    else if (key) D.addLater(app.save, app.place, key);
    if (rec === app.save.x) delete app.save.x;
    rec.c = rec.k = "";
    persist();
    draw();
    cells.forEach(function (el, i) {
      el.style.animationDelay = (Math.floor(i / 9) + i % 9) * 45 + "ms";
      el.classList.add("wave");
    });
    $("game").classList.add("over");
    $("result").hidden = false;
    showResult(rec.p);
    E.say(t("solved") + " " + $("result-points").textContent);
    $("done").focus({ preventScroll: true });
    if (!game.counts) return;
    $("result-standing").textContent = t("saving");
    E.finish({ score: rec.p }).then(function (res) {
      var st = res && res.platform && res.platform.standing;
      $("result-standing").textContent = st ? t("standing", { rank: st.rank, of: st.of }) : "";
    }).catch(function (err) { $("result-standing").textContent = t("not_sent", { error: err.message }); });
  }
  function showResult(points) {
    if (E.look) { $("result-badge").textContent = ""; $("result-badge").appendChild(E.look.badge(true)); }
    $("result-title").textContent = t("solved");
    $("another").hidden = !!game.rec.d;
    $("result-points").textContent = !game.rec.p && !game.counts ? t("practice.result") : t("solved.points", { points: t("points", { n: points }), total: t("points", { n: D.stats(app.save, app.place).points }) });
    $("result-standing").textContent = "";
  }

  // ---------------------------------------------------------------- events

  $("board").addEventListener("click", function (e) {
    var el = e.target.closest(".cell");
    if (!el || game.over) return;
    tap(+el.dataset.i);
  });
  $("pad").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) number(+b.dataset.v); });
  $("undo").onclick = undo;
  $("erase").onclick = erase;
  $("modes").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) setMode(b.dataset.m); });
  $("hint").onclick = hint;
  $("first").onclick = toggleFirst;
  $("fill").onclick = fillNotes;
  $("play").onclick = start;
  $("done").onclick = goHome;
  Array.prototype.forEach.call($("practice-levels").children, function (b) { b.onclick = function () { choosePuzzle({ l: +b.dataset.l }); }; });
  $("another").onclick = function () { begin({ l: game.rec.l }); };
  $("month-before").onclick = function () { app.before = true; renderMonth(); $("month-after").focus(); };
  $("month-after").onclick = function () { app.before = false; renderMonth(); $("month-before").focus(); };
  $("leave").onclick = function () { E.exit(); };

  function playing() { return !!game && !game.over && !$("game").hidden; }
  function move(d) {
    var n = game.board.size, r = Math.floor(game.at / n) + d[0], c = game.at % n + d[1];
    choose(((r + n) % n) * n + (c + n) % n);
  }
  document.addEventListener("keydown", function (e) {
    if (!playing() || E.panelOpen(e)) return;
    var arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); return undo(); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (arrows) { e.preventDefault(); return move(arrows); }
    // Numbers by the key's place too, so they work without Shift on a French keyboard
    var digit = /^[1-9]$/.test(e.key) ? +e.key : /^(Digit|Numpad)[1-9]$/.test(e.code || "") ? +e.code.slice(-1) : 0;
    if (digit) { e.preventDefault(); return number(digit); }
    if ((e.key === "Enter" || e.key === " ") && app.save.f && e.target.closest(".cell")) { e.preventDefault(); tap(game.at); }
  });
  E.addKeys({ id: "board", title: "keys.title", when: playing, keys: [
    { keys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"], does: "keys.arrows" },
    { keys: [], label: "keys.k_numbers", does: "keys.numbers" },
    { keys: ["n"], does: "keys.corner", run: function () { toggle("corner"); } },
    { keys: ["c"], does: "keys.center", run: function () { toggle("center"); } },
    { keys: ["a"], does: "keys.fill", run: fillNotes },
    { keys: ["f"], does: "keys.first", run: toggleFirst },
    { keys: ["Enter"], does: "keys.enter" },
    { keys: ["Backspace", "Delete"], does: "keys.erase", run: erase },
    { keys: ["u"], does: "keys.undo", run: undo },
    { keys: ["h"], does: "keys.hint", run: hint },
    { help: true }
  ] });

  E.on("timeup", function () { if (game) { game.over = true; goHome(); } });
  E.on("languagechange", function () {
    if (!$("home").hidden) return renderHome();
    if (!game) return;
    heading();
    game.hint = null;
    if (game.over) showResult(game.rec.p); else say("", t("left", { n: game.now.filter(function (v) { return !v; }).length }));
    draw();
  });
  E.on("leave", persist);

  E.ready().then(function (info) {
    app.info = info;
    app.save = D.clean(info.save);
    app.settings = info.settings || {};
    app.place = info.challenge && info.challenge.id != null ? "c" + info.challenge.id : "free";
    app.from = info.challenge && info.challenge.opens_at ? D.dateKey(new Date(info.challenge.opens_at)) : "";
    app.who = ((info.player && info.player.name) || "").trim().toLowerCase();
    renderHome();
    return E.load("puzzles/9.json");
  }).then(function (puzzles) {
    if (!puzzles || !puzzles.levels) throw new Error("The puzzles are missing.");
    app.puzzles = puzzles;
    renderHome();
  }).catch(function (err) { problem(err.message); });
})();
