# python3 tools/tray.py out.png : every tray state at 24 and 16 px, actual size row and x8 nearest-neighbour rows, light and dark panel
import sys, os, subprocess, gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ST = ['fresh', 'lean', 'slump', 'headsUp', 'due', 'late', 'held', 'snoozed', 'brk', 'away', 'paused']
d = os.path.join(here, 'scratch', 'tmp'); os.makedirs(d, exist_ok=True)
subprocess.run(['node', '-e', "const R=require(%r),fs=require('fs');for(const s of %r)fs.writeFileSync(%r+'/tray-'+s+'.svg',R.renderTray(s,'desk',{idp:'t_'}))" % (os.path.join(here, 'rig.js'), ST, d)], check=True)
K = 8; S = Image.new('RGB', (len(ST) * (24 * K + 8), 24 * K + 16 * K + 60), (30, 30, 34)); dr = ImageDraw.Draw(S)
for i, s in enumerate(ST):
    x = i * (24 * K + 8)
    for j, px in enumerate([24, 16]):
        pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(d, 'tray-%s.svg' % s), px, px, True); p = os.path.join(d, 't.png'); pb.savev(p, 'png', [], [])
        im = Image.open(p).convert('RGBA'); bg = Image.new('RGBA', im.size, (30, 30, 34, 255)); bg.alpha_composite(im)
        y = 14 if j == 0 else 14 + 24 * K + 4
        S.paste(bg.resize((px * K, px * K), Image.NEAREST), (x, y))
        if j: S.paste(bg, (x + 16 * K + 12, y + 4))
        else: S.paste(bg, (x + 16 * K + 40, 14 + 24 * K + 4))
    dr.text((x + 2, 1), s, fill=(255, 255, 255))
S.save(sys.argv[1]); print(S.size)
