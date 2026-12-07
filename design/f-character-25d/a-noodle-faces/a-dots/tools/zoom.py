# python3 tools/zoom.py out.png name:x,y,w,h [name:x,y,w,h ...]  crops (in viewBox units, canvas 0..200 x -12..250) of svg/<name>.svg, side by side at 8 px per unit
import sys, os, gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
from PIL import Image
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = 8; tiles = []
for spec in sys.argv[2:]:
    name, box = spec.split(':'); x, y, w, h = [float(v) for v in box.split(',')]
    pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(name if '/' in name else os.path.join(here, 'svg', name + '.svg'), 200 * K, -1, True)
    tmp = sys.argv[1] + '.tmp.png'; pb.savev(tmp, 'png', [], [])
    im = Image.open(tmp).convert('RGBA'); bg = Image.new('RGB', im.size, (58, 40, 70)); bg.paste(im, (0, 0), im)
    tiles.append(bg.crop((int(x * K), int((y + 12) * K), int((x + w) * K), int((y + 12 + h) * K)))); os.remove(tmp)
W = sum(t.width for t in tiles) + 8 * (len(tiles) - 1); H = max(t.height for t in tiles)
S = Image.new('RGB', (W, H), (20, 12, 24)); x = 0
for t in tiles: S.paste(t, (x, 0)); x += t.width + 8
S.save(sys.argv[1]); print(S.size)
