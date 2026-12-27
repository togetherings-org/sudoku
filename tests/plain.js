/* A second, plain solver to check the real one with. It shares nothing with game/sudoku.js: it puts in one number at a time
 * and asks each rule, in its own words, whether the numbers so far can stand. Slow, so it's for small boards. */
"use strict";

function plain(spec) {
  const n = spec.size, total = n * n, rules = spec.rules || {}, tests = [];
  const at = (r, c) => r * n + c, R = x => Math.floor(x / n), K = x => x % n;
  const box = x => (spec.regions ? spec.regions[x] : `${Math.floor(R(x) / spec.box[0])},${Math.floor(K(x) / spec.box[1])}`);
  /** ok(numbers) once every one of these cells has a number. */
  const when = (cells, ok) => tests.push({ cells, ok });
  const differ = cells => { for (const x of cells) for (const y of cells) if (x < y) when([x, y], ([v, w]) => v !== w); };

  for (let x = 0; x < total; x++) for (let y = x + 1; y < total; y++) {
    const down = Math.abs(R(x) - R(y)), over = Math.abs(K(x) - K(y));
    if (!down || !over || box(x) === box(y)) when([x, y], ([v, w]) => v !== w);
    if (rules.antiknight && down * over === 2) when([x, y], ([v, w]) => v !== w);
    if (rules.antiking && down === 1 && over === 1) when([x, y], ([v, w]) => v !== w);
    if (rules.nonconsecutive && down + over === 1) when([x, y], ([v, w]) => Math.abs(v - w) !== 1);
  }
  if (rules.diagonals) {
    differ([...Array(n).keys()].map(i => at(i, i)));
    differ([...Array(n).keys()].map(i => at(i, n - 1 - i)));
  }
  const sum = l => l.reduce((a, v) => a + v, 0);
  for (const c of rules.cages || []) { differ(c.cells); when(c.cells, l => sum(l) === c.sum); }
  for (const l of rules.thermos || []) for (let i = 1; i < l.length; i++) when([l[i - 1], l[i]], ([v, w]) => v < w);
  for (const a of rules.arrows || []) when([a.circle, ...a.cells], ([v, ...rest]) => v === sum(rest));
  for (const d of rules.dots || []) when(d.cells, ([v, w]) => (d.kind === "black" ? v / w === 2 || w / v === 2 : v - w === 1 || w - v === 1));
  for (const d of rules.xv || []) when(d.cells, l => sum(l) === d.sum);
  for (const l of rules.whispers || []) for (let i = 1; i < l.length; i++) when([l[i - 1], l[i]], ([v, w]) => Math.abs(v - w) >= n / 2);
  for (const l of rules.renbans || []) when(l, v => { const s = [...v].sort(); return s.every((x, i) => !i || x === s[i - 1] + 1); });
  for (const l of rules.palindromes || []) when(l, v => v.join() === [...v].reverse().join());
  for (const l of rules.between || []) when(l, v => {
    const [low, high] = [v[0], v[v.length - 1]].sort();
    return v.slice(1, -1).every(x => x > low && x < high);
  });
  for (const p of rules.more || []) when(p, ([v, w]) => v > w);
  for (const x of rules.odd || []) when([x], ([v]) => v % 2 === 1);
  for (const x of rules.even || []) when([x], ([v]) => v % 2 === 0);

  /** How many solutions, up to most. null when it would take too long. */
  return function count(givens, most, tries = 3e5) {
    const now = [...givens].map(v => +v || 0), open = [...now.keys()].filter(x => !now[x]);
    // Each test runs as soon as the last of its empty cells is filled
    const turn = now.map((v, x) => open.indexOf(x)), after = open.map(() => []);
    const holds = t => t.ok(t.cells.map(c => now[c]));
    for (const t of tests) {
      const last = Math.max(...t.cells.map(c => turn[c]));
      if (last >= 0) after[last].push(t);
      else if (!holds(t)) return 0;
    }
    let found = 0;
    (function go(i) {
      if (i === open.length) { found++; return; }
      for (let v = 1; v <= n && found < most && tries > 0; v++) {
        tries--;
        now[open[i]] = v;
        if (after[i].every(holds)) go(i + 1);
      }
      now[open[i]] = 0;
    })(0);
    return tries > 0 ? found : null;
  };
}

module.exports = plain;
