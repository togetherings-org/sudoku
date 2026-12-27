"""Makes a copy of the built game to try, with sample results and a button for each level: python3 tests/try.py FOLDER"""
import glob, os, shutil, subprocess, sys, tempfile, zipfile
HERE, out = os.path.dirname(os.path.abspath(__file__)), sys.argv[1]
build = tempfile.mkdtemp()
subprocess.run([sys.executable, "-m", "edugame", "build", os.path.join(HERE, "..", "game"), "-o", build], check=True, stdout=subprocess.DEVNULL)
zipfile.ZipFile(glob.glob(build + "/*.zip")[0]).extractall(out)
shutil.copy(os.path.join(HERE, "try.js"), out)
page = os.path.join(out, "index.html")
html = open(page, encoding="utf-8").read()
here = '<script src="game.js"></script>'
assert html.count(here) == 1
html = html.replace(here, '<script src="try.js"></script>\n' + here).replace("<title>Arc Sudoku</title>", '<title>Arc Sudoku to try</title>\n  <meta name="claude:search" '
    'content="A playable Sudoku game with one 9 by 9 puzzle a day. Choose a cell and a number, write notes, and ask for hints that name the solving technique. Purple page, white board, gold buttons, light and dark themes, in English and French.">')
open(page, "w", encoding="utf-8").write(html)
