"""Draws the sea behind the game: the water, the reef, and the animals in it, as pictures for game/sea/.

    python3 tools/sea.py [--chromium PATH]

It writes the water and the reef for each theme and shape of screen, the animals, and lights.js: where the reef's lights
go, in the order they come on. The blurs are drawn here, once, so an old phone only shows pictures. Needs Playwright for
Python and Pillow. Every animal here makes its own light: a lanternfish, a jewel squid, an anglerfish, and a dragonfish.
"""
import argparse
import io
import json
import math
import os
import random

from PIL import Image
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "game", "sea")
SHAPES = {"wide": (1600, 900), "tall": (800, 1400)}
THEMES = {
    "dark": dict(sky=["#0a3143", "#072534 38%", "#052231 70%", "#020d16"], moon="#1f6a7f", moon2="#0d3f53", far="#0d3b4c", mid="#0c3646",
                 reef="#0f4152", front="#010910", dim="#2a7485", ray=.17, fog=.46, vig=.66, snow=.6),
    "light": dict(sky=["#17707f", "#0f5367 40%", "#08344a 76%", "#041e2e"], moon="#8fd6d3", moon2="#3a9aa4", far="#17667a", mid="#0f4c60",
                  reef="#0c4055", front="#04202f", dim="#2f8796", ray=.26, fog=.30, vig=.5, snow=.8),
}


def gradient(kind, name, stops, more=""):
    """stops: (place, colour, opacity)"""
    return "<%sGradient id='%s' %s>%s</%sGradient>" % (kind, name, more, "".join(
        "<stop offset='%s' stop-color='%s' stop-opacity='%s'/>" % s for s in stops), kind)


def blur(name, by):
    return "<filter id='%s' x='-60%%' y='-60%%' width='220%%' height='220%%'><feGaussianBlur stdDeviation='%s'/></filter>" % (name, by)


def svg(w, h, defs, body):
    return "<svg xmlns='http://www.w3.org/2000/svg' width='%d' height='%d' viewBox='0 0 %d %d'><defs>%s</defs>%s</svg>" % (w, h, w, h, defs, body)


# ------------------------------------------------------------------ the water and the reef

def reef(theme, shape):
    """(the picture as SVG, where its lights can go)"""
    p, (w, h), rnd = THEMES[theme], SHAPES[shape], random.Random(11)
    wide, k = shape == "wide", w / 1600
    nodes, far, mid, near, side = [], [], [], [], []

    def branch(x, y, angle, length, width, depth, layer, colour, keep=True):
        x2, y2 = x + length * math.cos(angle), y - length * math.sin(angle)
        layer.append("<path d='M%.0f %.0fQ%.0f %.0f %.0f %.0f' stroke='%s' stroke-width='%.1f'/>" % (
            x, y, x + length * .5 * math.cos(angle + .25), y - length * .5 * math.sin(angle + .25), x2, y2, colour, width))
        if not depth:
            return nodes.append((x2, y2)) if keep else None
        for turn in ((-.42, .38) if depth % 2 else (-.5, .05, .52)):
            branch(x2, y2, angle + turn + rnd.uniform(-.1, .1), length * rnd.uniform(.68, .82), width * .72, depth - 1, layer, colour, keep)

    def pen(x, y, tall, lean, layer, colour):       # a sea pen: a feather with a light at the end of each barb
        spine = [(x + lean * (q / 14) ** 2 * tall * .4, y - tall * q / 14) for q in range(15)]
        layer.append("<path d='M%s' stroke='%s' stroke-width='7'/>" % ("L".join("%.0f %.0f" % z for z in spine), colour))
        for i, (px, py) in enumerate(spine[4:], 4):
            q = math.sin(math.pi * (i - 3) / 12.5) * tall * .23
            for s in (-1, 1):
                layer.append("<path d='M%.0f %.0fQ%.0f %.0f %.0f %.0f' stroke='%s' stroke-width='5'/>" % (
                    px, py, px + s * q * .6, py, px + s * q, py - q * .55, colour))
                if i % 2 == 0:
                    nodes.append((px + s * q, py - q * .55))

    def kelp(x, y, tall, sway, layer, colour, size=1.0):
        stem = [(x + math.sin(i / 15 * math.pi * 1.7 + sway) * 24 * size * i / 15 + sway * i, y - tall * i / 15) for i in range(16)]
        layer.append("<path d='M%s' stroke='%s' stroke-width='%.1f'/>" % ("L".join("%.0f %.0f" % z for z in stem), colour, 5 * size))
        for i, (px, py) in enumerate(stem[2:], 2):
            long = (62 - 1.5 * i) * size * rnd.uniform(.8, 1.15)
            dx, dy = long if i % 2 else -long, -long * rnd.uniform(.35, .8)
            layer.append("<path d='M%.0f %.0fQ%.0f %.0f %.0f %.0fQ%.0f %.0f %.0f %.0fz' fill='%s' stroke='none'/>" % (
                px, py, px + dx * .35, py + dy * .9 - 8 * size, px + dx, py + dy, px + dx * .65, py + dy * .25 + 7 * size, px, py, colour))

    for x, tall in ((75, 310), (190, 240), (375, 190), (700, 165), (875, 215), (1050, 175), (1260, 260), (1410, 360), (1540, 290)):
        kelp(x * k, h - 50, tall, rnd.uniform(-.6, .6), far, p["far"], .85)
    for x, angle, length in ((290, 1.6, 45), (590, 1.5, 38), (760, 1.6, 50), (1160, 1.5, 47), (1350, 1.6, 38)):
        branch(x * k, h - 38, angle, length, 11, 3, mid, p["mid"], False)
    if wide:
        trees = ((112, 1.55, 58), (465, 1.5, 47), (800, 1.62, 52), (1131, 1.55, 46), (1481, 1.55, 60))
        pens = ((269, 160, -.3), (650, 125, .3), (965, 140, -.2), (1319, 165, .25))
    else:
        trees = ((115, 1.5, 60), (440, 1.6, 54), (690, 1.55, 60))
        pens = ((275, 170, -.3), (570, 185, .2))
    for x, angle, length in trees:
        branch(x, h - 18, angle, length, 12, 3, near, p["reef"])
    for x, tall, lean in pens:
        pen(x, h - 12, tall, lean, near, p["reef"])
    f = 1 if wide else .8
    for x, tall, sway in ((-18, 700, .5), (48, 540, .9), (115, 310, .3)):
        kelp(x * f, h + 25, tall * f, sway, side, p["front"], 1.95 * f)
    for x, tall, sway in ((18, 760, -.5), (-55, 570, -.9), (-125, 340, -.4)):
        kelp(w + x * f, h + 25, tall * f, sway, side, p["front"], 2 * f)

    defs = "".join(blur("b%d" % b, b) for b in (1, 3, 6, 34))
    defs += gradient("linear", "sky", [(s.split()[1] if " " in s else ("0" if not i else "1"), s.split()[0], 1) for i, s in enumerate(p["sky"])], "x2='0' y2='1'")
    defs += gradient("radial", "moon", [(0, p["moon"], 1), (.36, p["moon2"], .9), (.95, p["moon2"], 0)])
    defs += gradient("linear", "ray", [(0, "#c9fbff", p["ray"]), (1, "#c9fbff", 0)], "x2='0' y2='1'")
    defs += gradient("radial", "fog", [(0, "#2fd3dc", p["fog"]), (1, "#2fd3dc", 0)])
    defs += gradient("radial", "vig", [(.45, "#00060b", 0), (1, "#00060b", p["vig"])], "cx='.5' cy='.42' r='.78'")
    strokes = lambda paths, more="": "<g fill='none' stroke-linecap='round' stroke-linejoin='round' %s>%s</g>" % (more, "".join(paths))
    dot = lambda x, y, r, colour, o: "<circle cx='%.0f' cy='%.0f' r='%.1f' fill='%s' opacity='%.2f'/>" % (x, y, r, colour, o)
    body = ["<rect width='%d' height='%d' fill='url(#sky)'/><ellipse cx='%d' cy='%d' rx='%d' ry='%d' fill='url(#moon)'/>" % (
        w, h, w * .3, -h * .1, w * .75 if wide else w * 1.1, h * .75 if wide else h * .5)]
    body.append("<g filter='url(#b34)'>%s</g>" % "".join("<path d='M%d -30L%d %dL%d %dL%d -30z' fill='url(#ray)'/>" % (
        a * k, b * k, h * .86, c * k, h * .86, d * k) for a, b, c, d in ((375, 75, 290, 440), (475, 375, 525, 512), (550, 700, 1000, 625), (650, 1125, 1262, 685))))
    body.append(strokes(far, "opacity='.8' filter='url(#b6)'"))
    body.append("<ellipse cx='%d' cy='%d' rx='%d' ry='190' fill='url(#fog)'/><ellipse cx='%d' cy='%d' rx='%d' ry='140' fill='url(#fog)'/>" % (
        w * .38, h - 25, w * .5, w * .82, h, w * .36))
    body.append(strokes(mid, "filter='url(#b3)'"))
    body.append("<path d='M0 %dQ%d %d %d %dT%d %dT%d %dV%dH0z' fill='%s'/>" % (h - 33, w * .16, h - 72, w * .33, h - 42, w * .67, h - 50, w, h - 42, h, p["reef"]))
    body.append(strokes(near))
    body.append("".join(dot(x, y, 3.2, p["dim"], 1) for x, y in nodes))
    body.append("<path d='M0 %dQ%d %d %d %dT%d %dV%dH0z' fill='%s'/>" % (h - 12, w * .2, h - 38, w * .44, h - 12, w, h - 18, h, p["front"]))
    body.append("<g filter='url(#b1)'>%s</g>" % "".join("<ellipse cx='%d' cy='%d' rx='%d' ry='%d' fill='%s'/>" % (x * k, h - 7, rx * k ** .5, ry, p["front"])
                for x, rx, ry in ((312, 88, 32), (412, 58, 21), (1000, 105, 30), (1231, 75, 37), (1325, 50, 20), (700, 48, 16))))
    body.append("".join(dot(rnd.randrange(w), rnd.randrange(25, h - 75), rnd.choice((1, 1.25, 1.6, 2.2)), rnd.choice(("#99ffff", "#ddffff", "#99ffee")),
                            rnd.uniform(.15, p["snow"])) for _ in range(150 if wide else 110)))
    body.append("<g filter='url(#b3)'>%s</g>" % "".join(dot(rnd.randrange(w), rnd.randrange(50, h - 50), rnd.uniform(4, 9), "#88ffff", rnd.uniform(.06, .22))
                                                         for _ in range(18 if wide else 10)))
    body.append(strokes(side, "filter='url(#b6)'"))
    body.append("<rect width='%d' height='%d' fill='url(#vig)'/>" % (w, h))

    # The lights, spread out: each one is as far as it can be from those before it, and none is behind the kelp at the sides
    clear = [n for n in nodes if (.13 if wide else .1) * w < n[0] < (.87 if wide else .9) * w and n[1] > h - 290]
    lights = [min(clear, key=lambda n: math.hypot(n[0] - w * .4, n[1] - h + 150))]
    while True:
        best = max(clear, key=lambda n: min(math.hypot(n[0] - q[0], n[1] - q[1]) for q in lights))
        if min(math.hypot(best[0] - q[0], best[1] - q[1]) for q in lights) < 24:
            break
        lights.append(best)
    head, tail = lights[:1], lights[1:]
    rnd.shuffle(tail)
    return svg(w, h, defs, "".join(body)), [[round(x), round(y)] for x, y in head + tail]


# ------------------------------------------------------------------ the animals

SKIN = gradient("linear", "skin", [(0, "#236a7c", .95), (.5, "#103c4c", .95), (1, "#082430", .95)], "x2='0' y2='1'")
GLOW = gradient("radial", "glow", [(0, "#7df6ff", .95), (.3, "#4fe3f5", .4), (1, "#4fe3f5", 0)]) + \
    gradient("radial", "lure", [(0, "#c8fff2", 1), (.16, "#6dffd9", .7), (.45, "#3fe6d0", .2), (1, "#3fe6d0", 0)])


def light(x, y, r=2.4, halo=11):
    return "<circle cx='%.1f' cy='%.1f' r='%.1f' fill='url(#glow)'/><circle cx='%.1f' cy='%.1f' r='%.1f' fill='#eaffff'/>" % (x, y, halo, x, y, r)


def eye(x, y, r):
    return "<circle cx='%s' cy='%s' r='%s' fill='#7fd6df'/><circle cx='%s' cy='%s' r='%.1f' fill='#02131c'/><circle cx='%.1f' cy='%.1f' r='%.1f' fill='#eaffff'/>" % (
        x, y, r, x, y, r * .66, x - r * .25, y - r * .28, r * .2)


def lanternfish():
    body = "<g fill='url(#skin)' stroke='#4fb3c4' stroke-opacity='.45' stroke-width='1.5'><path d='M96 34L122 10Q128 22 146 38z'/><path d='M128 92L150 108L160 82z'/>" \
        "<path d='M22 66C46 34 112 22 166 46C184 54 196 60 206 63L240 38Q229 66 240 94L206 69C186 80 154 98 108 96C66 94 38 84 22 66z'/></g>" \
        "<path d='M30 72Q48 78 60 74' stroke='#052130' stroke-width='2.5' fill='none'/><path d='M78 52Q70 66 80 84' stroke='#072a38' stroke-width='2' fill='none'/>" + eye(52, 60, 10)
    belly = [(62, 86), (76, 90), (90, 92.5), (104, 93), (118, 92), (132, 89.5), (146, 85.5), (160, 80), (174, 75), (188, 71)]
    return 260, 124, body + "".join(light(x, y) for x, y in belly + [(92, 74), (112, 68), (136, 70), (38, 60)])


def squid():
    rnd, arms = random.Random(4), []
    for i, (x, x2, y2) in enumerate(((62, 30, 262), (70, 52, 284), (77, 70, 270), (84, 82, 290), (91, 98, 268), (98, 116, 286), (105, 136, 260))):
        arms.append("<path d='M%d 184C%d 214 %d 232 %d %d' stroke='url(#arm)' stroke-width='6' fill='none' stroke-linecap='round'/>" % (x, x - 4, x2 + 8 * (-1) ** i, x2, y2))
    body = "".join(arms) + "<g fill='url(#skin)' stroke='#4fb3c4' stroke-opacity='.45' stroke-width='1.5'>" \
        "<path d='M84 14C132 8 150 44 108 74z'/><path d='M84 14C36 8 18 44 60 74z'/><path d='M84 8C112 40 122 108 112 152C104 168 64 168 56 152C46 108 56 40 84 8z'/>" \
        "<path d='M58 160Q84 150 110 160Q118 182 104 194Q84 202 64 194Q50 182 58 160z'/></g>" + eye(64, 176, 11) + eye(104, 176, 11)
    spots = [(84 + dx * (10 + (y - 20) * .16) + rnd.uniform(-3, 3), y + rnd.uniform(-4, 4)) for y in range(34, 152, 17) for dx in (-1.2, 0, 1.2)]
    tips = [(38, 238), (58, 256), (72, 246), (84, 264), (99, 246), (112, 256), (130, 238)]
    return 168, 300, body + "".join(light(x, y, rnd.choice((1.6, 2.1, 2.7)), 9) for x, y in spots + tips)


def anglerfish():
    teeth = "".join("<path d='M%d %dl3 %d l3 %d z' fill='#bfeef0'/>" % t for t in (
        (82, 133, 17, -17), (94, 137, 12, -12), (105, 139, 18, -18), (117, 139, 11, -11), (128, 137, 14, -14),
        (86, 181, -15, 15), (98, 185, -19, 19), (111, 185, -12, 12), (123, 181, -17, 17)))
    body = "<g fill='url(#skin)' stroke='#4fb3c4' stroke-opacity='.35' stroke-width='1.5'><path d='M204 78L232 50Q240 78 250 104z'/><path d='M196 200L214 226L238 176z'/>" \
        "<path d='M78 132C84 82 150 54 210 74C244 86 260 112 272 130L306 100Q297 136 308 174L272 150C250 188 198 216 136 206C100 200 74 176 78 132z'/></g>" \
        "<path d='M78 130Q112 146 146 132Q146 166 122 186Q100 192 84 182Q72 160 78 130z' fill='#01070c'/>" + teeth + \
        "<path d='M176 128Q196 140 180 158' stroke='#072a38' stroke-width='3' fill='none'/>" + eye(146, 104, 7) + \
        "<circle cx='66' cy='44' r='120' fill='url(#lure)' opacity='.34'/><path d='M158 70C154 22 106 -2 68 38' stroke='#4fb3c4' stroke-width='3.5' fill='none' stroke-linecap='round'/>" \
        "<circle cx='66' cy='44' r='44' fill='url(#lure)'/><circle cx='66' cy='44' r='8' fill='#f0fffa'/>"
    return 400, 320, "<g transform='translate(76 84)'>%s</g>" % body


def dragonfish():
    teeth = "".join("<path d='M%d %dl2.5 %d l2.5 %d z' fill='#bfeef0'/>" % t for t in ((30, 58, 13, -13), (42, 59, 10, -10), (54, 60, 13, -13)))
    body = "<g fill='url(#skin)' stroke='#4fb3c4' stroke-opacity='.45' stroke-width='1.5'><path d='M330 52L352 34L372 58z'/><path d='M330 72L352 92L372 66z'/>" \
        "<path d='M22 58C52 34 104 42 200 48S340 52 392 60L424 42Q415 64 424 86L392 66C336 78 240 84 176 80C120 78 92 84 66 82Q52 80 40 74Q66 68 78 62z'/></g>" + teeth + eye(72, 50, 7) + \
        "<path d='M62 82C66 104 52 112 42 122' stroke='#4fb3c4' stroke-width='2.5' fill='none'/><circle cx='41' cy='124' r='22' fill='url(#lure)'/><circle cx='41' cy='124' r='4.5' fill='#f0fffa'/>"
    dots = [(x, 78 + 3 * math.sin((x - 90) / 95) - max(0, x - 250) * .07) for x in range(96, 386, 17)] + [(x, 66 - max(0, x - 250) * .015) for x in range(112, 340, 25)]
    return 440, 148, body + light(86, 60, 3.4, 15) + "".join(light(x, y, 2, 9) for x, y in dots)


ANIMALS = {"lanternfish": lanternfish, "squid": squid, "anglerfish": anglerfish, "dragonfish": dragonfish}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--chromium")
    args = parser.parse_args()
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chromium, args=["--no-sandbox"]) if args.chromium else p.chromium.launch()

        def save(name, w, h, picture, scale, quality):
            page = browser.new_page(viewport={"width": w, "height": h}, device_scale_factor=scale)
            page.set_content("<style>*{margin:0}svg{display:block}</style>" + picture)
            shot = Image.open(io.BytesIO(page.screenshot(omit_background=True)))
            page.close()
            path = os.path.join(OUT, name + ".webp")
            (shot if shot.mode == "RGBA" and shot.getextrema()[3][0] < 255 else shot.convert("RGB")).save(path, quality=quality, method=6)
            print("%s: %d KB" % (name, os.path.getsize(path) / 1024))

        lights = {}
        for shape, (w, h) in SHAPES.items():
            for theme in THEMES:
                picture, lights[shape] = reef(theme, shape)
                save("%s-%s" % (shape, theme), w, h, picture, 1, 88)
        for name, draw in ANIMALS.items():
            w, h, body = draw()
            arm = gradient("linear", "arm", [(0, "#1d5b6d", .95), (1, "#2f8fa2", .15)], "x2='0' y2='1'")
            save(name, w, h, svg(w, h, SKIN + GLOW + arm, body), 1.5, 82)
        browser.close()
    with open(os.path.join(OUT, "lights.js"), "w") as f:
        f.write("/* Made by tools/sea.py: where the reef's lights go, in the order they come on, for a wide and a tall screen. */\n"
                "window.SudokuLights = %s;\n" % json.dumps({s: {"size": SHAPES[s], "at": at} for s, at in lights.items()}, separators=(",", ":")))
    print({s: len(at) for s, at in lights.items()})


if __name__ == "__main__":
    main()
