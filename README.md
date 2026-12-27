# <img src="game/icon.svg" alt="" width="32" height="32"> Arc Sudoku

A new Sudoku puzzle every day, with hints that explain each step.

**[Play it](https://faya.games/sudoku/)** · [Download Arc Sudoku](https://github.com/togetherings-org/sudoku/releases) · [What's next](https://faya.games/plans/#sudoku)

An arc is the hot, bright spark that jumps between two points. Arc also stands for **A**ll **R**ows and **C**olumns: each one has
every number once. (In French: *Aucune Répétition de Chiffre*.)

It's a Scored Game made with [Edugame Kit](https://github.com/togetherings-org/edugame-kit), so the same zip works in Kolibri,
in Moodle and other SCORM 1.2 learning systems, and on RACHEL. On
[Edugame Hub](https://github.com/togetherings-org/edugame-hub) it also gets a scoreboard, challenges, and coach settings.

## How it plays

- **One puzzle a day,** on the usual 9×9 board, at the medium level.
- **Points:** 10 for the daily puzzle, and each hint takes 1 away, down to 0. The points left show while playing, and the scoreboard adds
  them up. There's no timer, and a puzzle left half-way waits.
- **Previous days:** choose a day in the calendar, this month or last month, to play its puzzle. It still gives all 10 points for two
  more days, for learners who had no power or device, then 1 less each day: 9 after three days, 8 after four, and none from the 12th day. Each
  day gives points once. In a coach's challenge, days before it opened give none.
- **Practice:** new puzzles, as many as you like, for no points:

  | Level | The hardest step it needs |
  |---|---|
  | Easy | Hidden single |
  | Medium | Naked single, or a pointing pair |
  | Hard | Naked or hidden pair, naked triple, or X-Wing |

- **Hints** name the technique and explain it, one step at a time. When a number is wrong, the hint says that first.
- **Clashes** (the same number twice in a row, column, or box) are marked at once. A number that's wrong but doesn't clash isn't.
- **Notes** are small numbers in a cell. Writing a number clears it from the notes beside it.

### Coach settings (Edugame Hub games page)

| Setting | Choices | Default |
|---|---|---|
| Level of the daily puzzle | Easy, medium, hard, or easy on Monday to hard on the weekend | Medium |
| Daily puzzle | A different puzzle for each learner, or the same one for everyone | Different |
| Allow practice puzzles | On or off | On |

On the games page, the server's clock picks the day. Elsewhere, the device's does.

## Where the puzzles come from

The 1,200 puzzles (400 for each level) are from the
[Sudoku Exchange Puzzle Bank](https://github.com/grantm/sudoku-exchange-puzzle-bank), which is in the public domain. Each was checked
again for a single solution, and for being solvable with the game's own hints. A puzzle's numbers are swapped and its rows and
columns moved around each time it's used, so it can't be recognized when it comes back.

## Other boards

The rules, solver, and hints (`game/sudoku.js`) already work for 4×4 and 6×6 boards, jigsaw regions, and 15 variants: diagonals,
anti-knight, anti-king, nonconsecutive, killer cages, thermometers, arrows, Kropki dots, XV, German whispers, renban, palindromes,
between lines, greater than, and odd and even. `tools/maker.js` makes puzzles of every kind. They aren't in the game yet.

## Accessibility

[ACCESSIBILITY.md](ACCESSIBILITY.md) says what Arc Sudoku does so that everyone can play it (the keyboard, screen readers, color,
text size, motion, and touch), and what it doesn't do yet.

## Languages

English and French. Every word is in `game/lang/<code>.json`.

**Do you speak French well?** There's a spreadsheet in [game/docs/translations](game/docs/translations), with the English beside the
translation. Open it in Excel, Google Sheets, or LibreOffice, write anything you'd change under **Suggestion**, and send it back in
an issue. (After changing words, `edugame review game` makes it again.)

## Working on it

```
game/                 the game (this folder is what goes in the zip)
  sudoku.js           boards, rules, solver, hints, and puzzle making (no page code)
  daily.js            the day's puzzle, points, and the save (no page code)
  game.js             the screens
  puzzles/9.json      the daily puzzles, made by tools/build_puzzles.js
tools/                maker.js (puzzles of every kind), build_puzzles.js, pictures.py (the icon and logo)
tests/                unit tests (Node) and browser tests (Playwright)
```

```bash
pip install "edugame-kit @ git+https://github.com/togetherings-org/edugame-kit" playwright
edugame preview game               # play it on the kit's test page
edugame check game
node --test tests/*.test.js        # the rules, solver, hints, and daily puzzle (about 30 seconds)
python3 tests/browser_test.py      # a whole puzzle, as Kolibri runs it
python3 tests/screens.py           # every screen at every size, in both themes and languages
python3 tests/try.py FOLDER        # a copy to try, with sample results and a button for each level
```

## License

MIT (see [LICENSE](LICENSE)). The puzzles are in the public domain. The title font and the letters in the icon and logo are Rubik,
under the SIL Open Font License: see [NOTICE](NOTICE).

---

A resource in [Faya Games](https://faya.games/), a project by [Togetherings](https://github.com/togetherings-org).
