# python3 tools/small.py out.png px scale spec...   spec = pose[:lod]  renders each figure at px height through librsvg, scales x`scale` nearest-neighbour
import sys, os, subprocess, json, gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
from PIL import Image
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out, px, k = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); specs = sys.argv[4:]
tmpd = os.path.join(here, 'scratch', 'tmp'); os.makedirs(tmpd, exist_ok=True)
js = "const R=require(%r),fs=require('fs');for(const [i,s] of %s.entries()){const [kind,name,lod]=s.split(':');const o=lod==='small'?{lod}:{};const svg=kind==='tray'?R.renderTray(name,'desk',o):kind==='head'?R.renderHead(name,'desk',o):R.render(name,'desk',{noGround:false,...o});fs.writeFileSync(%r+'/'+i+'.svg',svg)}" % (os.path.join(here, 'rig.js'), json.dumps(specs), tmpd)
subprocess.run(['node', '-e', js], check=True)
tiles = []
for i, s in enumerate(specs):
    pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(tmpd, '%d.svg' % i), -1, px, True); p = os.path.join(tmpd, '%d.png' % i); pb.savev(p, 'png', [], [])
    im = Image.open(p).convert('RGBA'); bg = Image.new('RGBA', im.size, (58, 40, 70, 255)); bg.alpha_composite(im)
    tiles.append(bg.resize((im.width * k, im.height * k), Image.NEAREST))
W = sum(t.width + 6 for t in tiles); H = max(t.height for t in tiles)
S = Image.new('RGB', (W, H), (20, 12, 24)); x = 0
for t in tiles: S.paste(t, (x, 0)); x += t.width + 6
S.save(out); print(S.size)
