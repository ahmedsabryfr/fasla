# python3 scratch/cs.py out.png cols scale name,name,...   contact sheet from rsvg/ with labels, scaled (nearest if scale>1)
import sys, os
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out, cols, sc = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]); names = sys.argv[4].split(',')
ims = []
for n in names:
    im = Image.open(os.path.join(here, 'rsvg', n + '.png')).convert('RGBA')
    if sc != 1: im = im.resize((int(im.width * sc), int(im.height * sc)), Image.NEAREST if sc > 1 else Image.LANCZOS)
    ims.append((n, im))
w = max(i.width for _, i in ims) + 6; h = max(i.height for _, i in ims) + 16; rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (58, 40, 70)); d = ImageDraw.Draw(S)
for k, (n, i) in enumerate(ims):
    x, y = (k % cols) * w, (k // cols) * h; S.paste(i, (x, y + 14), i); d.text((x + 2, y + 1), n, fill=(255, 255, 255))
S.save(out); print(S.size)
