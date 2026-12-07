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
    if name.endswith('.png') and not os.path.exists(os.path.join(src, name[:-4] + '.svg')):
        os.remove(os.path.join(dst, name))
for name in sorted(os.listdir(src)):
    if not name.endswith('.svg'):
        continue
    h_px = 48 if name.startswith('tray') else 520
    t0 = time.perf_counter()
    try:
        pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(src, name), -1, h_px, True)
        W, H = pb.get_width(), pb.get_height()
        pb.savev(os.path.join(dst, name[:-4] + '.png'), 'png', [], [])
        ms = (time.perf_counter() - t0) * 1000
        report['files'][name] = {'ms': round(ms, 1), 'px': [W, H]}
        print(f"{name:32s} {W}x{H}  {ms:6.1f} ms")
    except Exception as e:
        report['files'][name] = {'error': str(e)}
        print(f"{name:32s} ERROR {e}", file=sys.stderr)
json.dump(report, open(os.path.join(dst, 'report.json'), 'w'), indent=1)
print('librsvg', ver)
