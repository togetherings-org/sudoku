"""Opens every screen at every size, in both themes and languages, and fails if one doesn't fit or shows an error.

    python3 tests/screens.py                          every screen
    python3 tests/screens.py --screenshots OUT        and a picture of each (never put them in the repository)
    python3 tests/screens.py why-light-phone-en       only this one (or several): screen-theme-size-language

Needs Edugame Kit and Playwright for Python. --chromium PATH uses that browser instead of Playwright's own.
"""
import argparse
import functools
import glob
import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
import zipfile
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SCREENS = ("home", "start", "notes", "filled", "clash", "hint", "why", "solved", "practice", "leave", "practiced")
SIZES = {"computer": (1280, 720), "phone": (390, 780), "small": (360, 560), "side": (740, 360), "tablet": (768, 1024)}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    out, folder = tempfile.mkdtemp(), tempfile.mkdtemp()
    subprocess.run([sys.executable, "-m", "edugame", "build", os.path.join(HERE, "..", "game"), "-o", out], check=True, stdout=subprocess.DEVNULL)
    zipfile.ZipFile(glob.glob(out + "/*.zip")[0]).extractall(folder)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=folder))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return "http://127.0.0.1:%d/index.html" % server.server_address[1]


SAMPLE = """() => { const D = SudokuDaily, s = D.clean(null), today = new Date();
  [1,2,3,5,6,8,9,10,12,13,15,16,17,18,19,22,23,25,26].forEach((d, i) => { if (d < today.getDate())
    D.addSolved(s, "free", D.dateKey(new Date(today.getFullYear(), today.getMonth(), d)), i % 4 === 1 ? 2 : 0); });
  return JSON.stringify({_v: 1, _save: s}); }"""


def answer(page):
    return page.evaluate("""() => { const c = [...document.querySelectorAll('.cell')].map(e => e.classList.contains('given') ? +e.textContent : 0);
      return Sudoku.solution(Sudoku.board({size: 9, box: [3, 3], givens: Sudoku.text(c)})); }""")


def play(page, how):
    if how in ("practice", "leave", "practiced"):     # a previous day's puzzle; asked whether to leave one; a new one solved
        page.click("#practice-levels button >> nth=%d" % (0 if how == "practiced" else 2))
        page.wait_for_selector(".cell")
        if how == "practiced":
            return play(page, "solved")
        page.keyboard.press("h")
        while page.is_visible("#message-do"):
            page.click("#message-do")
        page.click("[data-t=back], .eg-back" if page.query_selector("[data-t=back], .eg-back") else "text=/Back|Retour/")
        day = page.locator("#month button")
        if day.count() < 2:
            page.click("#month-before")
        page.click("#month button >> nth=0")
        if how == "leave":
            return
        page.click("#kept-replace")
        page.wait_for_selector(".cell")
        return
    if how == "why":                                 # a hard puzzle: it always has a hint that rules numbers out
        page.click("#practice-levels button >> nth=2")
    elif page.is_visible("#home"):
        page.click("#play")
    page.wait_for_selector(".cell")
    if how == "start":
        return
    full = answer(page)
    empty = page.evaluate("() => [...document.querySelectorAll('.cell')].map((e, i) => e.classList.contains('given') ? -1 : i).filter(i => i >= 0)")

    def put(i, v):
        page.click(".cell >> nth=%d" % i)
        page.keyboard.press(str(v))
    if how == "solved":
        for i in empty:
            put(i, full[i])
        page.wait_for_timeout(1600)
        return
    for i in [] if how == "why" else empty[:14]:
        put(i, full[i])
    if how == "notes":
        page.keyboard.press("n")
        for i in empty[14:20]:
            page.click(".cell >> nth=%d" % i)
            for v in {full[i], full[i] % 9 + 1, (full[i] + 3) % 9 + 1}:
                page.keyboard.press(str(v))
        page.keyboard.press("c")
        for i, many in zip(empty[17:26], (2, 3, 4, 5, 1, 2, 9, 6, 3)):
            page.click(".cell >> nth=%d" % i)
            for v in range(1, 10):
                if v <= many - 1 or v == full[i]:
                    page.keyboard.press(str(v))
        page.click(".cell >> nth=%d" % empty[5])
    if how == "filled":
        page.keyboard.press("a")
        page.keyboard.press("f")
        page.click("#pad button >> nth=%d" % (full[empty[20]] - 1))
    if how == "clash":
        i = empty[20]
        r = i // 9
        put(i, next(full[x] for x in range(r * 9, r * 9 + 9) if x != i and page.evaluate("x => document.querySelectorAll('.cell')[x].textContent", x)))
    if how == "hint":
        page.keyboard.press("h")
    if how == "why":        # on to a hint that rules numbers out before it can place one
        for _ in range(60):
            hard, i, v = page.evaluate("""() => { const c = [...document.querySelectorAll('.cell')], given = c.map(e => e.classList.contains('given') ? +e.textContent : 0);
              const b = Sudoku.board({size: 9, box: [3, 3], givens: Sudoku.text(given)}), h = Sudoku.hint(b, c.map(e => /^[1-9]$/.test(e.textContent) ? +e.textContent : 0));
              const p = h[h.length - 1].place; return [!!h[0].remove, p.cell, p.value]; }""")
            if hard:
                break
            put(i, v)
        page.keyboard.press("h")


def shots(out, chromium, wanted):
    if out:
        os.makedirs(out, exist_ok=True)
    base, errors = serve(), []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chromium, args=["--no-sandbox"]) if chromium else p.chromium.launch()
        first = b.new_page()
        first.goto(base)
        sample = first.evaluate(SAMPLE)
        first.close()
        for how, theme, size, lang in wanted:
            w, h = SIZES[size]
            page = b.new_page(viewport={"width": w, "height": h})
            page.add_init_script("{ let n = 7; Math.random = () => (n = n * 16807 % 2147483647) / 2147483647; }")   # the same practice puzzles every time
            if sample:
                page.add_init_script("if (!localStorage['edugame:org.togetherings.sudoku']) localStorage['edugame:org.togetherings.sudoku'] = %s;" % json.dumps(sample))
            page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(base)
            page.evaluate("() => EduGame.ready()")
            page.evaluate("([l, t]) => EduGame.ready().then(() => { EduGame.setLanguage(l); EduGame.setTheme(t); })", [lang, theme])
            page.wait_for_function("() => !document.getElementById('play').disabled")
            if how != "home":
                play(page, how)
            page.wait_for_timeout(250)
            over = page.evaluate("() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]")
            if over[0] > 0 or (how not in ("home", "leave") and over[1] > 0):
                errors.append("%s %s %s %s doesn't fit: %s" % (how, theme, size, lang, over))
            if out:
                page.screenshot(path=os.path.join(out, "-".join((how, size, theme, lang)) + ".png"))
            page.close()
        b.close()
    return errors


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("only", nargs="*")
    parser.add_argument("--screenshots")
    parser.add_argument("--chromium")
    args = parser.parse_args()
    wanted = [tuple(x.split("-")) for x in args.only] or [(how, theme, size, lang) for how in SCREENS for theme in ("light", "dark")
                                                          for size in SIZES for lang in ("en", "fr")]
    errors = shots(args.screenshots, args.chromium, wanted)
    print("\n".join(errors) if errors else "%d screens: no errors, and everything fits." % len(wanted))
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
