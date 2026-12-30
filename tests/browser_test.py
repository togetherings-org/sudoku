"""Plays Lumenoku in Edugame Kit's test page, in Chromium, the way Kolibri Learn runs it.

    python3 tests/browser_test.py [--screenshots OUT] [--chromium PATH]

Needs Edugame Kit and Playwright for Python. It checks that:
  * a puzzle can be played with the keyboard alone: numbers, notes, erase, undo, and the arrows;
  * choosing the number first, and filling in the notes, work and can be undone;
  * clashing numbers are marked, and a wrong one only when a hint is asked for;
  * hints explain every step to the end, and the points, the save, and the status are right;
  * coming back shows the puzzle as it was, and a solved one as solved;
  * previous days' puzzles give the right points, once each, practice gives none, and one being played is kept;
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
        assert cell(first) == "12" and frame.query_selector(".cell .corner"), cell(first)
        for key in "c34":
            page.keyboard.press(key)
        assert frame.evaluate("() => document.querySelector('.cell .center').textContent") == "34"
        assert "corner notes 1 2, center notes 3 4" in frame.evaluate("() => document.activeElement.getAttribute('aria-label')")
        for key in "1u":                      # the same number can be both; undo takes back one note
            page.keyboard.press(key)
        assert cell(first) == "1234", cell(first)
        page.keyboard.press("c")
        assert frame.get_attribute("#modes [data-m=number]", "aria-pressed") == "true"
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

        # Choosing a cell with a number lights up that number's notes
        given_at = next(i for i, v in enumerate(given) if v)
        note_at = next(i for i in empty if i != first and i // 9 != given_at // 9 and i % 9 != given_at % 9)
        frame.click(".cell >> nth=%d" % note_at)
        for key in ("n", str(given[given_at]), "c", str(given[given_at]), "c"):
            page.keyboard.press(key)
        frame.click(".cell >> nth=%d" % given_at)
        assert frame.locator(".cell .lit").count() == 2 and frame.locator(".cell .lit").first.inner_text() == str(given[given_at])
        frame.click(".cell >> nth=%d" % note_at)
        page.keyboard.press("Backspace")

        # Fill notes: center notes in every empty cell, and Undo takes them all back
        page.keyboard.press("a")
        assert frame.locator(".cell .center").count() == len(empty) - 1
        assert str(answer[note_at]) in cell(note_at) and str(given[given_at]) not in (cell(note_at) if given_at // 9 == note_at // 9 else "")
        frame.click("#undo")
        assert frame.locator(".cell .center").count() == 0

        # Number first: a number, then cells. A cell with a number gives that number instead, and nothing is written over
        page.keyboard.press("f")
        a, b = [i for i in empty if i != first][:2]
        number = answer[a]
        frame.click("#pad [data-v='%d']" % number)
        assert frame.get_attribute("#pad [data-v='%d']" % number, "aria-pressed") == "true"
        frame.click(".cell >> nth=%d" % a)
        assert cell(a) == str(number)
        frame.click(".cell >> nth=%d" % a)
        assert cell(a) == "", "the same number again takes it out"
        frame.click(".cell >> nth=%d" % given_at)
        assert cell(given_at) == str(given[given_at]) and frame.get_attribute("#pad [data-v='%d']" % given[given_at], "aria-pressed") == "true"
        frame.click(".cell >> nth=%d" % first)
        assert cell(first) == str(answer[first]), "a number there isn't written over"
        page.keyboard.press("n")
        page.keyboard.press(str(number))
        frame.click(".cell >> nth=%d" % b)
        page.keyboard.press("Enter")
        page.keyboard.press("Enter")
        assert frame.locator(".cell .corner").count() == 1 and cell(b) == str(number)
        for key in "nuuuf":
            page.keyboard.press(key)
        assert cell(b) == "" and frame.get_attribute("#first", "aria-pressed") == "false"

        # A given can't be changed
        fixed = next(i for i, v in enumerate(given) if v)
        frame.click(".cell >> nth=%d" % fixed)
        page.keyboard.press(str(given[fixed] % 9 + 1))
        assert cell(fixed) == str(given[fixed])

        # A clash is marked at once; a wrong number that doesn't clash, only by a hint
        spot = next(i for i in empty[1:] if any(given[i // 9 * 9:i // 9 * 9 + 9]))      # in a row with a given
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
        assert frame.inner_text("#worth") == "" and frame.inner_text("#result-points") == "You got 0 points. That makes 0 points in all."
        page.wait_for_timeout(300)
        cmi, record = testing.saved(page, ID)
        assert record["main"][0] == 0 and record["main"][1] == 1, record
        assert cmi.get("cmi.core.lesson_status") == "passed", cmi
        assert not cmi.get("cmi.core.score.raw"), "Kolibri gets no score"
        assert len(cmi["cmi.suspend_data"]) < 1200, len(cmi["cmi.suspend_data"])
        page.keyboard.press("Enter")
        assert frame.inner_text("#st-solved") == "1" and frame.inner_text("#play") == "See the board"

        frame = testing.open_game(page, base, lang="en", fresh=False)
        ready()
        assert frame.inner_text("#st-points") == "0"
        frame.click("#play")
        assert frame.is_visible("#result"), "a solved puzzle opens as solved"
        frame.click("#done")

        # Once today's is solved: practice, and previous days
        def solve(result):
            given, answer = frame.evaluate(ANSWER)
            for i, v in enumerate(given):
                if not v:
                    frame.click(".cell >> nth=%d" % i)
                    page.keyboard.press(str(answer[i]))
            assert frame.is_visible("#result") and frame.inner_text("#result-points") == result, frame.inner_text("#result-points")

        def ago(days):
            """Chooses a previous day in the calendar, by its label; returns the label's end."""
            label = frame.evaluate("n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }); }", days)
            day = frame.locator("#month button[aria-label^='%s']" % label)
            if not day.count():
                frame.click("#month-before" if frame.is_enabled("#month-before") else "#month-after")
            text = day.get_attribute("aria-label")
            day.click()
            return text[len(label) + 2:]

        nothing = "This puzzle doesn't count for points."
        frame.click("#practice-levels button >> nth=0")
        assert frame.inner_text("#game-name") == "Practice" and frame.inner_text("#game-level") == "Easy" and frame.inner_text("#worth") == ""
        solve(nothing)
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
        assert frame.inner_text("#kept-text").startswith("Easy, ") and not frame.is_visible("#kept-replace")
        assert ago(2) == "not solved, 10 points"
        frame.click("#kept-replace")
        assert frame.inner_text("#worth") == "10 points" and frame.inner_text("#game-level") == "Medium"
        solve("You got 10 points. That makes 10 points in all.")
        assert not frame.is_visible("#another")
        frame.click("#done")
        assert ago(4) == "not solved, 8 points"
        page.keyboard.press("h")
        assert frame.inner_text("#worth") == "7 points"
        solve("You got 7 points. That makes 17 points in all.")
        frame.click("#done")
        assert frame.inner_text("#st-points") == "17" and frame.inner_text("#st-solved") == "3"
        page.wait_for_timeout(300)
        record = testing.saved(page, ID)[1]
        assert record["main"][:2] == [17, 3], record
        for days, label in ((4, "solved later"), (12, "not solved")):       # solved before, and too old: no points
            assert ago(days) == label, days
            assert frame.inner_text("#worth") == "0 points"
            solve(nothing)
            frame.click("#done")
        page.wait_for_timeout(300)
        assert testing.saved(page, ID)[1]["main"][:2] == record["main"][:2], "practice isn't sent as a score"

        # A puzzle left unfinished on an earlier day is kept apart, and today's can be played
        frame.evaluate("""() => { const D = SudokuDaily, s = D.clean(null), d = new Date(); d.setDate(d.getDate() - 1);
          s.p.free = { d: D.dateKey(d), l: 2, g: '.'.repeat(81), n: '1' + '.'.repeat(80), c: '', h: 0, r: 0, p: 0 }; EduGame.on('leave', () => EduGame.save(s)); return EduGame.save(s); }""")
        frame = testing.open_game(page, base, lang="en", fresh=False)
        ready()
        assert frame.inner_text("#kept-text").endswith(", 80 cells left") and frame.inner_text("#play") == "Play today's puzzle"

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
    print("Lumenoku plays from start to finish on the kit's test page.")


if __name__ == "__main__":
    main()
