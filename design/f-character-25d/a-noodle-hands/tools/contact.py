# python3 tools/contact.py out.png name1,name2,... [cols]  : contact sheet from rsvg/*.png on the stage colour
import sys, os
from PIL import Image
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
names = sys.argv[2].split(','); cols = int(sys.argv[3]) if len(sys.argv) > 3 else 6
ims = [Image.open(os.path.join(here, 'rsvg', n + '.png')).convert('RGBA') for n in names]
w = max(i.width for i in ims); h = ims[0].height; rows = (len(ims) + cols - 1) // cols
S = Image.new('RGB', (w * cols, h * rows), (58, 40, 70))
for k, i in enumerate(ims): S.paste(i, ((k % cols) * w, (k // cols) * h), i)
S.save(sys.argv[1]); print(S.size)
