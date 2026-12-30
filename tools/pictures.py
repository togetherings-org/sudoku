#!/usr/bin/env python3
"""Draws the game's icon and logo: letters become shapes, so they look the same on every device.

    python3 tools/pictures.py Rubik-800.ttf      (Rubik, SIL Open Font License 1.1, at weight 800)
"""
import base64, os, sys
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
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Lumenoku">',
           '<rect x="1" y="1" width="62" height="62" rx="13" fill="#061e29" stroke="#3f97a6" stroke-width="2"/>']
    for r in range(3):
        for c in range(3):
            x, y = 9 + c * 16, 9 + r * 16
            gold = (r, c) == (1, 1)
            out.append('<rect x="%s" y="%s" width="14" height="14" rx="3" fill="%s"/>' % (x, y, "#fbbf24" if gold else "#1a4d5c"))
    for ch, r, c in (("9", 1, 1), ("1", 0, 0), ("4", 0, 2), ("6", 2, 0), ("2", 2, 2)):
        out.append('<path d="%s" fill="%s"/>' % (letter(ch, 16 + c * 16, 16 + r * 16, 9.4), "#1f1503" if ch == "9" else "#dffaff"))
    return "\n  ".join(out) + "\n</svg>\n"


def glow(name, *stops):
    return '<radialGradient id="%s" r=".75">%s</radialGradient>' % (name, "".join('<stop offset="%s" stop-color="%s"/>' % s for s in stops))


#: A letter's glow and its own colour: gold, blue, and a number that clashes
LIGHT = {"g": ("#ffb52e", "#ffd679"), "w": ("#4fe3f5", "#d9fbff"), "x": ("#ff6a3d", "#ffc0a6")}


def logo():
    """The name in a box of a Sudoku board: the jellyfish and eight letters that glow, with LUMEN in gold. The last U clashes with the U above it
    in its column, so it looks like a clashing number in the game: red and underlined."""
    size, gap, edge = 100, 5, 9
    w = 3 * size + 2 * gap + 2 * edge
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "jellyfish.webp"), "rb") as f:
        jellyfish = base64.b64encode(f.read()).decode()
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d"><defs>' % (w, w),
           glow("j", (0, "#137084"), (.8, "#04202e")), glow("g", (0, "#4d390f"), (1, "#171206")), glow("w", (0, "#124757"), (1, "#061e29")), glow("x", (0, "#7a3018"), (1, "#3a140a")),
           '<filter id="s" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="6"/></filter></defs>',
           '<rect x="1" y="1" width="%d" height="%d" rx="19" fill="#021019" stroke="#3f97a6" stroke-width="1.6"/>' % (w - 2, w - 2)]
    for i, ch in enumerate("_LUMENOKU"):
        x, y = edge + (i % 3) * (size + gap), edge + (i // 3) * (size + gap)
        kind = "j" if ch == "_" else "x" if i == 8 else "g" if i < 6 else "w"
        out.append('<rect x="%d" y="%d" width="%d" height="%d" rx="12" fill="url(#%s)"/>' % (x, y, size, size, kind))
        if ch != "_":
            path = letter(ch, x + size / 2, y + size / 2 - (4 if kind == "x" else 0), 64)
            if kind == "x":
                path += "M%d %dh56v6h-56z" % (x + 22, y + 86)
            out.append('<path d="%s" fill="%s" filter="url(#s)" opacity=".75"/>' % (path, LIGHT[kind][0]))
            out.append('<path d="%s" fill="%s"/>' % (path, LIGHT[kind][1]))
    out.append('<image x="%d" y="-9" width="110" height="142" href="data:image/webp;base64,%s"/>' % (edge + size / 2 - 55, jellyfish))
    return "".join(out) + "</svg>\n"


for name, svg in (("icon.svg", icon()), ("logo.svg", logo())):
    with open(os.path.join(GAME, name), "w", encoding="utf-8") as f:
        f.write(svg)
