/* For a copy of the built game that people try before there's a release (tests/try.py): sample results, and buttons for the
 * themes. Never in the game's folder or its zip. */
(function () {
  "use strict";
  var E = window.EduGame, D = window.SudokuDaily, today = new Date(), ready = E.ready.bind(E);
  function at(key) { try { return localStorage.getItem("try:" + key); } catch (e) { return null; } }
  function put(key, v) { try { localStorage.setItem("try:" + key, v); } catch (e) { /* no storage here */ } }
  var save = null;
  try { save = JSON.parse(at("lumenoku")); } catch (e) { /* start again */ }
  if (!save) {
    save = D.clean(null);
    [1, 2, 3, 5, 6, 8, 9, 10, 12, 13, 15, 16, 17, 18, 19, 22, 23, 25, 26].forEach(function (d, i) {
      if (d < today.getDate()) D.addSolved(save, "free", D.dateKey(new Date(today.getFullYear(), today.getMonth(), d)), i % 4 === 1 ? 2 : 0);
    });
  }
  E.ready = function () {
    return ready().then(function (info) {
      var out = {};
      for (var k in info) out[k] = info[k];
      out.save = save;
      out.settings = { puzzle_mode: "same" };
      E.setTheme(at("theme") || "dark");
      return out;
    });
  };
  E.save = function (s) { put("lumenoku", JSON.stringify(s)); return Promise.resolve(true); };
  document.addEventListener("DOMContentLoaded", function () {
    var bar = document.createElement("div");
    bar.id = "try";
    bar.innerHTML = "<style>#try{grid-column:1/-1;justify-self:center;display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;justify-content:center;color:var(--eg-on-page)}" +
      "#try .eg-button{padding:.25rem .8rem;font-size:1rem}</style><span>Mockup, with sample results:</span>";
    [["dark", "Dark"], ["light", "Light"], ["", "Start again"]].forEach(function (x) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "eg-button";
      b.textContent = x[1];
      b.onclick = function () {
        if (x[0]) { put("theme", x[0]); return E.setTheme(x[0]); }
        E.save = function () { return Promise.resolve(true); };
        try { localStorage.removeItem("try:lumenoku"); } catch (e) { /* nothing kept */ }
        location.reload();
      };
      bar.appendChild(b);
    });
    document.getElementById("home").appendChild(bar);
  });
})();
