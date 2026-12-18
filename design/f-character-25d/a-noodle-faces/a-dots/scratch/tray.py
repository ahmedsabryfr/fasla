# tray sheet: rows 48 (x2), 24 (x8 nearest), 16 (x8 nearest), 16 (x2 smooth-ish), plus today's tray at 16 x8
import os, sys
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = ['fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'held', 'snoozed', 'brk', 'away', 'paused']
def im(n): return Image.open(os.path.join(here, 'rsvg', n)).convert('RGBA')
rows = [[im('tray-%s.png' % s).resize((96, 96), Image.LANCZOS) for s in S],
        [im('tray-%s@24.png' % s).resize((192, 192), Image.NEAREST) for s in S],
        [im('tray-%s@16.png' % s).resize((128, 128), Image.NEAREST) for s in S],
        [im('tray-%s@16.png' % s) for s in S]]
W = 11 * 196; H = sum(max(t.height for t in r) + 18 for r in rows)
O = Image.new('RGB', (W, H), (40, 28, 50)); d = ImageDraw.Draw(O); y = 0
for r in rows:
    for k, t in enumerate(r):
        bg = Image.new('RGB', t.size, (58, 40, 70) if r is not rows[3] else (30, 30, 30)); bg.paste(t, (0, 0), t); O.paste(bg, (k * 196, y + 16)); d.text((k * 196, y + 2), S[k], fill=(255, 255, 255))
    y += max(t.height for t in r) + 18
O.save(sys.argv[1]); print(O.size)
