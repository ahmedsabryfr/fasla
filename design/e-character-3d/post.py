"""Tint the rendered frames: base.png + mask.png (+ hat.png) -> tint_<outfit>.png, no re-rendering.

Run after noodle3d.py:  blender --background --python post.py
(Blender's Python is used only because it ships numpy; nothing here touches the 3D scene.)

The tint is a gradient map, the same maths the page runs live in tint.js:
  L = luminance of the neutral-grey base pixel
  colour = shade -> body -> highlight, picked by L (stops calibrated once from the neutral pose)
  out = sum(mask_k * colour_k(L)) + (1 - sum(mask_k)) * base      (fixed parts stay as rendered)
The hat layer is tinted the same way and laid over the tinted body.
"""
import os, sys, json, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: F401  (image loading)

HERE = os.path.dirname(os.path.abspath(__file__))
R = os.path.join(HERE, 'renders')

def read_png(path):
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1].copy()

import zlib, struct
def write_png(path, arr):
    arr = np.clip(np.round(arr * 255), 0, 255).astype(np.uint8)
    h, w, c = arr.shape
    raw = b''.join(b'\x00' + arr[y].tobytes() for y in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6 if c == 4 else 2, 0, 0, 0)) +
                chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

def hexrgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)
def shade(h, f):
    c = hexrgb(h)
    return c * (1 + f) if f < 0 else c + (1 - c) * f

FLAV = {'egg': ('#ef9a3c', '#ffc95c', '#fff4cf'), 'spinach': ('#5fa646', '#9fd872', '#eafadb'), 'ink': ('#514a5a', '#77707f', '#b9b2c2'),
        'tomato': ('#e05a44', '#ff8d6e', '#ffdccf'), 'wheat': ('#b47d4b', '#ddab74', '#f7e3c6')}
OUTFITS = {
    'desk':   {'skin': 'egg',     'top': '#7ef0c4', 'bottom': '#4d6ea8', 'shoes': '#ff6f61', 'hat': None},
    'hoodie': {'skin': 'spinach', 'top': '#c792ea', 'bottom': '#4a3a52', 'shoes': '#fff2e0', 'hat': '#ff6f61'},
    'knit':   {'skin': 'ink',     'top': '#fff2e0', 'bottom': '#9a6440', 'shoes': '#ffc95c', 'hat': None},
    'tomato': {'skin': 'tomato',  'top': '#fff2e0', 'bottom': '#3d6b8f', 'shoes': '#7ef0c4', 'hat': None},
    'wheat':  {'skin': 'wheat',   'top': '#7ef0c4', 'bottom': '#4a3a52', 'shoes': '#ff6f61', 'hat': '#3d6b8f'},
}
def ramp_skin(name): return [hexrgb(c) for c in FLAV[name]]
def ramp_cloth(h): return [shade(h, -0.32), hexrgb(h), shade(h, 0.38)]

def lum(rgb): return rgb[..., 0] * 0.2126 + rgb[..., 1] * 0.7152 + rgb[..., 2] * 0.0722

def gradient(L, stops, ramp):
    lo, mid, hi = stops
    d, m, h = ramp
    t1 = np.clip((L - lo) / (mid - lo), 0, 1)[..., None]
    t2 = np.clip((L - mid) / (hi - mid), 0, 1)[..., None]
    below = np.clip(L / lo, 0, 1)[..., None]           # deeper than the shade stop: darken the shade colour
    c = np.where((L < mid)[..., None], d + (m - d) * t1, m + (h - m) * t2)
    return np.where((L < lo)[..., None], d * (0.45 + 0.55 * below), c)

def calibrate():
    b = read_png(os.path.join(R, 'stills', 'neutral', 'base.png'))
    m = read_png(os.path.join(R, 'stills', 'neutral', 'mask.png'))
    sel = (m[..., 0] > 0.98) & (b[..., 3] > 0.99)
    L = lum(b[..., :3])[sel]
    stops = [float(np.percentile(L, p)) for p in (3, 30, 93)]
    print('calibrated stops', stops)
    return stops

def tint(b, m, outfit, stops):
    L = lum(b[..., :3])
    o = OUTFITS[outfit]
    ramps = [ramp_skin(o['skin']), ramp_cloth(o['top']), ramp_cloth(o['bottom']), ramp_cloth(o['shoes'])]
    w = [m[..., 0], m[..., 1], m[..., 2], 1 - m[..., 3]]
    out = b.copy()
    tot = sum(w)
    acc = sum(wk[..., None] * gradient(L, stops, rk) for wk, rk in zip(w, ramps))
    out[..., :3] = acc + (1 - tot)[..., None] * b[..., :3]
    return out

def over(top, bot):
    """straight-alpha 'over'"""
    ta, ba = top[..., 3:4], bot[..., 3:4]
    oa = ta + ba * (1 - ta)
    rgb = (top[..., :3] * ta + bot[..., :3] * ba * (1 - ta)) / np.maximum(oa, 1e-6)
    return np.concatenate([rgb, oa], -1)

def tint_hat(hp, col, stops):
    h = read_png(hp)
    h[..., :3] = gradient(lum(h[..., :3]), stops, ramp_cloth(col))
    return h

def main():
    stops = calibrate()
    json.dump({'stops': stops, 'flav': FLAV, 'outfits': OUTFITS}, open(os.path.join(R, 'tint.json'), 'w'), indent=1)
    for d in sorted(glob.glob(os.path.join(R, 'stills', '*'))):
        b = read_png(os.path.join(d, 'base.png')); m = read_png(os.path.join(d, 'mask.png'))
        for name, o in OUTFITS.items():
            t = tint(b, m, name, stops)
            if o['hat']: t = over(tint_hat(os.path.join(d, 'hat.png'), o['hat'], stops), t)
            write_png(os.path.join(d, f'tint_{name}.png'), t)
        print('tinted', os.path.basename(d))
    L = os.path.join(R, 'loop_reach')
    for bp in sorted(glob.glob(os.path.join(L, 'base_*.png'))):
        i = bp[-6:-4]
        b = read_png(bp); m = read_png(os.path.join(L, f'mask_{i}.png'))
        write_png(os.path.join(L, f'tint_desk_{i}.png'), tint(b, m, 'desk', stops))
        t = over(tint_hat(os.path.join(L, f'hat_{i}.png'), OUTFITS['hoodie']['hat'], stops), tint(b, m, 'hoodie', stops))
        write_png(os.path.join(L, f'tint_hoodie_{i}.png'), t)
    print('loop tinted')

main()
