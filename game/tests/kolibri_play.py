"""
Play steps for `edugame kolibri-test` and the games page test (never in the game's zip).
In Kolibri, the learner writes one number of today's puzzle and leaves; coming back, the number is still there.
On the Edugame Hub games page, they solve it, so it's on the scoreboard; coming back, it's solved.
"""

OPEN = "document.querySelectorAll('.cell').length === 81"
# The puzzle's empty cells and their numbers: "0:5,3:7,..."
ANSWER = """(() => { const c = [...document.querySelectorAll('.cell')].map(e => e.classList.contains('given') ? +e.textContent : 0);
  const full = Sudoku.solution(Sudoku.board({size: 9, box: [3, 3], givens: Sudoku.text(c)}));
  return c.map((v, i) => v ? '' : i + ':' + full[i]).filter(Boolean).join(); })()"""


def first_visit(game):
    game.check(game.wait_for("!document.getElementById('play').disabled"), "the home screen is ready")
    game.click("#play")
    game.check(game.wait_for(OPEN), "today's puzzle opened")
    game.data["solved"] = game.where == "games-page"
    numbers = [x.split(":") for x in game.js(ANSWER).split(",")]
    game.data["first"] = numbers[0]
    for cell, number in numbers if game.data["solved"] else numbers[:1]:
        game.click(".cell[data-i='%s']" % cell)
        game.click("#pad [data-v='%s']" % number)
    if game.data["solved"]:
        game.check(game.wait_for("!document.getElementById('result').hidden"), "solved the puzzle")
    else:
        game.check(game.wait_for("document.querySelector(\".cell[data-i='%s']\").textContent === '%s'" % tuple(numbers[0])), "wrote a number")
    game.expect_complete = game.data["solved"]      # only a solved puzzle counts as done


def came_back(game):
    game.check(game.wait_for("!document.getElementById('play').disabled"), "the home screen is ready")
    if game.data["solved"]:
        game.check(game.text("#st-solved") == "1", "came back to one puzzle solved")
        return
    game.click("#play")
    game.check(game.wait_for(OPEN), "the puzzle opened again")
    cell, number = game.data["first"]
    game.check(game.js("document.querySelector(\".cell[data-i='%s']\").textContent" % cell) == number,
               "the number written before leaving is still there")
