#!/usr/bin/env python3
"""Replace Bluesky-licensed artwork with plain Viskoe images of the same size and format."""
import os, glob
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.join(ROOT, 'scripts/viskoe-art')
files = [f for f in glob.glob(os.path.join(ROOT, 'assets/images/**/*'), recursive=True)
         if f.lower().endswith(('.webp', '.png', '.jpg', '.jpeg'))]
files += glob.glob(os.path.join(ROOT, 'assets/illustrations/*.webp'))
files += glob.glob(os.path.join(ROOT, 'assets/kawaii*.png'))

def grad(w, h, top, bottom):
    img = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(h - 1, 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)))
    return img

for f in sorted(files):
    with Image.open(f) as src:
        w, h, mode = src.width, src.height, src.mode
    name = os.path.basename(f).lower()
    dark = 'dark' in name or 'dim' in name
    bg = grad(w, h, (46, 16, 101), (30, 10, 70)) if dark else grad(w, h, (250, 250, 252), (237, 233, 254))
    mark = Image.open(os.path.join(HERE, 'mark-lilac.png' if dark else 'mark-violet.png')).convert('RGBA')
    mh = int(min(w, h) * 0.32)
    mw = int(mark.width * mh / mark.height)
    mark = mark.resize((max(mw, 1), max(mh, 1)), Image.LANCZOS)
    out = bg.convert('RGBA')
    out.alpha_composite(mark, ((w - mark.width) // 2, (h - mark.height) // 2))
    if f.lower().endswith(('.jpg', '.jpeg')):
        out.convert('RGB').save(f, quality=88)
    elif f.lower().endswith('.webp'):
        out.save(f, 'WEBP', quality=85)
    else:
        out.save(f)
    print(f'{os.path.relpath(f, ROOT)}  {w}x{h}')
