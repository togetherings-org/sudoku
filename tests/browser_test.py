"""Plays Arc Sudoku in Edugame Kit's test page, in Chromium, the way Kolibri Learn runs it.

    python3 tests/browser_test.py [--screenshots OUT] [--chromium PATH]

Needs Edugame Kit and Playwright for Python. It checks that:
  * a puzzle can be played with the keyboard alone: numbers, notes, erase, undo, and the arrows;
  * clashing numbers are marked, and a wrong one only when a hint is asked for;
  * hints explain every step to the end, and the points, the save, and the status are right;
  * coming back shows the puzzle as it was, and a solved one as solved;
  * practice (new puzzles, and previous days') has no points, and one being played is kept;
  * How to play keeps the keyboard, French works, and the page shows no errors.
How each screen looks and fits is checked by tests/screens.py.
"""
import argparse
import os

from edugame import testing
from playwright.sync_api import sync_playwright

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "game")
ID = "org.togetherings.sudoku"
ANSWER = """() => { const c = [...document.querySelectorAll('.cell')].map(e => e.classList.contains('given') ? +e.textContent : 0);
  return [c, Sudoku.solution(Sudoku.board({size: 9, box: [3, 3], givens: Sudoku.text(c)}))]; }"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots")
    parser.add_argument("--chromium")
    args = parser.parse_args()
    server, base = testing.serve(GAME)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, args=["--no-sandbox"] if args.chromium else [])
        context = browser.new_context(viewport={"width": 1100, "height": 900})
        errors = testing.watch(context)
        page = context.new_page()

        def ready():
            frame.wait_for_function("() => !document.getElementById('play').disabled")

        def cell(i):
            return frame.evaluate("i => document.querySelectorAll('.cell')[i].firstChild ? document.querySelectorAll('.cell')[i].innerText.replace(/\\s+/g, '') : ''", i)

        def has(i, name):
            return frame.evaluate("([i, n]) => document.querySelectorAll('.cell')[i].classList.contains(n)", [i, name])

        frame = testing.open_game(page, base, lang="en")
        ready()
        assert frame.inner_text("#st-solved") == "0"
        frame.click("#play")
        given, answer = frame.evaluate(ANSWER)
        empty = [i for i, v in enumerate(given) if not v]
        first = empty[0]
        assert frame.evaluate("() => document.activeElement.dataset.i") == str(first), "the first empty cell has the keyboard"

        # Notes, a number, erase, and undo, with the keyboard
        for key in "n12":
            page.keyboard.press(key)
        assert cell(first) == "12", cell(first)
        page.keyboard.press("n")
        page.keyboard.press(str(answer[first]))
        assert cell(first) == str(answer[first])
        page.keyboard.press("Backspace")
        assert cell(first) == ""
        page.keyboard.press("u")
        assert cell(first) == str(answer[first])
        page.keyboard.press("ArrowRight")
        page.keyboard.press("ArrowLeft")
        assert frame.evaluate("() => document.activeElement.dataset.i") == str(first)
        assert "Row %d, column %d: %d" % (first // 9 + 1, first % 9 + 1, answer[first]) == frame.evaluate("() => document.activeElement.getAttribute('aria-label')")

        # A given can't be changed
        fixed = next(i for i, v in enumerate(given) if v)
        frame.click(".cell >> nth=%d" % fixed)
        page.keyboard.press(str(given[fixed] % 9 + 1))
        assert cell(fixed) == str(given[fixed])

        # A clash is marked at once; a wrong number that doesn't clash, only by a hint
        spot = empty[1]
        row = [given[x] for x in range(spot // 9 * 9, spot // 9 * 9 + 9) if given[x]]
        frame.click(".cell >> nth=%d" % spot)
        page.keyboard.press(str(row[0]))
        assert has(spot, "bad")
        assert frame.inner_text("#worth") == "10 points"
        page.keyboard.press("h")
        assert frame.inner_text("#worth") == "9 points", "a hint takes a point away while playing"
        assert frame.inner_text("#message-title") == "Check this cell"
        frame.click("#message-do")
        assert cell(spot) == "" and not has(spot, "bad")

        # Leaving and coming back
        frame = testing.open_game(page, base, lang="en", fresh=False)
        ready()
        assert frame.inner_text("#play") == "Continue"
        frame.click("#play")
        assert cell(first) == str(answer[first]), "the number written before is still there"

        # How to play holds the keyboard, and lists the keys
        rows = testing.check_keys_list(page, where=frame)
        assert len(rows) >= 6, rows
        frame.click(".cell >> nth=%d" % spot)

        # Hints to the end: every one is right, and explained
        for _ in range(400):
            if frame.is_visible("#result"):
                break
            page.keyboard.press("h")
            text = frame.inner_text("#message-text")
            assert text and "{" not in text and "h." not in text, text
            while frame.is_visible("#message-do") and frame.inner_text("#message-do") == "Next step":
                frame.click("#message-do")
            frame.click("#message-do")
        assert frame.inner_text("#result-points") == "You got 5 points. That makes 5 points in all."
        page.wait_for_timeout(300)
        cmi, record = testing.saved(page, ID)
        assert record["main"][0] == 5 and record["main"][1] == 1, record
        assert cmi.get("cmi.core.lesson_status") == "passed", cmi
        assert not cmi.get("cmi.core.score.raw"), "Kolibri gets no score"
        assert len(cmi["cmi.suspend_data"]) < 1200, len(cmi["cmi.suspend_data"])
        page.keyboard.press("Enter")
        assert frame.inner_text("#st-solved") == "1" and frame.inner_text("#play") == "See the board"

        frame = testing.open_game(page, base, lang="en", fresh=False)
        ready()
        assert frame.inner_text("#st-points") == "5"
        frame.click("#play")
        assert frame.is_visible("#result"), "a solved puzzle opens as solved"
        frame.click("#done")

        # Practice, once today's is solved: a new puzzle, then a previous day's, with no points for either
        def solve():
            given, answer = frame.evaluate(ANSWER)
            for i, v in enumerate(given):
                if not v:
                    frame.click(".cell >> nth=%d" % i)
                    page.keyboard.press(str(answer[i]))
            assert frame.is_visible("#result") and frame.inner_text("#result-points") == "Practice doesn't count for points."

        frame.click("#practice-levels button >> nth=0")
        assert frame.inner_text("#game-name") == "Practice" and frame.inner_text("#game-level") == "Easy" and frame.inner_text("#worth") == ""
        solve()
        before = frame.evaluate(ANSWER)[0]
        frame.click("#another")
        assert frame.evaluate(ANSWER)[0] != before and not frame.is_visible("#result"), "another puzzle, not solved yet"
        page.keyboard.press("h")
        while frame.inner_text("#message-do") == "Next step":
            frame.click("#message-do")
        frame.click("#message-do")

        # Coming back: the puzzle being played is kept until the learner says to leave it
        frame = testing.open_game(page, base, lang="en", fresh=False)
        ready()
        assert frame.inner_text("#practice-text").startswith("You have a puzzle to finish: Easy, ")
        frame.click("#month-before")
        assert frame.locator("#month button").count() >= 28 and frame.is_disabled("#month-before")
        frame.click("#month button >> nth=2")
        assert frame.locator("#practice-levels button").all_inner_texts() == ["Continue", "Start a new one"]
        frame.click("#practice-levels button >> nth=1")
        assert frame.inner_text("#worth") == "Practice"
        solve()
        assert not frame.is_visible("#another")
        frame.click("#done")
        assert frame.inner_text("#st-points") == "5" and frame.inner_text("#st-solved") == "1", "practice has no points"
        assert "solved later" in frame.get_attribute("#month button >> nth=2", "aria-label")
        page.wait_for_timeout(300)
        assert testing.saved(page, ID)[1]["main"][:2] == record["main"][:2], "practice isn't sent as a score"

        # French, by itself
        frame = testing.open_game(page, base, lang="fr")
        ready()
        assert frame.inner_text("#play") == "Jouer la grille du jour"
        frame.click("#play")
        page.keyboard.press("h")
        assert frame.inner_text("#message-text")
        assert testing.fits(frame)
        if args.screenshots:
            os.makedirs(args.screenshots, exist_ok=True)
            page.screenshot(path=os.path.join(args.screenshots, "test-page-fr.png"))
        browser.close()
    server.shutdown()
    assert not errors, errors
    print("Arc Sudoku plays from start to finish on the kit's test page.")


if __name__ == "__main__":
    main()
