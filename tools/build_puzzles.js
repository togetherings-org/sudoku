/* Picks the daily 9x9 puzzles (game/puzzles/9.json) from the Sudoku Exchange Puzzle Bank, a public domain collection:
 * https://github.com/grantm/sudoku-exchange-puzzle-bank
 *
 *   git clone --depth 1 https://github.com/grantm/sudoku-exchange-puzzle-bank ../bank
 *   node tools/build_puzzles.js ../bank
 *
 * Each puzzle is checked again here: one solution, and every step can be explained by the game's own hints. Its level is the
 * hardest technique it needs (game/sudoku.js, TECHNIQUES). Changing this file's choices changes every player's daily puzzle. */
"use strict";
const fs = require("fs");
const path = require("path");
const S = require("../game/sudoku.js");

const EACH = 400;
const LEVELS = [
  { level: 1, file: "easy.txt", least: 33 },
  { level: 2, file: "medium.txt", least: 27 },
  { level: 3, file: "hard.txt", least: 24 }
];
const bank = process.argv[2];
if (!bank) { console.error("Say where the puzzle bank is: node tools/build_puzzles.js ../bank"); process.exit(1); }

const out = { size: 9, box: [3, 3], levels: {} };
for (const { level, file, least } of LEVELS) {
  const lines = fs.readFileSync(path.join(bank, file), "utf8").split("\n").filter(Boolean);
  const picked = [], used = {};
  for (let i = 0; picked.length < EACH && i < lines.length; i++) {     // the bank is already in a random order
    const givens = lines[i].split(/\s+/)[1], b = S.board({ size: 9, box: [3, 3], givens });
    if (givens.replace(/0/g, "").length < least) continue;
    const r = S.rate(b);
    if (!r.solved || r.level !== level || S.solve(b).length !== 1) continue;
    // A medium puzzle is more than one step harder than an easy one, and a hard one more than one pair
    const harder = S.TECHNIQUES.filter(t => t.level === level).reduce((a, t) => a + (r.used[t.id] || 0), 0);
    if (level === 2 && harder < 4) continue;
    picked.push(givens);
    used[r.hardest] = (used[r.hardest] || 0) + 1;
  }
  out.levels[level] = picked.join("");
  const given = picked.map(p => p.replace(/0/g, "").length);
  console.log(`Level ${level}: ${picked.length} puzzles, ${Math.min(...given)} to ${Math.max(...given)} givens, hardest step`, used);
}
const to = path.join(__dirname, "..", "game", "puzzles", "9.json");
fs.mkdirSync(path.dirname(to), { recursive: true });
fs.writeFileSync(to, JSON.stringify(out) + "\n");
console.log(`${to}: ${Math.round(fs.statSync(to).size / 1024)} KB`);
