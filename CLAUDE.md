# Notes for working on this repository

- Arc Sudoku is a **Scored Game** made with Edugame Kit (github.com/togetherings-org/edugame-kit). Read the kit's docs/MAKING_GAMES.md,
  docs/HELPER.md (saving), docs/SCORING.md (scores), and docs/LOOK.md (its bold look) first.
- **Names:** the game is "Arc Sudoku" in every language. The repository and its address are "sudoku", the word people know: an exception the owner
  made, since most repositories have the game's own name. Arc stands for All Rows and Columns, and in French Aucune Répétition de Chiffre.
- `game/` is the game folder (`edugame check game`). Plain ES5-style JavaScript for old phones: no build step, no libraries.
- **`game/sudoku.js`** has every board's rules, the solver, the hints, and puzzle making, with no page code. The tools use the same file, so a
  puzzle is made with the rules it's played by. A new rule goes in `board()`, as cells that can't share a number or as a check with `trim`; then
  add it to `tools/maker.js` and, in its own words, to `tests/plain.js` (a slow solver that shares no code, to check the real one with).
- **`game/daily.js`** has the day's puzzle, points, and the save. Changing `puzzleOn`, `WEEK`, `disguise`, or the order of `game/puzzles/9.json`
  changes everyone's puzzle for the day: only in a new version, and say so in the CHANGELOG.
- `game/puzzles/9.json` is made by `tools/build_puzzles.js`, never by hand. Every puzzle has to be solvable with the game's own hints (a test checks).
- A technique's name is the usual one that Sudoku players use, in every language. No invented names.
- Third-party Sudoku code: only from projects with a license that fits MIT (not GPL, AGPL, or LGPL), and say so in NOTICE.
- Every word players see is in `game/lang/*.json`, in every language, with American spelling in English, sentence case, and the Oxford comma. In French the
  game says "tu". French is a draft (`"_draft"`) until a fluent speaker has checked it. Run `edugame review game` whenever words change.
- Languages: never add one without the owner's permission.
- **ACCESSIBILITY.md** says what the game does for the keyboard, screen readers, color, text size, motion, and touch. Keep it true: when a change adds
  or breaks one of these, update it in the same pull request.
- **How it looks was approved by the owner:** show a picture first when changing it.
- Tests: see README.md. **Test pictures never go in the repository or the zip.**
- **The version** (in `game/edugame.json`) changes only in the first pull request after a release is published, never again before the next release.
  Later pull requests add to that version's CHANGELOG section.
- Changes reach `main` through pull requests only; the owner merges and publishes releases (tag `vX.Y.Z`).
- **This project's `status` issue has only its version, what's next, and what's done**, in under 2,000 characters.
  Anything still to do gets its own issue, and reference goes in `docs/` (togetherings-org/plans' README, "Current
  progress").
- **New issues** get the labels in togetherings-org/plans' README: `planned` or `idea`, `from-owner` or `from-claude`,
  and a kind when one fits (`bug`, `accessibility`, `translation`, `documentation`, `help wanted`).
