#!/usr/bin/env python3
"""python3 rsvg_png.py <dir>: load every <dir>/*.svg through GdkPixbuf (librsvg's loader, the way GNOME Shell loads
them) and write the PNGs listed in <dir>/pngs.json ([svg name, height px, png name]) into <dir>/png/.
Prints load errors; exits 1 if any file fails. Called by build.js; writes only inside <dir>."""
import gi, os, sys, json
gi.require_version('Rsvg', '2.0')
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import Rsvg, GdkPixbuf

d = sys.argv[1]
want = {}
for name, h, out in json.load(open(os.path.join(d, 'pngs.json'))):
    want.setdefault(name, []).append((h, out))
errors, n = [], 0
for f in sorted(os.listdir(d)):
    if not f.endswith('.svg'):
        continue
    name = f[:-4]
    try:
        GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(d, f), -1, 64, True)
        for h, out in want.get(name, []):
            pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(os.path.join(d, f), -1, h, True)
            pb.savev(os.path.join(d, 'png', out + '.png'), 'png', [], [])
        n += 1
    except Exception as e:
        errors.append(f'{f}: {e}')
for e in errors:
    print('ERROR', e)
print(f'librsvg {Rsvg.MAJOR_VERSION}.{Rsvg.MINOR_VERSION}.{Rsvg.MICRO_VERSION}: {n} SVGs loaded, {len(errors)} failed')
sys.exit(1 if errors else 0)
