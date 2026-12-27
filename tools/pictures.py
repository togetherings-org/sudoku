#!/usr/bin/env python3
"""Draws the game's icon and logo: letters become shapes, so they look the same on every device.

    python3 tools/pictures.py Rubik-800.ttf      (Rubik, SIL Open Font License 1.1, at weight 800)
"""
import os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

font = TTFont(sys.argv[1])
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "game")


def letter(ch, cx, cy, height):
    """One letter as a path, its middle at (cx, cy)."""
    g = glyphs[cmap[ord(ch)]]
    b = BoundsPen(glyphs); g.draw(b)
    x0, y0, x1, y1 = b.bounds
    s = height / (y1 - y0) if ch not in "J" else height / 700
    pen = SVGPathPen(glyphs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
    g.draw(TransformPen(pen, (s, 0, 0, -s, cx - s * (x0 + x1) / 2, cy + s * (y0 + y1) / 2)))
    return pen.getCommands()


def icon():
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Arc Sudoku">',
           '<rect x="1" y="1" width="62" height="62" rx="13" fill="#4a2358" stroke="#9a78a8" stroke-width="2"/>']
    for r in range(3):
        for c in range(3):
            x, y = 9 + c * 16, 9 + r * 16
            gold = (r, c) == (1, 1)
            out.append('<rect x="%s" y="%s" width="14" height="14" rx="3" fill="%s"/>' % (x, y, "#fbbf24" if gold else "#f7f1fa"))
    for ch, r, c in (("9", 1, 1), ("1", 0, 0), ("4", 0, 2), ("6", 2, 0), ("2", 2, 2)):
        out.append('<path d="%s" fill="#2b1235"/>' % letter(ch, 16 + c * 16, 16 + r * 16, 9.4))
    return "\n  ".join(out) + "\n</svg>\n"


def logo():
    """The name in a box of a Sudoku board: nine letters, three rows of three, with Arc in gold."""
    size, gap, edge = 100, 5, 9
    w = h = 3 * size + 2 * gap + 2 * edge
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d">' % (w, h),
           '<rect width="%d" height="%d" rx="20" fill="#2b1235"/>' % (w, h),
           '<linearGradient id="g" x2="0" y2="1"><stop stop-color="#fde08f"/><stop offset=".55" stop-color="#fbbf24"/><stop offset="1" stop-color="#f59e2c"/></linearGradient>',
           '<linearGradient id="w" x2="0" y2="1"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#e9ddf0"/></linearGradient>']
    for i, ch in enumerate("ARCSUDOKU"):
        x, y = edge + (i % 3) * (size + gap), edge + (i // 3) * (size + gap)
        out.append('<rect x="%d" y="%d" width="%d" height="%d" rx="12" fill="url(#%s)"/>' % (x, y, size, size, "g" if i < 3 else "w"))
        out.append('<path d="%s" fill="#2b1235"/>' % letter(ch, x + size / 2, y + size / 2, 62))
    return "".join(out) + "</svg>\n"


for name, svg in (("icon.svg", icon()), ("logo.svg", logo())):
    with open(os.path.join(GAME, name), "w", encoding="utf-8") as f:
        f.write(svg)
