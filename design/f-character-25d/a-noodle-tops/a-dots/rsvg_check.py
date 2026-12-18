#!/usr/bin/env python3
"""Render svg/*.svg through librsvg into rsvg/*.png, the way GNOME Shell loads them: St's texture cache asks GdkPixbuf
for the file at a size, and GdkPixbuf hands SVG to librsvg's loader. Prints the librsvg version, per-file time and any
load errors. Writes only inside this folder."""
import gi, os, sys, time, json
gi.require_version('Rsvg', '2.0')
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import Rsvg, GdkPixbuf

here = os.path.dirname(os.path.abspath(__file__))
src, dst = os.path.join(here, 'svg'), os.path.join(here, 'rsvg')
os.makedirs(dst, exist_ok=True)
ver = f"{Rsvg.MAJOR_VERSION}.{Rsvg.MINOR_VERSION}.{Rsvg.MICRO_VERSION}"
report = {'librsvg': ver, 'files': {}}
# drop PNGs whose SVG is gone (build.js clears and rewrites svg/), so rsvg/ always matches svg/
for name in os.listdir(dst):
    if name.endswith('.png') and not os.path.exists(os.path.join(src, name[:-4].split('@')[0] + '.svg')):
        os.remove(os.path.join(dst, name))
def draw(name, h_px, out_name):
    t0 = time.perf_counter()
    pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(src, name), -1, h_px, True)
    pb.savev(os.path.join(dst, out_name), 'png', [], [])
    return pb.get_width(), pb.get_height(), (time.perf_counter() - t0) * 1000

for name in sorted(os.listdir(src)):
    if not name.endswith('.svg'):
        continue
    # figures at 520 px, heads and tweens at 320, tray icons at 48, 24 and 16, the small-size checks (sm-*) at 96 and 48
    multi = name.startswith('sm-') or name.startswith('tray')
    sizes = [48, 24, 16] if name.startswith('tray') else [96, 48] if name.startswith('sm-') else [320] if name.startswith(('head-', 'tween-')) else [520]
    try:
        for h_px in sizes:
            W, H, ms = draw(name, h_px, name[:-4] + ('@%d' % h_px if multi and h_px != 48 or name.startswith('sm-') else '') + '.png')
        report['files'][name] = {'ms': round(ms, 1), 'px': [W, H]}
        print(f"{name:36s} {W}x{H}  {ms:6.1f} ms")
    except Exception as e:
        report['files'][name] = {'error': str(e)}
        print(f"{name:36s} ERROR {e}", file=sys.stderr)
json.dump(report, open(os.path.join(dst, 'report.json'), 'w'), indent=1)
print('librsvg', ver)
