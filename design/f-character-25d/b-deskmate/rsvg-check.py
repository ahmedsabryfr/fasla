#!/usr/bin/env python3
"""Render SVG files through librsvg (the library GNOME Shell uses) to PNG, with timings.
usage: rsvg-check.py OUT_DIR SCALE file.svg [file.svg ...]
Prints one line per file: name, bytes, render ms, and any librsvg error."""
import sys, os, time
import gi
gi.require_version('Rsvg', '2.0')
from gi.repository import Rsvg
import re

out, scale = sys.argv[1], float(sys.argv[2])
os.makedirs(out, exist_ok=True)
for path in sys.argv[3:]:
    name = os.path.splitext(os.path.basename(path))[0]
    data = open(path, 'rb').read()
    try:
        # scale by rewriting the root width/height (pygobject has no cairo bridge here, so render via GdkPixbuf)
        def sc(m):
            return f'{m.group(1)}="{float(m.group(2)) * scale:g}"'
        head, rest = data.split(b'>', 1)
        head = re.sub(r'(width|height)="([\d.]+)"', sc, head.decode()).encode()
        t0 = time.perf_counter()
        h = Rsvg.Handle.new_from_data(head + b'>' + rest)
        pb = h.get_pixbuf()
        ms = (time.perf_counter() - t0) * 1000
        W, H = pb.get_width(), pb.get_height()
        pb.savev(os.path.join(out, name + '.png'), 'png', [], [])
        print(f'{name}\t{len(data)}\t{ms:.1f}ms\t{W}x{H}')
    except Exception as e:
        print(f'{name}\t{len(data)}\tERROR {e}')
