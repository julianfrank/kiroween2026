"""Draws the 16 Virtual Advisor GIFs (4 Advisors x 4 moods), 96x96, pixel art with a Halloween theme.

Run from the repo root:  python e2e/make-advisors.py   (needs Pillow)
Writes src/advisors/art.generated.ts: one base64 data URI per GIF, so the build stays a single file.
Optional:  python e2e/make-advisors.py --sheet some.png   also writes a contact sheet to look at.

Every picture is drawn on a 32x32 grid and scaled 3x with nearest-neighbour (so the pixels stay square).
The characters are original drawings, except Bob Cratchit, who is public domain (A Christmas Carol).
"""
import base64
import io
import sys
from pathlib import Path

from PIL import Image, ImageDraw

GRID, SCALE, FRAMES, MS = 32, 3, 4, 240
ADVISORS = ['assets', 'liabilities', 'goals', 'budgets']
MOODS = ['angry', 'curious', 'happy', 'bored']

ORANGE, DARK, GOLD, PURPLE = '#f08020', '#1a1024', '#f2c230', '#4b2a6b'
SKY = {'assets': '#23162f', 'liabilities': '#181a30', 'goals': '#13271f', 'budgets': '#2b1a15'}


def px(d, x, y, c):
    d.point((x, y), fill=c)


def rect(d, x0, y0, x1, y1, c):
    d.rectangle((x0, y0, x1, y1), fill=c)


def ell(d, x0, y0, x1, y1, c):
    d.ellipse((x0, y0, x1, y1), fill=c)


def poly(d, pts, c):
    d.polygon(pts, fill=c)


def glyph(d, x, y, rows, c):
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch == 'X':
                px(d, x + i, y + j, c)


QUESTION = ['XXX', '..X', '.X.', '...', '.X.']
SLEEP = ['XXX', '..X', '.X.', 'X..', 'XXX']
SPARK = ['.X.', 'XXX', '.X.']


def bat(d, x, y, f):
    c = '#0d0a14'
    px(d, x + 2, y + 1, c)
    if f % 2:
        for dx, dy in ((0, 0), (1, 1), (3, 1), (4, 0)):
            px(d, x + dx, y + dy, c)
    else:
        for dx, dy in ((0, 1), (1, 0), (3, 0), (4, 1)):
            px(d, x + dx, y + dy, c)


def sky(advisor, f):
    img = Image.new('RGBA', (GRID, GRID), SKY[advisor])
    d = ImageDraw.Draw(img)
    for sx, sy in ((3, 2), (9, 5), (14, 1), (28, 10), (20, 4)):
        if (sx + f) % 5:
            px(d, sx, sy, '#8a80b0')
    ell(d, 25, 1, 30, 6, '#f5ecb0')  # moon
    ell(d, 27, 1, 32, 5, SKY[advisor])  # bite out of it
    rect(d, 0, 30, 31, 31, '#0d0a14')  # ground
    bat(d, 2 + (f * 6) % 24, 6 + (f % 2), f)
    return img, d


def face(d, lx, rx, ey, mx, my, mood, f):
    """Eyes, brows and mouth. (lx, rx) are the eye centres, (mx, my) the mouth centre."""
    if mood == 'happy':
        for x in (lx, rx):
            px(d, x - 1, ey, DARK); px(d, x, ey - 1, DARK); px(d, x + 1, ey, DARK)
        px(d, mx - 2, my, DARK); px(d, mx + 2, my, DARK)
        rect(d, mx - 1, my + 1, mx + 1, my + 1, DARK)
        if f % 2:
            rect(d, mx - 1, my, mx + 1, my, '#fff')
    elif mood == 'angry':
        for x in (lx, rx):
            rect(d, x - 1, ey - 1, x + 1, ey, '#fff')
            px(d, x, ey, '#d01818')
        for x, s in ((lx, 1), (rx, -1)):
            px(d, x - s * 2, ey - 3, DARK); px(d, x - s, ey - 2, DARK); px(d, x, ey - 2, DARK); px(d, x + s, ey - 2, DARK)
        rect(d, mx - 1, my, mx + 1, my, DARK)
        px(d, mx - 2, my + 1, DARK); px(d, mx + 2, my + 1, DARK)
        if f % 2:
            px(d, mx - 1, my + 1, '#fff'); px(d, mx + 1, my + 1, '#fff')
    elif mood == 'curious':
        look = -1 if f < 2 else 1
        for x in (lx, rx):
            rect(d, x - 1, ey - 1, x + 1, ey + 1, '#fff')
            px(d, x + look, ey, DARK)
        rect(d, lx - 1, ey - 3, lx + 1, ey - 3, DARK)
        rect(d, rx - 1, ey - 5, rx + 1, ey - 5, DARK); px(d, rx + 2, ey - 4, DARK)
        rect(d, mx, my, mx + 1, my + 1, DARK)
    else:  # bored
        blink = f == 3
        for x in (lx, rx):
            if not blink:
                rect(d, x - 1, ey, x + 1, ey, '#fff')
                px(d, x, ey, DARK)
            rect(d, x - 1, ey - 1, x + 1, ey - 1, DARK)
        rect(d, mx - 1, my, mx + 1, my, DARK)


def extras(d, mood, f):
    """A little cloud of feeling in the top-left corner."""
    if mood == 'curious' and f % 2 == 0:
        glyph(d, 3, 9, QUESTION, '#f5ecb0')
    elif mood == 'happy' and f % 2 == 0:
        glyph(d, 3, 9, SPARK, GOLD)
    elif mood == 'bored':
        glyph(d, 3, 9 - f, SLEEP, '#9aa0d0')
    elif mood == 'angry':
        c = '#d01818' if f % 2 else '#7a1010'
        px(d, 3, 10, c); px(d, 4, 9, c); px(d, 5, 10, c); px(d, 4, 11, c)


def shift(mood, f):
    """How the whole character moves in each mood: (dx, dy)."""
    return {
        'happy': [(0, 0), (0, -2), (0, 0), (0, -2)],
        'angry': [(0, 0), (-1, 0), (0, 0), (1, 0)],
        'curious': [(0, 0), (0, 0), (1, 0), (1, 0)],
        'bored': [(0, 0), (0, 0), (0, 1), (0, 1)],
    }[mood][f]


# ---------------------------------------------------------------- characters

def goblin(d, mood, f):
    vest = '#2b1b3a'
    green, dark = '#5da04a', '#3f7a34'
    rect(d, 11, 22, 21, 31, vest)
    rect(d, 14, 22, 18, 24, '#f0ead8')
    px(d, 16, 26, GOLD); px(d, 16, 28, GOLD)
    rect(d, 9, 23, 10, 28, vest); rect(d, 22, 23, 23, 28, vest)
    px(d, 9, 29, green); px(d, 10, 29, green); px(d, 22, 29, green)
    ell(d, 23, 24, 27, 28, GOLD); ell(d, 24, 25, 26, 27, '#d0a020')  # coin held up
    poly(d, [(11, 14), (3, 8), (10, 19)], green); poly(d, [(21, 14), (29, 8), (22, 19)], green)
    poly(d, [(10, 14), (5, 10), (10, 17)], '#c88a8a'); poly(d, [(22, 14), (27, 10), (22, 17)], '#c88a8a')
    ell(d, 10, 9, 22, 21, green)
    poly(d, [(15, 15), (17, 15), (16, 19)], dark)
    face(d, 13, 19, 13, 16, 20, mood, f)
    poly(d, [(12, 9), (16, 1), (20, 9)], DARK)  # witch hat
    rect(d, 8, 9, 24, 10, DARK)
    rect(d, 13, 7, 19, 8, ORANGE)


def goblin_props(d, f):
    ell(d, 0, 24, 7, 30, ORANGE)  # pumpkin
    rect(d, 3, 22, 4, 23, '#2d7a2d')
    px(d, 2, 26, DARK); px(d, 5, 26, DARK); rect(d, 2, 28, 5, 28, DARK)
    for x in range(26, 31):
        rect(d, x, 29, x, 29, GOLD)
    rect(d, 27, 28, 30, 28, '#d0a020')


def cratchit(d, mood, f):
    coat = '#2a2a33'
    ell(d, 6, 17, 22, 32, coat)  # hunched back
    for i, x in enumerate(range(10, 21)):  # long striped comforter
        rect(d, x, 17, x, 19, '#c0392b' if i % 2 else '#eae0cc')
    rect(d, 19, 19, 21, 26, '#c0392b'); rect(d, 20, 21, 20, 22, '#eae0cc'); rect(d, 20, 24, 20, 25, '#eae0cc')
    rect(d, 20, 20, 23, 22, coat); px(d, 24, 21, '#e8c9a0')  # arm and hand
    poly(d, [(24, 20), (30, 11), (28, 18)], '#f2efe6'); px(d, 24, 20, '#c8c0a8')  # quill
    ell(d, 11, 4, 21, 12, '#3a2a1a')  # hair
    ell(d, 12, 7, 21, 17, '#e8c9a0')  # face
    rect(d, 11, 9, 11, 12, '#6a5a4a'); rect(d, 22, 9, 22, 12, '#6a5a4a')  # side whiskers
    px(d, 17, 13, '#c89a6a')
    face(d, 14, 19, 11, 16, 15, mood, f)
    poly(d, [(12, 6), (21, 6), (26, 0)], PURPLE)  # crooked witch hat
    rect(d, 11, 5, 21, 6, '#f08020'); rect(d, 9, 7, 23, 7, PURPLE)


def cratchit_props(d, f):
    rect(d, 2, 22, 4, 29, '#f1e9c8')  # candle
    rect(d, 1, 30, 5, 30, '#7a5a2a')
    flame = '#ffd04a' if f % 2 else '#ff9a2a'
    rect(d, 3, 19 + (f % 2), 3, 21, flame); px(d, 3, 18 + (f % 2), '#ff6a1a')
    rect(d, 24, 27, 30, 30, '#7a3b1f'); rect(d, 25, 27, 29, 27, '#eae0cc')  # ledger


def cricket(d, mood, f):
    green = '#7cc242'
    wag = f % 2
    for pts in (((10, 11), (8, 8), (6, 5 - wag), (4, 3)), ((22, 11), (24, 8), (26, 5 - wag), (28, 3))):
        for x, y in pts:
            px(d, x, y, '#4a8a22')
    ell(d, 11, 20, 21, 30, '#5aa02c')
    rect(d, 13, 21, 19, 22, '#c0392b'); px(d, 16, 21, '#7a1010')  # bow tie
    for y, x in ((30, 8), (28, 9), (30, 23), (28, 22)):
        px(d, x, y, '#3a6a18')
    ell(d, 10, 9, 22, 20, green)
    face(d, 13, 19, 14, 16, 18, mood, f)
    rect(d, 9, 9, 23, 10, DARK)  # top hat brim
    rect(d, 12, 0, 20, 8, DARK)
    rect(d, 12, 6, 20, 7, ORANGE)


def cricket_props(d, f):
    ell(d, 24, 23, 31, 30, ORANGE)  # jack-o-lantern
    rect(d, 27, 21, 28, 22, '#2d7a2d')
    glow = '#ffe27a' if f % 2 else '#ffb43a'
    px(d, 26, 25, glow); px(d, 29, 25, glow); rect(d, 26, 28, 29, 28, glow)
    rect(d, 1, 26, 1, 29, '#4a8a22'); px(d, 0, 25, '#4a8a22'); px(d, 2, 25, '#4a8a22')  # grass tufts


def gardener(d, mood, f):
    ell(d, 7, 16, 25, 31, '#6b8e3a')  # stout body
    rect(d, 13, 18, 19, 23, '#e8dcb8')
    rect(d, 11, 17, 12, 22, '#7a4a1e'); rect(d, 20, 17, 21, 22, '#7a4a1e')
    rect(d, 8, 8, 9, 14, '#6a3f1e'); rect(d, 23, 8, 24, 14, '#6a3f1e')  # curly hair
    ell(d, 9, 6, 23, 19, '#f2c09a')
    px(d, 16, 14, '#d99a78'); px(d, 11, 15, '#e89a8a'); px(d, 21, 15, '#e89a8a')
    face(d, 13, 19, 11, 16, 17, mood, f)
    ell(d, 11, 3, 21, 8, '#d9a441')  # straw hat crown
    rect(d, 6, 7, 26, 8, '#d9a441'); rect(d, 11, 5, 21, 6, ORANGE)
    ell(d, 9, 22, 23, 31, ORANGE)  # the big pumpkin he is hugging
    rect(d, 15, 20, 17, 22, '#2d7a2d')
    for x in (12, 16, 20):
        rect(d, x, 23, x, 30, '#c46010')
    glow = '#ffe27a' if f % 2 else '#ffc43a'
    rect(d, 12, 25, 13, 26, glow); rect(d, 19, 25, 20, 26, glow); rect(d, 14, 28, 18, 28, glow)
    px(d, 8, 25, '#f2c09a'); px(d, 24, 25, '#f2c09a')


def gardener_props(d, f):
    rect(d, 1, 22, 5, 30, '#8a8fa0'); rect(d, 2, 21, 4, 21, '#8a8fa0')  # gravestone
    rect(d, 2, 24, 4, 24, '#4a4f60'); rect(d, 2, 26, 2, 26, '#4a4f60'); rect(d, 4, 26, 4, 26, '#4a4f60')
    px(d, 27, 28, '#3f9a3f'); px(d, 28, 27, '#3f9a3f'); px(d, 29, 28, '#3f9a3f'); rect(d, 28, 28, 28, 30, '#3f9a3f')


DRAW = {
    'assets': (goblin, goblin_props),
    'liabilities': (cratchit, cratchit_props),
    'budgets': (cricket, cricket_props),
    'goals': (gardener, gardener_props),
}


def frame(advisor, mood, f):
    img, d = sky(advisor, f)
    body, props = DRAW[advisor]
    props(d, f)
    layer = Image.new('RGBA', (GRID, GRID), (0, 0, 0, 0))
    body(ImageDraw.Draw(layer), mood, f)
    dx, dy = shift(mood, f)
    img.paste(layer, (dx, dy), layer)
    extras(d, mood, f)
    big = img.convert('RGB').resize((GRID * SCALE, GRID * SCALE), Image.NEAREST)
    return big.quantize(colors=40, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def gif(advisor, mood):
    frames = [frame(advisor, mood, f) for f in range(FRAMES)]
    buf = io.BytesIO()
    frames[0].save(buf, format='GIF', save_all=True, append_images=frames[1:], duration=MS, loop=0, optimize=True)
    return buf.getvalue(), frames


def main():
    out = Path(__file__).resolve().parent.parent / 'src' / 'advisors' / 'art.generated.ts'
    lines = [
        '// Generated by e2e/make-advisors.py. Do not edit by hand.',
        "import type { AdvisorId, Mood } from './mood';",
        '',
        '/** 96x96 pixel-art GIFs as data URIs: four Advisors, four moods each. */',
        'export const ADVISOR_ART: Record<AdvisorId, Record<Mood, string>> = {',
    ]
    total = 0
    sheet = Image.new('RGB', (4 * 96 * FRAMES // 2, 4 * 96), '#000')
    for r, advisor in enumerate(ADVISORS):
        lines.append(f'  {advisor}: {{')
        for c, mood in enumerate(MOODS):
            data, frames = gif(advisor, mood)
            total += len(data)
            uri = 'data:image/gif;base64,' + base64.b64encode(data).decode('ascii')
            lines.append(f"    {mood}: '{uri}',")
            for k in (0, 1):
                sheet.paste(frames[k].convert('RGB'), ((c * 2 + k) * 96, r * 96))
        lines.append('  },')
    lines += ['};', '']
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text('\n'.join(lines), encoding='utf-8')
    print(f'wrote {out} ({total} bytes of GIF, 16 files)')
    if '--sheet' in sys.argv:
        path = sys.argv[sys.argv.index('--sheet') + 1]
        sheet.save(path)
        print('sheet', path)


if __name__ == '__main__':
    main()
