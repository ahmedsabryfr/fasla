# head crops at 96 and 48 px: today (old rig) / full / small, upscaled x4 nearest
import sys, os, json, subprocess, gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
poses = sys.argv[2].split(',')
heads = json.loads(subprocess.check_output(['node', '-e', '''
const R=require("./rig.js"),O=require("../../a-noodle-hands/rig.js"),fs=require("fs");const o={};
for(const p of process.argv[1].split(",")){o[p]=R.POSES[p].head;fs.writeFileSync("scratch/old-"+p+".svg",O.render(p,"desk",{idp:"n_"}));}
console.log(JSON.stringify(o))''', sys.argv[2]], cwd=here))
def load(path, h):
    pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(path, -1, h, True); t = path + '.%d.png' % h; pb.savev(t, 'png', [], []); im = Image.open(t).convert('RGBA'); os.remove(t); return im
rows = []
for h in (96, 48):
    k = h / 262.0; box = 34
    for src in ('old', 'full', 'small'):
        tiles = []
        for p in poses:
            path = os.path.join(here, 'scratch', 'old-%s.svg' % p) if src == 'old' else os.path.join(here, 'svg', 'sm-%s-%s.svg' % (p, src))
            im = load(path, h); cx, cy = heads[p][0] * k, (heads[p][1] + 12) * k; r = box * k
            bg = Image.new('RGB', im.size, (58, 40, 70)); bg.paste(im, (0, 0), im)
            c = bg.crop((int(cx - r), int(cy - r), int(cx + r), int(cy + r)))
            tiles.append(c.resize((c.width * (4 if h == 96 else 8), c.height * (4 if h == 96 else 8)), Image.NEAREST))
        rows.append((('%s @%d' % (src, h)), tiles))
W = sum(t.width + 4 for t in rows[0][1]); H = sum(r[1][0].height + 16 for r in rows)
S = Image.new('RGB', (W, H), (20, 12, 24)); d = ImageDraw.Draw(S); y = 0
for lab, tiles in rows:
    d.text((2, y + 2), lab + '   ' + ' / '.join(poses), fill=(255, 255, 255)); x = 0
    for t in tiles: S.paste(t, (x, y + 14)); x += t.width + 4
    y += tiles[0].height + 16
S.save(sys.argv[1]); print(S.size)
