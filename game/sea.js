/* The sea behind the game: a light on the reef for each daily puzzle solved. The pictures and the lights' places are made by
 * tools/sea.py; the water, the reef, and the animals are in style.css. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg", COLOURS = ["#5ff6ff", "#6dffc9", "#5ff6ff", "#8fb4ff", "#5ff6ff", "#c79bff"];
  var box = document.getElementById("lights"), tall = window.matchMedia("(max-aspect-ratio: 1/1)"), shown = 0;

  function draw(from) {
    var reef = window.SudokuLights[tall.matches ? "tall" : "wide"];
    box.setAttribute("viewBox", "0 0 " + reef.size.join(" "));
    box.setAttribute("preserveAspectRatio", "xMidYMax slice");         // as the picture's: cover, center bottom
    box.innerHTML = "<defs>" + COLOURS.map(function (c, i) {
      return "<radialGradient id='light" + i + "'><stop stop-color='#fff'/><stop offset='.055' stop-color='#f2ffff'/><stop offset='.075' stop-color='" + c +
        "' stop-opacity='.9'/><stop offset='.2' stop-color='" + c + "' stop-opacity='.42'/><stop offset='.48' stop-color='" + c +
        "' stop-opacity='.12'/><stop offset='1' stop-color='" + c + "' stop-opacity='0'/></radialGradient>";
    }).join("") + "</defs>";
    reef.at.slice(0, shown).forEach(function (at, i) {
      var c = document.createElementNS(NS, "circle");
      c.setAttribute("cx", at[0]);
      c.setAttribute("cy", at[1]);
      c.setAttribute("r", [82, 64, 98][i % 3]);
      c.setAttribute("fill", "url(#light" + i % COLOURS.length + ")");
      if (i >= from) c.setAttribute("class", "new");
      else c.style.animationDelay = -(i * 1.7 % 6) + "s";
      box.appendChild(c);
    });
  }

  /** Light up one for each puzzle solved. One more than before comes on slowly. */
  function light(solved) {
    var before = shown;
    if (solved === shown) return;
    shown = solved;
    draw(before && solved === before + 1 ? before : solved);
  }
  (tall.addEventListener ? function (f) { tall.addEventListener("change", f); } : function (f) { tall.addListener(f); })(function () { draw(shown); });
  window.SudokuSea = { light: light };
})();
