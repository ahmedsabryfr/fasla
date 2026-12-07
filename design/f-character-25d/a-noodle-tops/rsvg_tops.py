#!/usr/bin/env python3
"""Render svg/*.svg through librsvg into png/*.png, the way GNOME Shell loads them (GdkPixbuf's SVG loader is librsvg).
Heads at 240 px, figures at 400, the small checks (sm-*) at 96 and 48, tray icons at 24 and 16 (and 48 for display).
Also writes silhouettes: png/sil-<key>-<A|B>.png (the neutral head as one solid shape, 160 px) and
png/sil-<key>-<A|B>@24.png (the tray icon's). Prints the librsvg version, per-file time and any load errors into
png/report.json. Writes only inside this folder."""
import gi, os, sys, time, json
gi.require_version('Rsvg', '2.0')
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import Rsvg, GdkPixbuf

here = os.path.dirname(os.path.abspath(__file__))
src, dst = os.path.join(here, 'svg'), os.path.join(here, 'png')
os.makedirs(dst, exist_ok=True)
ver = f"{Rsvg.MAJOR_VERSION}.{Rsvg.MINOR_VERSION}.{Rsvg.MICRO_VERSION}"
only = sys.argv[1:]
rep_path = os.path.join(dst, 'report.json')
report = json.load(open(rep_path)) if only and os.path.exists(rep_path) else {'files': {}}
report['librsvg'] = ver

def sizes_for(n):
    if n.startswith('tray-'): return [48, 24, 16]
    if n.startswith('sm-'): return [96, 48]
    if n.startswith('fig-'): return [400]
    return [240]

def silhouette(pb, out):
    """solid dark shape from the alpha channel"""
    from PIL import Image
    w, h, n = pb.get_width(), pb.get_height(), pb.get_n_channels()
    im = Image.frombytes('RGBA' if n == 4 else 'RGB', (w, h), pb.get_pixels(), 'raw', 'RGBA' if n == 4 else 'RGB', pb.get_rowstride())
    a = im.split()[-1]
    sil = Image.new('RGBA', (w, h), (43, 16, 16, 0)); sil.putalpha(a.point(lambda v: 255 if v > 90 else 0))
    sil.save(out)

errors = 0
names = sorted(n for n in os.listdir(src) if n.endswith('.svg') and (not only or any(f'-{k}-' in n or f'-{k}.' in n for k in only)))
for name in names:
    base = name[:-4]
    try:
        t0 = time.perf_counter()
        for px in sizes_for(name):
            pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(src, name), -1, px, True)
            multi = len(sizes_for(name)) > 1
            pb.savev(os.path.join(dst, base + (f'@{px}' if multi else '') + '.png'), 'png', [], [])
            # silhouettes: the neutral big head and the 24 px tray "fresh" icon
            if name.startswith('head-') and base.count('-') == 2:
                silhouette(GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(src, name), -1, 160, True), os.path.join(dst, 'sil-' + base[5:] + '.png'))
            if name.startswith('tray-') and base.endswith('-fresh') and px == 24:
                silhouette(pb, os.path.join(dst, 'sil-' + base[5:-6] + '@24.png'))
        ms = (time.perf_counter() - t0) * 1000
        report['files'][name] = {'ms': round(ms, 1), 'px': [pb.get_width(), pb.get_height()]}
    except Exception as e:
        errors += 1
        report['files'][name] = {'error': str(e)}
        print(f"{name:40s} ERROR {e}", file=sys.stderr)
json.dump(report, open(rep_path, 'w'), indent=1)
ms = [v['ms'] for v in report['files'].values() if 'ms' in v]
print(f"librsvg {ver}: {len(names)} files rendered, {errors} errors; slowest {max(ms) if ms else 0:.1f} ms, mean {sum(ms) / max(1, len(ms)):.1f} ms per file (all sizes)")
