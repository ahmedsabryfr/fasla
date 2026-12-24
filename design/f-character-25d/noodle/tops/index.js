/* What sits on top of Noodle's head (look.top): a registry of options. Three ship: bare (default), bow (a farfalle
   bow) and strands (noodle hair). look.top is a key or {style, colour}: colour tints a pasta top (default: the skin).

   An option file:   export default T => ({
     key, name, line,                      // style key, plain name, one line on what it is
     draw(ctx, k) -> {back, front},        // in head units (radius 14, centre 0,0, y down), light k.L, outline k.lw
     hat(ctx, k, kind) -> {back, front},   // optional: what shows under a hat (kind 'beanie' | 'chef'); k.hatTop is the
                                           // y of the hat's crown. Missing = hidden under the hat.
     hood(ctx, k) -> {back, front},        // optional: drawn instead of draw() when the hoodie's hood is up
     tray(k) -> {back, front},             // optional: a flat version for the 24 px icon (only bare's is used: the
                                           // tray icon is always the bare head)
   })
   T is the kit: the rig's drawing primitives (tube, blob, sphere, ramp, curve, ...) plus the head-space helpers below.

   k (handed to draw / hat / hood / tray):
     hair   the top object ({style, colour, ...});  fl, SK  the skin and its ramp
     colour = hair.colour || fl.body (the pasta colour);  R = ramp(colour)
     yaw, pitch    head turn (radians) and nod; T.P3(k, [x, y, z]) projects a 3D head-space point
     L, lw  light direction (unit, towards the light, corrected for tilt and mirroring) and outline width
     mood   {perk -1 wilted .. 0 .. 1 perky, fright 0..1 sprung straight, tight 0..1 wound up (effort)}
     lod    undefined | 'small' (the 104 / 48 px figure: fatter, fewer details)
   Mirroring is done here, not in the options: an option always draws facing right; for a mirrored pose it is drawn
   with yaw negated and the light flipped, then flipped back with scale(-1 1), so the light stays top left. */
import * as K from '../kit.js';
import {skinRamp} from '../palette.js';
import bare from './bare.js';
import bow from './bow.js';
import strands from './strands.js';
import bunches from './bunches.js';

const {f, clamp} = K;
// ---------------------------------------------------------------- projection: 3D head space -> screen
// head space: x screen right (his left), y down, z towards the viewer; head centre 0,0,0, radius 14.
// yaw turns about the vertical axis (positive turns his face to screen right), pitch nods (positive looks down).
function P3(k, p) {
  const cy = Math.cos(k.yaw || 0), sy = Math.sin(k.yaw || 0), cp = Math.cos(k.pitch || 0), sp = Math.sin(k.pitch || 0);
  const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy;
  const y2 = p[1] * cp + z1 * sp, z2 = -p[1] * sp + z1 * cp;
  return [x1, y2, z2];
}
// a point on the head's surface (or r units off it): th = angle from the crown (0 = very top, 90 = equator),
// az = azimuth round the vertical (0 = facing the viewer, 90 = screen right / his left, 180 = the back)
function surf(th, az, r = 14) {
  const t = th * Math.PI / 180, a = az * Math.PI / 180;
  return [r * Math.sin(t) * Math.sin(a), -r * Math.cos(t), r * Math.sin(t) * Math.cos(a)];
}
// the unit normal there (for growing things out of the head)
const normal = (th, az) => surf(th, az, 1);
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// project a list of 3D points to a smooth 2D path (through them, Catmull-Rom)
const path3 = (k, pts) => K.curve(pts.map(p => { const q = P3(k, p); return [q[0], q[1]]; })).d;
// the affine that lays a flat drawing (units: head units, drawn round 0,0, x right, y "down the surface" towards the
// face) onto the head's surface at (th, az); null when it has turned round the back. For decals on the scalp.
function decal(k, th, az, min = .05) {
  const c = P3(k, surf(th, az)); if (c[2] < -14 * min && th > 30) return null;
  const e = .5, a = P3(k, surf(th, az + e / Math.max(.15, Math.sin(th * Math.PI / 180)) * 180 / Math.PI / 14)), b = P3(k, surf(th, az - e / Math.max(.15, Math.sin(th * Math.PI / 180)) * 180 / Math.PI / 14));
  const d = P3(k, surf(th + e * 180 / Math.PI / 14, az)), g = P3(k, surf(th - e * 180 / Math.PI / 14, az));
  const m = [(a[0] - b[0]), (a[1] - b[1]), (d[0] - g[0]), (d[1] - g[1]), c[0], c[1]];
  return `matrix(${m.slice(0, 4).map(v => Math.round(v * 1000) / 1000).join(' ')} ${f(m[4])} ${f(m[5])})`;
}
// blend key shapes (arrays of numbers or [x, y] / [x, y, z] points) by the mood:
// keys {norm, perky, droop, sprung, tight?}; perk picks perky / droop, fright pulls to sprung, tight to tight
function moodShape(keys, mood) {
  const m = mood || {}, p = clamp(m.perk || 0, -1, 1), fr = clamp(m.fright || 0), tk = clamp(m.tight || 0);
  const A = p < 0 ? (keys.droop || keys.norm) : (keys.perky || keys.norm), a = Math.abs(p);
  const L = (x, y, t) => Array.isArray(x) ? x.map((v, i) => L(v, y[i], t)) : x + (y - x) * t;
  let r = L(keys.norm, A, a);
  if (keys.tight) r = L(r, keys.tight, tk * (1 - fr));
  if (keys.sprung) r = L(r, keys.sprung, fr);
  return r;
}
// flat two-layer stroke for the tray icon: outline then colour
const stroke2 = (d, w, col, lw, cap = 'round') => `<path d="${d}" fill="none" stroke="${K.OUT}" stroke-width="${f(w + 2 * lw)}" stroke-linecap="${cap}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const fill2 = (d, col, lw) => `<path d="${d}" fill="${col}" stroke="${K.OUT}" stroke-width="${f(2 * lw)}" stroke-linejoin="round"/>`;

export const T = {...K, skinRamp, P3, surf, normal, add3, mul3, lerp3, path3, decal, moodShape, stroke2, fill2};

// the registry: key -> option. Adding a top is one file and one line here.
export const HEAD_TOPS = {bare: bare(T), bow: bow(T), strands: strands(T)};
export const DEFAULT_TOP = 'bare';
// hair that belongs to one character (characters.js): drawn like any top, but not in the list the look settings offer
export const CHARACTER_TOPS = {bunches: bunches(T)};
const topOf = style => HEAD_TOPS[style] || CHARACTER_TOPS[style];

const EMPTY = {back: '', front: ''};
const norm = r => r ? {back: r.back || '', front: r.front || ''} : EMPTY;
function ctxK(hair, q) {
  const colour = hair.colour || q.fl.body;
  return {hair, fl: q.fl, SK: q.SK || skinRamp(q.fl), colour, R: K.ramp(colour), yaw: q.yaw || 0, pitch: q.pitch || 0, L: q.L || K.LIGHT,
    lw: q.lw, mood: q.mood || {perk: 0, fright: 0, tight: 0}, lod: q.lod, hatTop: q.hatTop, hood: !!q.hood};
}
// run fn with the mirror handled: draw facing right with the light flipped, flip the result back
function mirrored(k, mir, fn) {
  if (!mir) return norm(fn(k));
  const r = norm(fn({...k, yaw: -k.yaw, L: [-k.L[0], k.L[1]]}));
  const w = s => s ? `<g transform="scale(-1 1)">${s}</g>` : '';
  return {back: w(r.back), front: w(r.front)};
}
// hair: {style, colour?}; q: {fl, SK, yaw, pitch, L, lw, mood, lod, mir, hood}
export function drawTop(ctx, hair, q) {
  const o = topOf(hair.style); if (!o) return EMPTY;
  const k = ctxK(hair, q);
  return mirrored(k, q.mir, kk => q.hood && o.hood ? o.hood(ctx, kk) : o.draw(ctx, kk));
}
// under a hat of this kind ('beanie' | 'chef'): the option's hat() if it has one, else nothing
export function drawTopUnderHat(ctx, hair, q, kind) {
  const o = topOf(hair.style); if (!o || !o.hat) return EMPTY;
  const k = ctxK(hair, q);
  return mirrored(k, q.mir, kk => o.hat(ctx, kk, kind));
}
export function trayTop(hair, q) {
  const o = topOf(hair.style); if (!o || !o.tray) return EMPTY;
  const k = ctxK(hair, q);
  return mirrored(k, q.mir, kk => o.tray(kk));
}
