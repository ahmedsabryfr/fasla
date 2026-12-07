# python3 tools/png.py in.svg out.png width [x y w h crop in px of the rendered image]
import sys, gi
gi.require_version('GdkPixbuf', '2.0')
from gi.repository import GdkPixbuf
pb = GdkPixbuf.Pixbuf.new_from_file_at_scale(sys.argv[1], int(sys.argv[3]), -1, True)
if len(sys.argv) > 7:
    x, y, w, h = map(int, sys.argv[4:8]); pb = pb.new_subpixbuf(x, y, w, h)
pb.savev(sys.argv[2], 'png', [], [])
print(pb.get_width(), pb.get_height())
