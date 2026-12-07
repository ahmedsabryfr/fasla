"""Noodle in 3D, built and rendered entirely by script (spike, design/e-character-3d).

Run:  blender --background --python noodle3d.py -- [--only NAME[,NAME]] [--quick] [--no-loop] [--no-outline]

Everything is generated: tube geometry swept along joint-driven curves (the 2D rig's
"quadratic through three joints", now in 3D), two-bone IK for elbows and knees with a
pole so they can't fold backwards, gloves built from a palm and finger capsules,
Noodle's face as decals projected onto the head in head space (so it can't slide when
the head tilts), poses as data with left/right made by mirroring the data.

Passes per frame (all Cycles, transparent film):
  base   tintable parts (skin, top, bottom, shoes) in a neutral grey; fixed parts
         (gloves, face, outline) in their real colours; soft contact shadow.
  mask   emission ids: R skin, G top, B bottom; fixed parts held out; shoes = the rest.
         Packed to mask.png as RGB = skin/top/bottom fraction, A = 1 - shoes fraction.
  truth  the same frame re-rendered with real outfit colours (reference for the tint).
  hat    the head accessory alone, the body held out, for overlaying.
"""
import bpy, bmesh, math, os, sys, time, json, zlib, struct
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.join(HERE, 'renders')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    if name in ARGS:
        i = ARGS.index(name)
        return ARGS[i + 1] if i + 1 < len(ARGS) and not ARGS[i + 1].startswith('--') else True
    return default

QUICK = bool(arg('--quick'))
DEBUG = bool(arg('--debug'))
OUTLINE = not arg('--no-outline')
RES = (500, 600)                       # 5:6, the 2D sheet's 200 x 240 viewBox
SAMPLES = 24 if QUICK else 96
MASK_SAMPLES = 16 if QUICK else 32
CAM_YAW = 20.0
PASSES = tuple(arg('--passes', 'base,mask,truth,hat').split(','))                         # degrees; mirrored poses mirror this too

# ------------------------------------------------------------------ colours
def lin(hexs):
    h = hexs.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c) + (1.0,)

INK, EYE, MOUTH, TONGUE, GLOVE = '#4a1a14', '#2b1010', '#8a2a22', '#ff8f7e', '#f3ede2'
FLAV = {   # from 01-hose.html: body, shade, highlight, blush
    'egg':     ('#ffc95c', '#ef9a3c', '#fff4cf', '#ff8f7e'),
    'spinach': ('#9fd872', '#5fa646', '#eafadb', '#ff8f7e'),
    'ink':     ('#77707f', '#514a5a', '#b9b2c2', '#ff8fa3'),
    'tomato':  ('#ff8d6e', '#e05a44', '#ffdccf', '#d93a3a'),
    'wheat':   ('#ddab74', '#b47d4b', '#f7e3c6', '#ff8f7e'),
}
OUTFITS = {   # same garment geometry (tee + trousers); only colours change, which is all a tint can do
    'desk':   {'skin': 'egg',     'top': '#7ef0c4', 'bottom': '#4d6ea8', 'shoes': '#ff6f61', 'hat': None},
    'hoodie': {'skin': 'spinach', 'top': '#c792ea', 'bottom': '#4a3a52', 'shoes': '#fff2e0', 'hat': '#ff6f61'},
    'knit':   {'skin': 'ink',     'top': '#fff2e0', 'bottom': '#9a6440', 'shoes': '#ffc95c', 'hat': None},
    'tomato': {'skin': 'tomato',  'top': '#fff2e0', 'bottom': '#3d6b8f', 'shoes': '#7ef0c4', 'hat': None},
    'wheat':  {'skin': 'wheat',   'top': '#7ef0c4', 'bottom': '#4a3a52', 'shoes': '#ff6f61', 'hat': '#3d6b8f'},
}

# ------------------------------------------------------------------ dimensions (1 unit = 100 px of the 2D sheet)
HEAD_R = 0.27
TORSO_R = 0.16
ARM_R = 0.05
LEG_R = 0.058
UPPER, FORE = 0.40, 0.38
THIGH, SHIN = 0.36, 0.36
SLEEVE_R = ARM_R + 0.024
TOP_R = TORSO_R + 0.014
SEAT_R = TORSO_R + 0.009
TROUSER_R = LEG_R + 0.026
HULL_W = 0.0105

# ------------------------------------------------------------------ small vector helpers
V = lambda *a: Vector(a[0] if len(a) == 1 else a)
def nrm(v): v = Vector(v); return v.normalized() if v.length > 1e-9 else Vector((0, 0, 1))
def lerp(a, b, t): return a + (b - a) * t

def quad_thru(a, m, b):
    """the 2D rig's curve: a quadratic from a to b that passes through m at t = .5"""
    c = 2 * m - (a + b) / 2
    return lambda t: (1 - t) ** 2 * a + 2 * (1 - t) * t * c + t * t * b

def sample(f, t0, t1, n):
    return [f(t0 + (t1 - t0) * i / (n - 1)) for i in range(n)]

def catmull(pts, n_per=6):
    """smooth a polyline through its points"""
    if len(pts) < 3: return [lerp(pts[0], pts[-1], i / (n_per)) for i in range(n_per + 1)]
    P = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n_per):
            t = k / n_per
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-1].copy())
    return out

# ------------------------------------------------------------------ mesh accumulation
class Geo:
    def __init__(self): self.parts = {}
    def add(self, key, verts, faces, flip=False):
        Vs, Fs = self.parts.setdefault(key, ([], []))
        o = len(Vs); Vs.extend([tuple(v) for v in verts])
        Fs.extend([tuple(o + i for i in (reversed(f) if flip else f)) for f in faces])

def tube(geo, key, pts, radius, cap0='round', cap1='round', segs=28, hem=None):
    """sweep a circle along pts (parallel transport frames). radius: float or f(u) with u in 0..1 by index."""
    n = len(pts)
    rad = (lambda u: radius) if not callable(radius) else radius
    tans = []
    for i in range(n):
        a = pts[max(i - 1, 0)]; b = pts[min(i + 1, n - 1)]
        tans.append(nrm(b - a))
    up = Vector((0, 0, 1)) if abs(tans[0].z) < 0.9 else Vector((1, 0, 0))
    nor = nrm(up - tans[0] * up.dot(tans[0]))
    frames = []
    for i in range(n):
        if i:
            q = tans[i - 1].rotation_difference(tans[i]); nor = q @ nor
            nor = nrm(nor - tans[i] * nor.dot(tans[i]))
        frames.append((nor.copy(), tans[i].cross(nor)))
    verts, faces, rings = [], [], []
    def ring(c, t, nr, bn, r):
        idx = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            verts.append(c + (nr * math.cos(a) + bn * math.sin(a)) * r); idx.append(len(verts) - 1)
        return idx
    # cap 0 rings (hemisphere), body, cap 1
    CAPN = 7
    if cap0 == 'round':
        r0 = rad(0.0); nr, bn = frames[0]
        verts.append(pts[0] - tans[0] * r0); pole0 = len(verts) - 1
        for k in range(1, CAPN):
            a = math.pi / 2 * k / CAPN
            rings.append(ring(pts[0] - tans[0] * r0 * math.cos(a), tans[0], nr, bn, r0 * math.sin(a)))
    for i in range(n):
        nr, bn = frames[i]; rings.append(ring(pts[i], tans[i], nr, bn, rad(i / (n - 1))))
    if cap1 == 'round':
        r1 = rad(1.0); nr, bn = frames[-1]
        for k in range(CAPN - 1, 0, -1):
            a = math.pi / 2 * k / CAPN
            rings.append(ring(pts[-1] + tans[-1] * r1 * math.cos(a), tans[-1], nr, bn, r1 * math.sin(a)))
        verts.append(pts[-1] + tans[-1] * r1); pole1 = len(verts) - 1
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            k2 = (k + 1) % segs
            faces.append((a[k], a[k2], b[k2], b[k]))
    if cap0 == 'round':
        for k in range(segs): faces.append((pole0, rings[0][(k + 1) % segs], rings[0][k]))
    if cap1 == 'round':
        for k in range(segs): faces.append((rings[-1][k], rings[-1][(k + 1) % segs], pole1))
    geo.add(key, verts, faces)
    if hem is not None:   # a rolled hem: a torus at the open end
        i = 0 if hem == 0 else n - 1
        torus(geo, key, pts[i], tans[i], rad(i / (n - 1)), 0.011)

def torus(geo, key, c, axis, R, r, segs=28, rsegs=10):
    axis = nrm(axis); up = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    u = nrm(up - axis * up.dot(axis)); w = axis.cross(u)
    verts, faces = [], []
    for i in range(segs):
        a = 2 * math.pi * i / segs; d = u * math.cos(a) + w * math.sin(a)
        for j in range(rsegs):
            b = 2 * math.pi * j / rsegs
            verts.append(c + d * (R + r * math.cos(b)) + axis * r * math.sin(b))
    for i in range(segs):
        for j in range(rsegs):
            i2, j2 = (i + 1) % segs, (j + 1) % rsegs
            faces.append((i * rsegs + j, i2 * rsegs + j, i2 * rsegs + j2, i * rsegs + j2))
    geo.add(key, verts, faces)

def ellipsoid(geo, key, c, radii, M=None, us=32, vs=18, flip=False):
    M = M or Matrix.Identity(3)
    verts, faces = [], []
    verts.append(c + M @ Vector((0, 0, -radii[2])))
    for j in range(1, vs):
        th = math.pi * j / vs - math.pi / 2
        for i in range(us):
            ph = 2 * math.pi * i / us
            verts.append(c + M @ Vector((radii[0] * math.cos(th) * math.cos(ph), radii[1] * math.cos(th) * math.sin(ph), radii[2] * math.sin(th))))
    verts.append(c + M @ Vector((0, 0, radii[2])))
    top = len(verts) - 1
    for i in range(us): faces.append((0, 1 + (i + 1) % us, 1 + i))
    for j in range(vs - 2):
        for i in range(us):
            a = 1 + j * us + i; b = 1 + j * us + (i + 1) % us
            faces.append((a, b, b + us, a + us))
    base = 1 + (vs - 2) * us
    for i in range(us): faces.append((base + i, base + (i + 1) % us, top))
    geo.add(key, verts, faces, flip=flip)

# ------------------------------------------------------------------ IK
def two_bone(S, H, pole, a, b, stretch=1.0):
    a *= stretch; b *= stretch
    d = H - S; L = d.length; dn = nrm(d)
    if L > (a + b) * 0.999:
        print(f'  ik: target out of reach by {L - (a + b):.3f}, clamped'); L = (a + b) * 0.999; H = S + dn * L
    x = (a * a - b * b + L * L) / (2 * L); hgt = math.sqrt(max(a * a - x * x, 0))
    p = Vector(pole); p = nrm(p - dn * p.dot(dn))
    return S + dn * x + p * hgt, H

# ------------------------------------------------------------------ gloves (hand space: +X fingers, +Y thumb side, +Z palm normal)
HANDS = {   # (spread deg, [curl1, curl2] per finger index..pinky, thumb (out deg, curl1, curl2))
    'open':  dict(spread=11, curl=[(8, 8)] * 3, thumb=(48, 8, 12)),
    'flat':  dict(spread=3, curl=[(0, 0)] * 3, thumb=(22, 0, 4)),
    'palm':  dict(spread=7, curl=[(-24, -18)] * 3, thumb=(42, 0, 4)),
    'fist':  dict(spread=2, curl=[(100, 105)] * 3, thumb=(18, 55, 45)),
    'grip':  dict(spread=3, curl=[(62, 70)] * 3, thumb=(40, 35, 25)),
    'point': dict(spread=4, curl=[(0, 0), (100, 105), (100, 105)], thumb=(18, 55, 45)),
}
def glove(geo, H, F, Np, hsign, shape, size=1.0, key='glove'):
    """H wrist position; F finger direction; Np palm normal; hsign +1 right-handed frame (screen-right arm)."""
    F = nrm(F); Np = nrm(Np - F * Np.dot(F)); T = Np.cross(F) * hsign
    M = Matrix((F, T, Np)).transposed()            # columns
    det_neg = M.determinant() < 0
    k = size
    loc = lambda p: H + M @ (Vector(p) * k)
    spec = HANDS[shape]
    # palm: a rounded block
    ellipsoid(geo, key, loc((0.075, 0, 0)), (0.080 * k, 0.070 * k, 0.040 * k), M, flip=det_neg)
    # three fingers
    lens = [(0.066, 0.056), (0.074, 0.060), (0.064, 0.052)]
    ys = [0.040, 0.0, -0.040]
    for i in range(3):
        sp = math.radians(spec['spread'] * (1 - i))                  # fan out around the middle finger
        d0 = Vector((math.cos(sp), math.sin(sp), 0))
        c1, c2 = [math.radians(c) for c in spec['curl'][i]]
        p0 = Vector((0.125, ys[i], 0.004))
        dir1 = d0 * math.cos(c1) + Vector((0, 0, 1)) * math.sin(c1)
        dir2 = d0 * math.cos(c1 + c2) + Vector((0, 0, 1)) * math.sin(c1 + c2)
        p1 = p0 + dir1 * lens[i][0]; p2 = p1 + dir2 * lens[i][1]
        pts = catmull([p0 - dir1 * 0.02, p0, p1, p2], 5)
        tube(geo, key, [loc(p) for p in pts], 0.025 * k, segs=18)
    # thumb: from the side of the palm, out towards +Y, curls across the palm (+Z, then -Y)
    out, c1, c2 = spec['thumb']
    o = math.radians(out)
    d0 = Vector((math.cos(o), math.sin(o), 0.25)).normalized()
    across = Vector((0.25, -0.55, 1)).normalized()
    c1, c2 = math.radians(c1), math.radians(c2)
    p0 = Vector((0.045, 0.058, 0.012))
    dir1 = nrm(d0 * math.cos(c1) + across * math.sin(c1)); dir2 = nrm(d0 * math.cos(c1 + c2) + across * math.sin(c1 + c2))
    p1 = p0 + dir1 * 0.052; p2 = p1 + dir2 * 0.046
    tube(geo, key, [loc(p) for p in catmull([p0 - dir1 * 0.02, p0, p1, p2], 5)], 0.026 * k, segs=18)

def cuff(geo, H, tan):
    """the flared cuff at the end of the forearm, along the forearm"""
    tan = nrm(tan)
    pts = [H - tan * (0.066 * (1 - i / 7)) + tan * 0.010 for i in range(8)]
    tube(geo, 'glove', pts, lambda u: ARM_R + 0.004 + 0.018 * (1 - u) ** 1.5, cap0='open', cap1='open', segs=28)
    torus(geo, 'glove', pts[0], tan, ARM_R + 0.021, 0.008)

# ------------------------------------------------------------------ head and face (head space: -Y forward, Z up, X screen right; face units R = 14)
FU = HEAD_R / 14.0
def on_head(u, v, lift=0.0):
    x, z = u * FU, -v * FU
    y = -math.sqrt(max(HEAD_R ** 2 - x * x - z * z, 0))
    return Vector((x, y, z)).normalized() * (HEAD_R + lift)

def decal(geo, key, Mh, poly, lift=0.004, dome=0.0, depth=0.012):
    """a thin slab lying on the head surface; poly in face units"""
    cu = sum(p[0] for p in poly) / len(poly); cv = sum(p[1] for p in poly) / len(poly)
    verts = [Mh @ on_head(cu, cv, lift + dome)]
    for (u, v) in poly: verts.append(Mh @ on_head(u, v, lift))
    verts.append(Mh @ on_head(cu, cv, -depth))
    for (u, v) in poly: verts.append(Mh @ on_head(u, v, -depth))
    n = len(poly); faces = []
    for i in range(n):
        j = (i + 1) % n
        faces.append((0, 1 + i, 1 + j))
        faces.append((n + 1, n + 2 + j, n + 2 + i))
        faces.append((1 + i, n + 2 + i, n + 2 + j, 1 + j))
    # orientation: make the top face point outwards
    a, b, c = Vector(verts[0]), Vector(verts[1]), Vector(verts[2])
    out = (Mh.to_3x3() @ on_head(cu, cv)).normalized()
    flip = (b - a).cross(c - a).dot(out) < 0
    geo.add(key, verts, faces, flip=flip)

def stroke(geo, key, Mh, path, w=0.75, lift=0.002):
    pts = [Mh @ on_head(u, v, lift) for (u, v) in path]
    tube(geo, key, pts, w * FU, segs=12)

def qpath(a, c, b, n=12):
    return [((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]) for t in [i / (n - 1) for i in range(n)]]

def ellipse_poly(cx, cy, rx, ry, n=28):
    return [(cx + rx * math.cos(2 * math.pi * i / n), cy + ry * math.sin(2 * math.pi * i / n)) for i in range(n)]

def face(geo, Mh, f):
    eyes, mouth = f.get('eyes', 'open'), f.get('mouth', 'smile'); lx, ly = f.get('look', (0, 0))
    for sx in (-1, 1):   # blush
        decal(geo, 'blush', Mh, ellipse_poly(sx * 9.0, 3.4, 2.7, 1.6), lift=0.0025)
    for sx in (-1, 1):
        x, y = sx * 5.2 + lx, -1.2 + ly
        if eyes in ('open', 'wide', 'droopy'):
            rx, ry = (2.9, 3.8) if eyes == 'wide' else (2.5, 3.3)
            poly = ellipse_poly(x, y, rx, ry)
            if eyes == 'droopy':
                cut = y + 0.2
                poly = [(u, max(v, cut)) for (u, v) in poly]
                stroke(geo, 'eye', Mh, [(x - 3.2, cut), (x + 3.2, cut)], w=0.62)
            decal(geo, 'eye', Mh, poly, lift=0.004, dome=0.006)
            if eyes != 'droopy':
                g = Mh @ on_head(x + 0.9, y - 1.3, 0.010)
                ellipsoid(geo, 'glint', g, (0.9 * FU,) * 3, us=12, vs=8)
        elif eyes == 'happy':
            stroke(geo, 'eye', Mh, qpath((x - 2.6, y + 1), (x, y - 3), (x + 2.6, y + 1)), w=0.9)
        elif eyes == 'shut':
            stroke(geo, 'eye', Mh, qpath((x - 2.6, y - 0.2), (x, y + 2.2), (x + 2.6, y - 0.2)), w=0.85)
        elif eyes == 'squeeze':
            a, b = (-2.4, 2.4) if sx < 0 else (2.4, -2.4)
            stroke(geo, 'eye', Mh, catmull_2d([(x + a, y - 2.2), (x + b, y), (x + a, y + 2.2)]), w=0.85)
    if mouth == 'smile':
        stroke(geo, 'eye', Mh, qpath((-2.6, 3.8), (0, 6.6), (2.6, 3.8)), w=0.8)
    elif mouth == 'flat':
        stroke(geo, 'eye', Mh, [(-2.0, 4.8), (2.0, 4.8)], w=0.8)
    elif mouth == 'big':
        poly = qpath((-3.4, 3.4), (0, 3.9), (3.4, 3.4), 8)[:-1] + qpath((3.4, 3.4), (3, 8.6), (0, 8.6), 8)[:-1] + qpath((0, 8.6), (-3, 8.6), (-3.4, 3.4), 8)[:-1]
        decal(geo, 'mouth', Mh, poly, lift=0.003)
        tongue = qpath((-1.6, 7.4), (0, 6.2), (1.6, 7.4), 8)[:-1] + qpath((1.6, 7.4), (0, 8.4), (-1.6, 7.4), 8)[:-1]
        decal(geo, 'tongue', Mh, tongue, lift=0.0045)
    elif mouth == 'o':
        decal(geo, 'mouth', Mh, ellipse_poly(0, 5, 1.5, 1.9), lift=0.003)

def catmull_2d(pts):
    # tiny helper: a polyline with a sharp middle stays sharp; just densify
    out = []
    for a, b in zip(pts, pts[1:]):
        for i in range(6): out.append((a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6))
    out.append(pts[-1]); return out

def dome(geo, key, Mh, c, rx, rz, z0, us=48, vs=16):
    """the part of an ellipsoid (head space centre c, radii rx, rx, rz) above local height z0, open at the bottom"""
    th0 = math.asin(max(min(z0 / rz, 1), -1))
    verts, faces = [], []
    for j in range(vs):
        th = th0 + (math.pi / 2 - th0) * j / vs
        for i in range(us):
            ph = 2 * math.pi * i / us
            verts.append(Mh @ (c + Vector((rx * math.cos(th) * math.cos(ph), rx * math.cos(th) * math.sin(ph), rz * math.sin(th)))))
    verts.append(Mh @ (c + Vector((0, 0, rz)))); top = len(verts) - 1
    for j in range(vs - 1):
        for i in range(us):
            a = j * us + i; b = j * us + (i + 1) % us
            faces.append((a, b, b + us, a + us))
    base = (vs - 1) * us
    for i in range(us): faces.append((base + i, base + (i + 1) % us, top))
    geo.add(key, verts, faces)

def beanie(geo, Mh):
    """the head accessory, built in head space so it rides the head's tilt"""
    zb = 0.125
    dome(geo, 'hat', Mh, Vector((0, 0, 0.0)), HEAD_R + 0.024, HEAD_R + 0.05, zb)
    rb = math.sqrt(HEAD_R ** 2 - zb ** 2) + 0.018
    torus(geo, 'hat', Mh @ Vector((0, 0, zb + 0.01)), Mh.to_3x3() @ Vector((0, 0, 1)), rb, 0.042, segs=48, rsegs=14)
    ellipsoid(geo, 'hat', Mh @ Vector((0, 0, HEAD_R + 0.10)), (0.062, 0.062, 0.058), Mh.to_3x3(), us=20, vs=12)

# ------------------------------------------------------------------ the figure from a pose
def body_point(pose, t):
    a, m, b = [Vector(p) for p in pose['torso']]
    return quad_thru(a, m, b)(t)

def head_matrix(pose):
    top = Vector(pose['torso'][0])
    pitch, roll, yaw = [math.radians(v) for v in pose.get('head', {}).get('rot', (0, 0, 0))]
    R = (Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(roll, 3, 'Y') @ Matrix.Rotation(pitch, 3, 'X'))
    off = Vector(pose.get('head', {}).get('off', (0, 0, 0)))
    c = top + off + R @ Vector((0, 0, 0.30))
    return Matrix.Translation(c) @ R.to_4x4()

def build(pose, outfit_geo=('tee', 'trousers'), hat=False):
    geo = Geo()
    Mh = head_matrix(pose)
    a, m, b = [Vector(p) for p in pose['torso']]
    tor = quad_thru(a, m, b)
    tpts = sample(tor, 0, 1, 26)
    tube(geo, 'skin', tpts, TORSO_R, segs=40)
    top_style, bot_style = outfit_geo
    if top_style == 'tee':
        tube(geo, 'top', sample(tor, 0, 0.80, 22), TOP_R, cap0='round', cap1='open', segs=40, hem=1)
    if bot_style == 'trousers':
        tube(geo, 'bottom', sample(tor, 0.74, 1.0, 10), SEAT_R, cap0='open', cap1='round', segs=40)
    # head
    ellipsoid(geo, 'skin', Mh @ Vector((0, 0, 0)), (HEAD_R,) * 3, Mh.to_3x3(), us=56, vs=32)
    face(geo, Mh, pose.get('face', {}))
    if hat: beanie(geo, Mh)
    joints = {}
    # arms
    for side in ('L', 'R'):
        A = pose['arms'][side]; sx = -1 if side == 'L' else 1
        S = Vector(A['s']) if 's' in A else body_point(pose, 0.24) + Vector((sx * 0.135, 0.0, 0.0))
        if A.get('space') == 'head':
            Hn = Mh @ Vector(A['h']); Fd = Mh.to_3x3() @ Vector(A['f']); Np = Mh.to_3x3() @ Vector(A['n'])
        else:
            Hn = Vector(A['h']); Fd = Vector(A['f']); Np = Vector(A['n'])
        E, H = two_bone(S, Hn, A.get('pole', (sx, 0.4, -0.3)), UPPER, FORE, A.get('stretch', 1.0))
        arm = quad_thru(S, E, H)
        pts = sample(arm, 0, 1, 26)
        tube(geo, 'skin', pts[:-1], ARM_R, cap1='open', segs=20)
        if top_style == 'tee':
            tube(geo, 'top', sample(arm, 0, 0.30, 8), SLEEVE_R, cap0='round', cap1='open', segs=24, hem=1)
        tan = nrm(pts[-1] - pts[-3])
        cuff(geo, H, tan)
        glove(geo, H + tan * 0.0, Fd, Np, 1 if side == 'R' else -1, A.get('hand', 'open'), A.get('size', 1.0),
              key='dbg_' + side if DEBUG else 'glove')
        joints[side] = (S, E, H)
    # legs
    for side in ('L', 'R'):
        Lg = pose['legs'][side]; sx = -1 if side == 'L' else 1
        hip = Vector(Lg['hip']); foot = Vector(Lg['foot'])
        K, Fo = two_bone(hip, foot, Lg.get('pole', (0, -1, 0)), THIGH, SHIN)
        leg = quad_thru(hip, K, Fo)
        tube(geo, 'skin', sample(leg, 0, 1, 20), LEG_R, segs=20)
        if bot_style == 'trousers':
            tube(geo, 'bottom', sample(leg, 0, 0.84, 16), TROUSER_R, cap0='round', cap1='open', segs=24, hem=1)
        toe = nrm(Vector(Lg.get('toe', (sx * 0.15, -1, 0))))
        yaw = math.atan2(toe.x, -toe.y)
        Ms = Matrix.Rotation(yaw, 3, 'Z')
        ellipsoid(geo, 'shoes', Fo + Ms @ Vector((0, -0.045, -0.005)), (0.085, 0.125, 0.062), Ms, us=32, vs=16)
    return geo

# ------------------------------------------------------------------ poses (body space: X screen right, -Y towards the viewer, Z up; arms named by screen side)
T0 = [(0, 0, 1.54), (0, 0, 1.18), (0, 0, 0.84)]
def legs(dx=0.0, bend=0.0):
    return {'L': {'hip': (-0.08 + dx, 0, 0.78), 'foot': (-0.10 + dx, -0.02 + bend * 0.2, 0.065 + 0), 'toe': (-0.18, -1, 0)},
            'R': {'hip': (0.08 + dx, 0, 0.78), 'foot': (0.10 + dx, -0.02 + bend * 0.2, 0.065), 'toe': (0.18, -1, 0)}}
def hang(side, z=0.80):
    sx = -1 if side == 'L' else 1
    return {'h': (sx * 0.29, -0.03, z), 'pole': (sx * 0.6, 0.6, 0.1), 'hand': 'open', 'f': (sx * 0.12, -0.05, -1), 'n': (-sx, 0.15, 0)}

P = {}
P['neutral'] = {'yaw': 0, 'torso': T0, 'head': {'rot': (0, 0, 6)},
    'arms': {'L': hang('L'), 'R': hang('R')}, 'legs': legs(), 'face': {'eyes': 'open', 'mouth': 'smile'}}
P['reach'] = {'yaw': 0, 'torso': [(0, 0, 1.60), (0, 0, 1.21), (0, 0, 0.84)], 'head': {'rot': (10, 0, 6)},
    'arms': {'L': {'h': (-0.40, -0.04, 2.18), 'pole': (-1, 0.5, -0.2), 'hand': 'open', 'f': (-0.2, 0, 1), 'n': (0.35, -0.9, 0), 'stretch': 1.2},
             'R': {'h': (0.40, -0.04, 2.18), 'pole': (1, 0.5, -0.2), 'hand': 'open', 'f': (0.2, 0, 1), 'n': (-0.35, -0.9, 0), 'stretch': 1.2}},
    'legs': legs(), 'face': {'eyes': 'happy', 'mouth': 'big'}}
P['out'] = {'yaw': 0, 'torso': [(0, 0, 1.56), (0, 0, 1.19), (0, 0, 0.84)], 'head': {'rot': (3, 0, 6)},
    'arms': {'L': {'h': (-0.86, -0.06, 1.50), 'pole': (0, 0.4, -1), 'hand': 'open', 'f': (-1, 0, 0.25), 'n': (0, -0.6, -0.8)},
             'R': {'h': (0.86, -0.06, 1.50), 'pole': (0, 0.4, -1), 'hand': 'open', 'f': (1, 0, 0.25), 'n': (0, -0.6, -0.8)}},
    'legs': legs(), 'face': {'eyes': 'open', 'mouth': 'smile'}}
# Wrist stretch: screen-right arm straight out in front, palm out, fingers up and pulled back by the other hand.
P['wrist'] = {'yaw': -36, 'torso': [(0.0, -0.02, 1.54), (0, 0, 1.18), (0, 0, 0.84)], 'head': {'rot': (-8, 2, 26)},
    'arms': {'R': {'h': (0.24, -0.68, 1.33), 'pole': (0.3, 0.3, -1), 'hand': 'palm', 'f': (0.05, 0.32, 0.95), 'n': (0.25, -0.93, 0.3)},
             'L': {'h': (0.25, -0.73, 1.535), 'pole': (-0.4, -0.2, -1), 'hand': 'grip', 'f': (0.0, 0.45, 0.89), 'n': (0, 0.89, -0.45), 'stretch': 1.16}},
    'legs': legs(), 'face': {'eyes': 'squeeze', 'mouth': 'flat'}}
# Shoulder stretch: screen-left arm straight across the chest, the other forearm hooks it in from the front.
P['shoulder'] = {'yaw': 8, 'torso': T0, 'head': {'rot': (-4, -4, 14)},
    'arms': {'L': {'s': (-0.11, -0.07, 1.37), 'h': (0.50, -0.29, 1.38), 'pole': (0, -1, 0.2), 'hand': 'open', 'f': (1, 0.1, 0.05), 'n': (0, 1, 0), 'stretch': 1.02},
             'R': {'h': (0.12, -0.33, 1.31), 'pole': (0.6, -0.3, -1), 'hand': 'grip', 'f': (-0.2, 0.35, 1), 'n': (0, 1, -0.1)}},
    'legs': legs(), 'face': {'eyes': 'open', 'mouth': 'flat', 'look': (2.6, 1.2)}}
# Neck tilt: head rolls towards the screen-left shoulder, that hand over the top of the head.
P['neck'] = {'yaw': 0, 'torso': [(-0.02, 0, 1.53), (0, 0, 1.18), (0, 0, 0.84)], 'head': {'rot': (0, -28, 6)},
    'arms': {'L': {'space': 'head', 'h': (0.15, -0.08, 0.25), 'pole': (-0.9, -0.7, 0.5), 'stretch': 1.3, 'hand': 'open', 'f': (-1, 0, 0.15), 'n': (0.4, 0, -1)},
             'R': hang('R')},
    'legs': legs(), 'face': {'eyes': 'shut', 'mouth': 'smile'}}
P['slump'] = {'yaw': -22, 'torso': [(0.03, -0.17, 1.32), (0, 0.08, 1.08), (0, 0.0, 0.80)], 'head': {'rot': (-24, 12, 4), 'off': (0, -0.03, -0.02)},
    'arms': {'L': {'h': (-0.20, -0.22, 0.74), 'pole': (-0.6, 0.4, 0.2), 'hand': 'open', 'f': (0.1, -0.2, -1), 'n': (1, 0, 0)},
             'R': {'h': (0.22, -0.20, 0.72), 'pole': (0.6, 0.4, 0.2), 'hand': 'open', 'f': (-0.1, -0.2, -1), 'n': (-1, 0, 0)}},
    'legs': {'L': {'hip': (-0.08, 0, 0.74), 'foot': (-0.11, -0.03, 0.065), 'toe': (-0.25, -1, 0), 'pole': (-0.2, -1, 0)},
             'R': {'hip': (0.08, 0, 0.74), 'foot': (0.11, -0.03, 0.065), 'toe': (0.25, -1, 0), 'pole': (0.2, -1, 0)}},
    'face': {'eyes': 'droopy', 'mouth': 'flat'}}

def mirror(p):
    """mirror the joint data (x -> -x, swap which arm is which), not the picture"""
    def mx(v): return (-v[0], v[1], v[2])
    q = json.loads(json.dumps(p))
    q['yaw'] = -p.get('yaw', 0)
    q['torso'] = [mx(t) for t in p['torso']]
    if 'head' in p:
        r = p['head'].get('rot', (0, 0, 0)); q['head']['rot'] = (r[0], -r[1], -r[2])
        if 'off' in p['head']: q['head']['off'] = mx(p['head']['off'])
    def marm(A):
        B = dict(A)
        for k in ('s', 'h', 'pole', 'f', 'n'):
            if k in A: B[k] = mx(A[k])
        return B
    q['arms'] = {'L': marm(p['arms']['R']), 'R': marm(p['arms']['L'])}
    def mleg(Lg):
        B = dict(Lg)
        for k in ('hip', 'foot', 'pole', 'toe'):
            if k in Lg: B[k] = mx(Lg[k])
        return B
    q['legs'] = {'L': mleg(p['legs']['R']), 'R': mleg(p['legs']['L'])}
    if 'look' in p.get('face', {}): q['face']['look'] = (-p['face']['look'][0], p['face']['look'][1])
    q['_mirrored'] = True
    return q

def blend(p, q, t):
    """interpolate two poses (numbers and vectors lerp, strings snap at the half)"""
    if isinstance(p, dict):
        return {k: blend(p[k], q.get(k, p[k]), t) for k in p}
    if isinstance(p, (list, tuple)) and p and isinstance(p[0], (int, float)):
        return tuple(a + (b - a) * t for a, b in zip(p, q))
    if isinstance(p, (list, tuple)):
        return [blend(a, b, t) for a, b in zip(p, q)]
    if isinstance(p, (int, float)) and not isinstance(p, bool):
        return p + (q - p) * t
    return p if t < 0.5 else q

def smooth(t): return t * t * (3 - 2 * t)

def reach_loop(n=24):
    """neutral -> arms out -> up -> out -> neutral, eased per segment, with a little squash"""
    keys = [P['neutral'], P['out'], P['reach'], P['out']]
    frames = []
    for i in range(n):
        u = i / n * len(keys); k = int(u); t = smooth(u - k)
        a, b = keys[k], keys[(k + 1) % len(keys)]
        fr = blend(a, b, t)
        # face: happy near the top
        fr['face'] = dict(P['reach']['face'] if (k == 1 and t > 0.5) or (k == 2 and t < 0.5) else P['neutral']['face'])
        frames.append(fr)
    return frames

# ------------------------------------------------------------------ scene
def setup_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
    except Exception:
        prefs.compute_device_type = 'CUDA'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type != 'CPU'
    sc.cycles.device = 'GPU'
    sc.render.resolution_x, sc.render.resolution_y = RES
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; sc.cycles.filter_width = 1.5
    sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 2
    sc.cycles.transparent_max_bounces = 16; sc.cycles.transmission_bounces = 0
    sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.02
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception as e: print('denoiser', e)
    try: sc.cycles.denoising_use_gpu = True
    except Exception: pass
    for vt in ('Standard',):
        try: sc.view_settings.view_transform = vt
        except Exception as e: print('view transform', e)
    try: sc.view_settings.look = 'None'
    except Exception: pass
    world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = lin('#c9c3d6')[:3] + (1,)
    bg.inputs['Strength'].default_value = 0.55
    # camera rig: camera and lights ride together so the light stays top-left of the picture
    rig = bpy.data.objects.new('rig', None); sc.collection.objects.link(rig)
    cam = bpy.data.cameras.new('cam'); cam.lens = 85; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    target = Vector((0, 0, 1.20))
    dist = 10.2
    pos = Vector((0, -dist * math.cos(math.radians(6)), 1.20 + dist * math.sin(math.radians(6))))
    co.location = pos
    co.rotation_euler = (target - pos).to_track_quat('-Z', 'Y').to_euler()
    co.parent = rig
    def area(name, loc, power, size, color='#ffffff', shadow=True):
        L = bpy.data.lights.new(name, 'AREA'); L.energy = power; L.size = size; L.color = lin(color)[:3]
        L.use_shadow = shadow
        L.shape = 'DISK'
        o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
        o.location = Vector(loc); o.rotation_euler = (target - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.parent = rig
        return o
    area('key', (-2.6, -3.2, 5.6), 560, 3.0, '#fff3e4')
    area('fill', (4.2, -3.0, 1.6), 150, 4.0, '#e9eeff', shadow=False)
    area('rim', (2.6, 4.0, 3.8), 420, 2.0, '#fff6ea', shadow=False)
    # ground: shadow catcher
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
    g = bpy.context.active_object; g.name = 'ground'; g.is_shadow_catcher = True
    return sc, rig

MATS = {}
def principled(name, col, rough=0.45, coat=0.25, spec=0.45, emit=None):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; b = nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = lin(col) if isinstance(col, str) else col
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.3
    b.inputs['Specular IOR Level'].default_value = spec
    if emit:
        b.inputs['Emission Color'].default_value = lin(emit); b.inputs['Emission Strength'].default_value = 1.0
    return m

def emission(name, col, strength=1.0):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = col if not isinstance(col, str) else lin(col); e.inputs['Strength'].default_value = strength
    nt.links.new(e.outputs[0], o.inputs['Surface'])
    return m

def holdout(name):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); h = nt.nodes.new('ShaderNodeHoldout')
    nt.links.new(h.outputs[0], o.inputs['Surface'])
    return m

def hull_mat(name, front):
    """inverted hull: visible only on faces that point at the camera after the flip; `front` is the shader for those"""
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    geo = nt.nodes.new('ShaderNodeNewGeometry'); lp = nt.nodes.new('ShaderNodeLightPath')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    if front == 'holdout': f = nt.nodes.new('ShaderNodeHoldout')
    else:
        f = nt.nodes.new('ShaderNodeEmission'); f.inputs['Color'].default_value = lin(front); f.inputs['Strength'].default_value = 1.0
    # show = camera ray and not backfacing
    mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'SUBTRACT'; mx.use_clamp = True
    nt.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); nt.links.new(geo.outputs['Backfacing'], mx.inputs[1])
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(mx.outputs[0], mix.inputs['Fac']); nt.links.new(tr.outputs[0], mix.inputs[1]); nt.links.new(f.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], o.inputs['Surface'])
    return m

def make_materials():
    tint_grey = '#8c8c8c'   # mid grey: keeps the lit side well under clipping so the tint has shading to work with
    M = {}
    M['base'] = {'skin': principled('b_skin', tint_grey, 0.42, 0.3), 'top': principled('b_top', tint_grey, 0.62, 0.05, 0.3),
                 'bottom': principled('b_bottom', tint_grey, 0.62, 0.05, 0.3), 'shoes': principled('b_shoes', tint_grey, 0.35, 0.4),
                 'hat': principled('b_hat', tint_grey, 0.7, 0.0, 0.25)}
    fixed = {'glove': principled('glove', GLOVE, 0.55, 0.15, 0.35), 'eye': principled('eye', EYE, 0.18, 0.6, 0.6),
             'glint': emission('glint', '#ffffff', 1.0), 'mouth': principled('mouth', MOUTH, 0.35, 0.3),
             'tongue': principled('tongue', TONGUE, 0.4, 0.2), 'blush': principled('blush', '#ff8f7e', 0.6, 0.0, 0.2)}
    fixed['dbg_L'] = principled('dbg_L', '#3070ff', 0.5, 0.1); fixed['dbg_R'] = principled('dbg_R', '#ff3050', 0.5, 0.1)
    M['fixed'] = fixed
    M['hull'] = hull_mat('hull', INK)
    M['hull_hold'] = hull_mat('hull_hold', 'holdout')
    M['hold'] = holdout('hold')
    M['mask'] = {'skin': emission('m_skin', (1, 0, 0, 1)), 'top': emission('m_top', (0, 1, 0, 1)),
                 'bottom': emission('m_bottom', (0, 0, 1, 1)), 'shoes': emission('m_shoes', (0, 0, 0, 1))}
    M['truth'] = {}
    for name, o in OUTFITS.items():
        fl = FLAV[o['skin']]
        M['truth'][name] = {'skin': principled(f't_{name}_skin', fl[0], 0.42, 0.3), 'top': principled(f't_{name}_top', o['top'], 0.62, 0.05, 0.3),
                            'bottom': principled(f't_{name}_bottom', o['bottom'], 0.62, 0.05, 0.3), 'shoes': principled(f't_{name}_shoes', o['shoes'], 0.35, 0.4),
                            'hat': principled(f't_{name}_hat', o['hat'] or '#ff6f61', 0.7, 0.0, 0.25), 'blush': principled(f't_{name}_blush', fl[3], 0.6, 0.0, 0.2)}
    return M

TINT = ('skin', 'top', 'bottom', 'shoes')
HULLED = ('skin', 'top', 'bottom', 'shoes', 'glove', 'hat', 'dbg_L', 'dbg_R')

def instantiate(geo, yaw):
    """turn the Geo into objects (one per part key) plus outline hulls; returns {key: obj}, {key: hull}"""
    Rz = Matrix.Rotation(math.radians(yaw), 4, 'Z')
    objs, hulls = {}, {}
    for key, (vs, fs) in geo.parts.items():
        me = bpy.data.meshes.new(key); me.from_pydata(vs, [], fs); me.validate()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
        for p in me.polygons: p.use_smooth = True
        ob = bpy.data.objects.new(key, me); bpy.context.scene.collection.objects.link(ob)
        ob.matrix_world = Rz
        ob['gen'] = 1; objs[key] = ob
        if OUTLINE and key in HULLED:
            w = HULL_W
            vn = [Vector(v.normal) for v in me.vertices]
            hv = [Vector(v.co) + n * w for v, n in zip(me.vertices, vn)]
            hf = [tuple(reversed(p.vertices)) for p in me.polygons]
            hm = bpy.data.meshes.new('hull_' + key); hm.from_pydata([tuple(v) for v in hv], [], hf); hm.update()
            for p in hm.polygons: p.use_smooth = True
            ho = bpy.data.objects.new('hull_' + key, hm); bpy.context.scene.collection.objects.link(ho)
            ho.matrix_world = Rz
            ho.visible_shadow = False; ho.visible_diffuse = False; ho.visible_glossy = False
            ho.visible_transmission = False; ho.visible_volume_scatter = False
            ho['gen'] = 1; hulls[key] = ho
    return objs, hulls

def clear_generated():
    for ob in list(bpy.data.objects):
        if ob.get('gen'): me = ob.data; bpy.data.objects.remove(ob, do_unlink=True); bpy.data.meshes.remove(me)

def setmat(ob, m):
    ob.data.materials.clear(); ob.data.materials.append(m)

def apply_pass(objs, hulls, M, kind, outfit=None):
    sc = bpy.context.scene
    ground = bpy.data.objects['ground']
    ground.hide_render = kind in ('mask', 'hat')
    for key, ob in objs.items():
        ob.hide_render = False; ob.is_holdout = False
        if kind == 'base':
            if key == 'hat': ob.hide_render = True; continue
            setmat(ob, M['base'][key] if key in TINT else M['fixed'][key])
        elif kind == 'truth':
            T = M['truth'][outfit]
            if key == 'hat' and not OUTFITS[outfit]['hat']: ob.hide_render = True; continue
            setmat(ob, T[key] if key in T else M['fixed'][key])
        elif kind == 'mask':
            if key == 'hat': ob.hide_render = True; continue
            setmat(ob, M['mask'][key] if key in TINT else M['hold'])
        elif kind == 'hat':
            if key == 'hat': setmat(ob, M['base']['hat'])
            else: setmat(ob, M['hold'])
    for key, ho in hulls.items():
        ho.hide_render = False
        if kind in ('base', 'truth'):
            if key == 'hat' and (kind == 'base' or not OUTFITS[outfit]['hat']): ho.hide_render = True; continue
            setmat(ho, M['hull'])
        elif kind == 'mask':
            if key == 'hat': ho.hide_render = True; continue
            setmat(ho, M['hull_hold'])
        elif kind == 'hat':
            setmat(ho, M['hull'] if key == 'hat' else M['hull_hold'])
    if kind == 'mask':
        sc.cycles.samples = MASK_SAMPLES; sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False
        sc.cycles.max_bounces = 0
    else:
        sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.use_adaptive_sampling = True
        sc.cycles.max_bounces = 6

def render_to(path):
    sc = bpy.context.scene
    sc.render.filepath = path
    t = time.time(); bpy.ops.render.render(write_still=True); return time.time() - t

# ------------------------------------------------------------------ PNG io (numpy) and the mask packing
def read_png(path):
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1].copy()     # top row first, straight alpha, 0..1

def write_png(path, arr):
    arr = np.clip(np.round(arr * 255), 0, 255).astype(np.uint8) if arr.dtype != np.uint8 else arr
    h, w, c = arr.shape
    raw = b''.join(b'\x00' + arr[y].tobytes() for y in range(h))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6 if c == 4 else 2, 0, 0, 0)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

def pack_mask(base_path, raw_mask_path, out_path):
    """RGB = skin/top/bottom as a fraction of the pixel's coverage, A = 1 - shoes fraction"""
    b = read_png(base_path); m = read_png(raw_mask_path)
    a = np.maximum(b[..., 3], 1e-4)
    cov = m[..., :3] * m[..., 3:4]                         # premultiplied = absolute coverage of each id
    tint_cov = m[..., 3]
    shoes = np.clip(tint_cov - cov.sum(-1), 0, 1)
    frac = np.clip(cov / a[..., None], 0, 1)
    sh = np.clip(shoes / a, 0, 1)
    solid = b[..., 3] > 0.002
    out = np.zeros(b.shape, np.float32)
    out[..., :3] = frac * solid[..., None]
    out[..., 3] = 1 - sh * solid
    write_png(out_path, out)
    os.remove(raw_mask_path)

# ------------------------------------------------------------------ main
def render_frame(pose, outdir, M, passes, stem='', truth=(), hat=False):
    os.makedirs(outdir, exist_ok=True)
    clear_generated()
    yaw = pose.get('yaw', 0)
    geo = build(pose, hat=hat or ('hat' in passes))
    objs, hulls = instantiate(geo, yaw)
    rig = bpy.data.objects['rig']
    rig.rotation_euler = (0, 0, math.radians(-CAM_YAW if pose.get('_mirrored') else CAM_YAW))
    times = {}
    if 'base' in passes:
        apply_pass(objs, hulls, M, 'base'); times['base'] = render_to(os.path.join(outdir, f'base{stem}.png'))
    if 'mask' in passes:
        apply_pass(objs, hulls, M, 'mask'); raw = os.path.join(outdir, f'_maskraw{stem}.png')
        times['mask'] = render_to(raw); pack_mask(os.path.join(outdir, f'base{stem}.png'), raw, os.path.join(outdir, f'mask{stem}.png'))
    for o in truth:
        apply_pass(objs, hulls, M, 'truth', o)
        for k in ('blush',):
            if k in objs: setmat(objs[k], M['truth'][o]['blush'])
        times['truth_' + o] = render_to(os.path.join(outdir, f'truth_{o}{stem}.png'))
    if 'hat' in passes:
        apply_pass(objs, hulls, M, 'hat'); times['hat'] = render_to(os.path.join(outdir, f'hat{stem}.png'))
    return times

STILLS = [('neutral', 'neutral', False), ('reach', 'reach', False), ('wrist', 'wrist', False), ('wrist_R', 'wrist', True),
          ('shoulder', 'shoulder', False), ('shoulder_R', 'shoulder', True), ('neck', 'neck', False), ('neck_R', 'neck', True),
          ('slump', 'slump', False)]

def main():
    t0 = time.time()
    sc, rig = setup_scene()
    M = make_materials()
    only = arg('--only'); only = set(only.split(',')) if isinstance(only, str) else None
    log = {'res': RES, 'samples': SAMPLES, 'mask_samples': MASK_SAMPLES, 'outline': OUTLINE, 'frames': {}}
    for name, pz, mir in STILLS:
        if only and name not in only: continue
        pose = mirror(P[pz]) if mir else P[pz]
        truth = ('desk', 'hoodie', 'knit') if name in ('neutral', 'wrist', 'shoulder') else ('desk',)
        print('==', name)
        log['frames'][name] = render_frame(pose, os.path.join(OUTDIR, 'stills', name), M, PASSES, truth=truth if 'truth' in PASSES else ())
        print('  ', log['frames'][name])
    if not arg('--no-loop') and (not only or 'loop' in only):
        frames = reach_loop(24)
        for i, fr in enumerate(frames):
            print('== loop', i)
            log['frames'][f'loop_{i:02d}'] = render_frame(fr, os.path.join(OUTDIR, 'loop_reach'), M, PASSES, stem=f'_{i:02d}', truth=('desk',) if 'truth' in PASSES else ())
    log['total_sec'] = time.time() - t0
    os.makedirs(OUTDIR, exist_ok=True)
    tag = 'log_quick.json' if QUICK else 'log.json'
    prev = {}
    if os.path.exists(os.path.join(OUTDIR, tag)):
        prev = json.load(open(os.path.join(OUTDIR, tag)))
        for k, v in log['frames'].items(): prev['frames'].setdefault(k, {}).update(v)
        log['frames'] = prev['frames']
        if only or PASSES != ('base', 'mask', 'truth', 'hat'): log['total_sec'] = prev.get('total_sec', log['total_sec'])
    json.dump(log, open(os.path.join(OUTDIR, tag), 'w'), indent=1)
    if arg('--save-blend'):
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'noodle3d.blend'))
    print('TOTAL', time.time() - t0)

main()
