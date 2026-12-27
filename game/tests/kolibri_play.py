"""
Play steps for `edugame kolibri-test` and the games page test (never in the game's zip): the learner starts today's puzzle, writes
one number and leaves; coming back, the number is still there.
"""

ANSWER = """(() => { const c = [...document.querySelectorAll('.cell')].map(e => e.classList.contains('given') ? +e.textContent : 0);
  const i = c.indexOf(0); return [i, Sudoku.solution(Sudoku.board({size: 9, box: [3, 3], givens: Sudoku.text(c)}))[i]].join(); })()"""


def first_visit(game):
    game.check(game.wait_for("!document.getElementById('play').disabled"), "the home screen is ready")
    game.click("#play")
    game.check(game.wait_for("document.querySelectorAll('.cell').length === 81"), "today's puzzle opened")
    cell, number = game.js(ANSWER).split(",")
    game.data["cell"], game.data["number"] = cell, number
    game.click(".cell[data-i='%s']" % cell)
    game.click("#pad [data-v='%s']" % number)
    game.check(game.wait_for("document.querySelector(\".cell[data-i='%s']\").textContent === '%s'" % (cell, number)), "wrote %s" % number)
    game.expect_complete = False      # only a solved puzzle counts as done


def came_back(game):
    game.check(game.wait_for("!document.getElementById('play').disabled"), "the home screen is ready")
    game.click("#play")
    game.check(game.wait_for("document.querySelectorAll('.cell').length === 81"), "the puzzle opened again")
    game.check(game.js("document.querySelector(\".cell[data-i='%s']\").textContent" % game.data["cell"]) == game.data["number"],
               "the number written before leaving is still there")
