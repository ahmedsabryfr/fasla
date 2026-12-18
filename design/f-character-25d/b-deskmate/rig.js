/* Noodle, round 2.5D, variant B: the desk mate.
   render(pose, outfit, opts) -> a static SVG string with every colour baked in. No script, no CSS, no filters,
   no external references: gradients, clip paths and plain paths only, so librsvg (GNOME Shell) draws it as is.

   How the 2.5D works: the drawing is flat vector, but the skeleton under it is 3D. Every joint has a depth z
   (toward the viewer). Two-bone IK keeps bones at their real length, so an arm pointing at you gets shorter on
   screen by itself. Depth then decides the draw order, a slight size change (near parts a touch bigger), which
   side of a limb is lit, and how far a cast shadow falls from one part onto the part behind it. The light is
   fixed in the world (top left, a little in front), so a mirrored pose keeps the light where it was.

   Loads as a classic script (window.DeskMate) and as a CommonJS module (node build). */
(function (root) {
'use strict';

/* ---------- numbers and vectors ---------- */
const r1 = n => { const v = Math.round(n * 10) / 10; return v === 0 ? 0 : v; };
const r2 = n => { const v = Math.round(n * 100) / 100; return v === 0 ? 0 : v; };
const P2 = p => r1(p[0]) + ' ' + r1(p[1]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const D2R = Math.PI / 180, TAU = Math.PI * 2;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], (a[2] || 0) + (b[2] || 0)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)];
const mul = (a, k) => [a[0] * k, a[1] * k, (a[2] || 0) * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + (a[2] || 0) * (b[2] || 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2] || 0);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, (a[2] || 0) / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * t];
const len2 = a => Math.hypot(a[0], a[1]);
const norm2 = a => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const perp2 = d => [-d[1], d[0]];
function rotAxis(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), kd = dot(k, v), kv = cross(k, v);
  return [v[0] * c + kv[0] * s + k[0] * kd * (1 - c), v[1] * c + kv[1] * s + k[1] * kd * (1 - c), v[2] * c + kv[2] * s + k[2] * kd * (1 - c)];
}
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c]; };
const rot2 = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };

/* ---------- camera and light ---------- */
// The camera sits a little above: a point nearer the viewer lands a little lower on screen. Rings (hems, cuffs,
// stripes, belts) then curve like ellipses seen from above, which sells the volume.
const CAM = 0.13;
const proj = p => [p[0], p[1] + (p[2] || 0) * CAM, p[2] || 0];
const L3 = norm([-0.5, -0.72, 0.48]);          // toward the light: top left, in front
const LS = norm2([0.5, 0.72]);                  // the screen direction a cast shadow falls
const ps = z => 1 + z * 0.0035;                 // near parts slightly bigger

/* ---------- colour ---------- */
const h2r = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const r2h = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = h2r(a), B = h2r(b); return r2h(A.map((v, i) => v + (B[i] - v) * t)); };
const mult = (a, b) => { const A = h2r(a), B = h2r(b); return r2h(A.map((v, i) => v * B[i] / 255)); };
const KEY = '#fff3de';   // warm key light
const AMB = '#a991c4';   // cool plum fill: the stage colour, so shadows belong to the scene

// A material is a ramp: lit side to core shadow, plus the bounce light on the far edge, the cast shadow colour
// and an outline colour. Cloth and hair ramps are derived; skin ramps are tuned by hand (below).
function ramp(base, o = {}) {
  const sh = mult(base, o.amb || AMB);
  return {
    key: base + (o.tag || ''), base,
    lit: mix(base, KEY, o.lit ?? 0.17), hi: mix(base, KEY, o.hi ?? 0.36),
    shade: mix(sh, base, o.shadeK ?? 0.3), core: mix(sh, '#1c0c20', o.coreK ?? 0.2),
    refl: mix(sh, mix(base, '#ffb08a', 0.25), 0.45), cast: mix(sh, '#2a1230', 0.12),
    line: mix(mult(sh, '#6a5878'), '#1c0e1a', 0.42),
    spec: KEY, specOp: o.specOp ?? 0,
  };
}

/* Skin: six tones, each tuned by hand. Darker tones get warmer, redder shadows (not grey), a visible warm
   bounce on the shadow edge, a cooler sheen for the highlight, and lighter palms. */
const SKIN = {
  rice:   {name: 'Rice',   base: '#f5d3bd', lit: '#fadfcc', hi: '#fff0e4', shade: '#e2a893', core: '#c8877b', refl: '#ebb39c', cast: '#cf8f7e', line: '#8c4838', palm: '#f8dccb', nail: '#fde9de', blush: '#f2857f', blushOp: .42, lip: '#c56a62', spec: '#ffffff', specOp: .5},
  peach:  {name: 'Peach',  base: '#eebd95', lit: '#f5cba6', hi: '#fde1c5', shade: '#d39069', core: '#b56d53', refl: '#dc9a73', cast: '#c27b5b', line: '#7a3920', palm: '#f4cdac', nail: '#fbe2cd', blush: '#ea7a62', blushOp: .4, lip: '#b35c46', spec: '#fff4e6', specOp: .45},
  honey:  {name: 'Honey',  base: '#d49d6a', lit: '#dfae7c', hi: '#efc898', shade: '#b27547', core: '#925733', refl: '#c3864f', cast: '#a1653c', line: '#5c2d13', palm: '#e7bd93', nail: '#f1d3b3', blush: '#d06a54', blushOp: .36, lip: '#984c35', spec: '#ffe8cc', specOp: .42},
  bronze: {name: 'Bronze', base: '#ad7246', lit: '#bb8152', hi: '#d29c6e', shade: '#8a502e', core: '#6b3a20', refl: '#a3643a', cast: '#7b4527', line: '#421f0d', palm: '#d29d77', nail: '#e0b694', blush: '#b5523b', blushOp: .38, lip: '#783724', spec: '#f6d6bc', specOp: .4},
  umber:  {name: 'Umber',  base: '#83502f', lit: '#925e3b', hi: '#ab7752', shade: '#653820', core: '#4c2714', refl: '#80482a', cast: '#58301a', line: '#2a1107', palm: '#c48f6b', nail: '#d3a585', blush: '#9a3f2e', blushOp: .4, lip: '#55271a', spec: '#e8c2ad', specOp: .42},
  ebony:  {name: 'Ebony',  base: '#5a3322', lit: '#683d2a', hi: '#82533d', shade: '#45241a', core: '#311611', refl: '#6e3a27', cast: '#3a1c15', line: '#170805', palm: '#a87358', nail: '#bd8a70', blush: '#7d2e27', blushOp: .45, lip: '#3c1b13', spec: '#d8b4ab', specOp: .5},
};
for (const k in SKIN) SKIN[k].key = 'skin-' + k;
const palmRamp = s => ({key: s.key + '-palm', base: s.palm, lit: mix(s.palm, KEY, .2), hi: mix(s.palm, KEY, .4), shade: mix(s.palm, s.shade, .55), core: mix(s.palm, s.core, .6), refl: mix(s.palm, s.refl, .5), cast: mix(s.palm, s.cast, .6), line: s.line});

const STOPS = {
  skin:  [[0, 'lit'], [.2, 'hi'], [.44, 'base'], [.63, 'shade'], [.84, 'core'], [1, 'refl']],
  cloth: [[0, 'lit'], [.3, 'base'], [.6, 'shade'], [.86, 'core'], [1, 'refl']],
  soft:  [[0, 'lit'], [.5, 'base'], [1, 'shade']],
  sph:   [[0, 'hi'], [.28, 'lit'], [.55, 'base'], [.74, 'shade'], [.9, 'core'], [1, 'refl']],
  hair:  [[0, 'hi'], [.3, 'lit'], [.55, 'base'], [.8, 'shade'], [1, 'core']],
  torso: [[0, 'lit'], [.24, 'lit'], [.5, 'base'], [.74, 'shade'], [.92, 'core'], [1, 'refl']],
};
// a flat colour for a surface whose normal faces the light by I (-1..1)
function shadeAt(m, I) {
  const seq = [[-1, m.core], [-.2, m.shade], [.28, m.base], [.68, m.lit], [1, m.hi]];
  if (I <= -1) return m.core;
  for (let i = 1; i < seq.length; i++) if (I <= seq[i][0]) { const [a, ca] = seq[i - 1], [b, cb] = seq[i]; return mix(ca, cb, (I - a) / (b - a)); }
  return m.hi;
}

/* ---------- the SVG context: unique ids, defs, base gradients shared by href ---------- */
let SEQ = 0;
class Ctx {
  constructor(opts) { this.p = opts.idp || ('k' + (SEQ++).toString(36) + '_'); this.n = 0; this.defs = []; this.bases = {}; this.clips = {}; }
  id() { return this.p + (this.n++).toString(36); }
  base(m, kind, tag) {
    const k = tag + kind + m.key;
    if (this.bases[k]) return this.bases[k];
    const id = this.id(); this.bases[k] = id;
    this.defs.push(`<${tag} id="${id}">` + STOPS[kind].map(([o, c]) => `<stop offset="${o}" stop-color="${m[c]}"/>`).join('') + `</${tag}>`);
    return id;
  }
  lin(m, a, b, kind = 'cloth') {
    const id = this.id();
    this.defs.push(`<linearGradient id="${id}" xlink:href="#${this.base(m, kind, 'linearGradient')}" gradientUnits="userSpaceOnUse" x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}"/>`);
    return `url(#${id})`;
  }
  rad(m, c, r, kind = 'sph') {
    const id = this.id();
    this.defs.push(`<radialGradient id="${id}" xlink:href="#${this.base(m, kind, 'radialGradient')}" gradientUnits="userSpaceOnUse" cx="${r1(c[0])}" cy="${r1(c[1])}" r="${r1(r)}"/>`);
    return `url(#${id})`;
  }
  raw(s) { const id = this.id(); this.defs.push(s.replace('ID', id)); return id; }
  sil(d) { const id = this.id(); this.defs.push(`<path id="${id}" d="${d}"/>`); return id; }
  clip(sid) {
    if (!this.clips[sid]) { const id = this.id(); this.clips[sid] = id; this.defs.push(`<clipPath id="${id}"><use xlink:href="#${sid}"/></clipPath>`); }
    return this.clips[sid];
  }
}

/* ---------- path helpers ---------- */
function crOpen(pts, t = 1) {
  let s = ''; const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, n - 1)];
    s += ` C${P2([p1[0] + (p2[0] - p0[0]) / 6 * t, p1[1] + (p2[1] - p0[1]) / 6 * t])} ${P2([p2[0] - (p3[0] - p1[0]) / 6 * t, p2[1] - (p3[1] - p1[1]) / 6 * t])} ${P2(p2)}`;
  }
  return s;
}
function crClosed(pts, t = 1) {
  const n = pts.length; let s = `M${P2(pts[0])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    s += ` C${P2([p1[0] + (p2[0] - p0[0]) / 6 * t, p1[1] + (p2[1] - p0[1]) / 6 * t])} ${P2([p2[0] - (p3[0] - p1[0]) / 6 * t, p2[1] - (p3[1] - p1[1]) / 6 * t])} ${P2(p2)}`;
  }
  return s + 'Z';
}
const polyD = pts => 'M' + pts.map(P2).join(' L') + 'Z';
const lineD = pts => 'M' + pts.map(P2).join(' L');
function dedupe(pts, eps = .35) {
  const out = [];
  for (const p of pts) if (!out.length || len2(sub(p, out[out.length - 1])) > eps) out.push(p);
  while (out.length > 2 && len2(sub(out[0], out[out.length - 1])) <= eps) out.pop();
  return out;
}
function hull(pts) {
  const p = pts.map(q => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  up.pop(); lo.pop(); return lo.concat(up);
}
const area = pts => { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const orient = pts => area(pts) > 0 ? pts.slice().reverse() : pts;   // every silhouette winds the same way
const bbox = pts => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of pts) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); } return [a, b, c, d]; };
const circD = (c, r) => `M${r1(c[0] - r)} ${r1(c[1])} A${r1(r)} ${r1(r)} 0 1 0 ${r1(c[0] + r)} ${r1(c[1])} A${r1(r)} ${r1(r)} 0 1 0 ${r1(c[0] - r)} ${r1(c[1])}Z`;
const ellPts = (c, rx, ry, rot = 0, n = 16) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; const q = rot2([rx * Math.cos(a), ry * Math.sin(a)], rot); o.push([c[0] + q[0], c[1] + q[1]]); } return o; };

// A tapered limb between two screen points: smooth sides through a radius profile, round caps.
const PROF = {even: [1, 1, 1, 1], upper: [1, 1.05, .96, .92], fore: [1, 1.05, .9, .8], thigh: [1, 1.02, .92, .8], shin: [1, 1.1, .88, .72], sleeve: [1, 1, .99, 1]};
function tube(a, b, ra, rb, prof = PROF.even) {
  const ab = [b[0] - a[0], b[1] - a[1]], L = len2(ab);
  const ts = [0, .3, .65, 1];
  const rs = ts.map((t, i) => (ra + (rb - ra) * t) * prof[i]);
  const rmax = Math.max(...rs);
  if (L < rmax * .3) { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return {d: circD(c, rmax), pts: ellPts(c, rmax, rmax), r: rmax, a, b}; }
  const d = [ab[0] / L, ab[1] / L], n = perp2(d);
  const Lp = ts.map((t, i) => [a[0] + ab[0] * t + n[0] * rs[i], a[1] + ab[1] * t + n[1] * rs[i]]);
  const Rp = ts.map((t, i) => [a[0] + ab[0] * t - n[0] * rs[i], a[1] + ab[1] * t - n[1] * rs[i]]).reverse();
  const e = rs[3], s = rs[0];
  return {d: `M${P2(Lp[0])}${crOpen(Lp)} A${r1(e)} ${r1(e)} 0 0 0 ${P2(Rp[0])}${crOpen(Rp)} A${r1(s)} ${r1(s)} 0 0 0 ${P2(Lp[0])}Z`,
    pts: Lp.concat(Rp, [add(b, mul([d[0], d[1]], e)), sub(a, mul([d[0], d[1]], s))]), r: rs[1], a, b};
}
// gradient across a limb, lit edge toward the light
function cylFill(ctx, m, a, b, r, kind) {
  let n;
  const L2 = [L3[0], L3[1]];
  if (len2(sub(b, a)) < .5) n = norm2(L2);
  else { n = perp2(norm2(sub(b, a))); if (dot2(n, L2) < 0) n = [-n[0], -n[1]]; }
  const s = Math.abs(dot2(n, norm2(L2)));
  const c = lerp(a, b, .5);
  return ctx.lin(m, add(c, mul(n, r * 1.05)), sub(c, mul(n, r * 1.05)), s < .35 ? 'soft' : kind);
}

// Two segments as one outline (upper arm + forearm, thigh + shin): smooth through the joint instead of two
// stacked capsules. Each segment keeps its own gradient; the second is clipped into the shared outline.
function joined(a, b, c, ra, rb, rc) {
  const d1 = norm2(sub(b, a)), d2 = norm2(sub(c, b));
  const n1 = perp2(d1), n2 = perp2(d2);
  let nb = norm2(add(n1, n2)); if (len2(add(n1, n2)) < .2) nb = n1;
  const k = clamp(1 / Math.max(.45, dot2(nb, n1)), 1, 1.5);
  const turn = d1[0] * d2[1] - d1[1] * d2[0];   // which side is the inside of the bend
  const kin = .82, kout = k;
  const kp = turn > 0 ? [kin, kout] : [kout, kin];
  const m1 = lerp(a, b, .5), m2 = lerp(b, c, .5), r1m = (ra + rb) / 2 * 1.03, r2m = (rb + rc) / 2 * 1.02;
  const Lp = [add(a, mul(n1, ra)), add(m1, mul(n1, r1m)), add(b, mul(nb, rb * kp[0])), add(m2, mul(n2, r2m)), add(c, mul(n2, rc))];
  const Rp = [sub(c, mul(n2, rc)), sub(m2, mul(n2, r2m)), sub(b, mul(nb, rb * kp[1])), sub(m1, mul(n1, r1m)), sub(a, mul(n1, ra))];
  const d = `M${P2(Lp[0])}${crOpen(Lp)} A${r1(rc)} ${r1(rc)} 0 0 0 ${P2(Rp[0])}${crOpen(Rp)} A${r1(ra)} ${r1(ra)} 0 0 0 ${P2(Lp[0])}Z`;
  return {d, pts: Lp.concat(Rp, [add(c, mul(d2, rc)), sub(a, mul(d1, ra))])};
}
// a limb of two segments: joined when the depths are close and both segments read, else two capsules
function limbSolid(ctx, list, o) {
  const [a, b, c] = o.p, [ra, rb, rc] = o.r, [z1, z2] = o.z;
  const L1 = len2(sub(b, a)), L2 = len2(sub(c, b));
  const prof = o.prof || [PROF.even, PROF.even];
  if (!o.split && Math.abs(z1 - z2) < 6 && L1 > ra * .8 && L2 > rb * .8) {
    const J = joined(a, b, c, ra, rb, rc);
    const g2 = cylFill(ctx, o.m, b, c, rb, o.kind);
    const t2 = tube(b, c, rb * 1.4, rc * 1.4);
    const crease = o.crease === false ? '' : (() => {
      const d1 = norm2(sub(b, a)), d2 = norm2(sub(c, b));
      const bend = Math.acos(clamp(dot2(d1, d2), -1, 1));
      if (bend < .35) return '';
      const turn = d1[0] * d2[1] - d1[1] * d2[0];
      let nb = norm2(add(perp2(d1), perp2(d2))); if (turn < 0) nb = [-nb[0], -nb[1]];
      const p = add(b, mul(nb, rb * .7));
      const q = add(p, mul(norm2(sub(d1, d2)), -rb * .7));
      return `<path d="M${P2(add(b, mul(nb, rb * .15)))} Q${P2(p)} ${P2(q)}" fill="none" stroke="${o.m.core}" stroke-width="1" stroke-linecap="round" opacity=".7"/>`;
    })();
    const it = solid(ctx, list, {d: J.d, pts: J.pts, z: o.zj ?? Math.max(z1, z2), fill: cylFill(ctx, o.m, a, b, ra, o.kind), line: o.m.line, m: o.m, grp: o.grp, castOwn: o.castOwn,
      extra: sid => `<g clip-path="url(#${ctx.clip(sid)})"><path d="${t2.d}" fill="${g2}"/>${crease}${o.inner ? o.inner(sid) : ''}</g><use xlink:href="#${sid}" fill="none" stroke="${o.m.line}" stroke-width="1.15"/>` + (o.after || '')});
    return [it];
  }
  const t1 = tube(a, b, ra, rb, prof[0]), t2 = tube(b, c, rb, rc, prof[1]);
  const i1 = solid(ctx, list, {d: t1.d, pts: t1.pts, z: z1, fill: cylFill(ctx, o.m, a, b, ra, o.kind), line: o.m.line, m: o.m, grp: o.grp, castOwn: o.castOwn,
    extra: o.inner ? sid => `<g clip-path="url(#${ctx.clip(sid)})">${o.inner(sid)}</g><use xlink:href="#${sid}" fill="none" stroke="${o.m.line}" stroke-width="1.15"/>` : ''});
  const i2 = solid(ctx, list, {d: t2.d, pts: t2.pts, z: z2, fill: cylFill(ctx, o.m, b, c, rb, o.kind), line: o.m.line, m: o.m, grp: o.grp, castOwn: o.castOwn,
    extra: (o.inner ? sid => `<g clip-path="url(#${ctx.clip(sid)})">${o.inner(sid)}</g><use xlink:href="#${sid}" fill="none" stroke="${o.m.line}" stroke-width="1.15"/>` : '') + (o.after || '')});
  return [i1, i2];
}

/* ---------- drawables ---------- */
// Everything visible becomes an item {z, svg, sid (silhouette id), bb, recv (cast colour), cast, grp}.
// Items are sorted by depth; after each receiver, the silhouettes of nearer items are drawn again, offset along
// the light by their depth gap and clipped to the receiver: that is the cast shadow.
function solid(ctx, list, o) {
  const sid = ctx.sil(o.d);
  const fill = o.fill;
  const svg = (o.pre || '') + `<use xlink:href="#${sid}" fill="${fill}" stroke="${o.line}" stroke-width="${o.sw ?? 1.15}" stroke-linejoin="round"/>` + (o.extra ? (typeof o.extra === 'function' ? o.extra(sid) : o.extra) : '');
  const it = {z: o.z, svg, sid, bb: bbox(o.pts), recv: o.recv === false ? null : (o.recv || o.m.cast), recvOp: o.recvOp, cast: o.cast !== false, grp: o.grp, castOwn: o.castOwn, k: list.length};
  list.push(it);
  return it;
}
function emit(ctx, list) {
  list.sort((a, b) => a.z - b.z || a.k - b.k);

  let out = '';
  for (let i = 0; i < list.length; i++) {
    const d = list[i];
    out += d.svg;
    if (!d.recv || !d.sid) continue;
    const uses = [];
    for (let j = i + 1; j < list.length; j++) {
      const c = list[j];
      if (!c.cast || !c.sid) continue;
      if (c.grp && c.grp === d.grp && !c.castOwn) continue;
      const dz = c.z - d.z;
      if (dz < 1.2) continue;
      const k = clamp(dz * 0.26, 1.1, 7);
      const off = [LS[0] * k, LS[1] * k];
      const b = c.bb, r = d.bb;
      if (b[0] + off[0] > r[2] || b[2] + off[0] < r[0] || b[1] + off[1] > r[3] || b[3] + off[1] < r[1]) continue;
      uses.push(`<use xlink:href="#${c.sid}" transform="translate(${r1(off[0])} ${r1(off[1])})"/>`);
    }
    if (uses.length) out += `<g clip-path="url(#${ctx.clip(d.sid)})" fill="${d.recv}" opacity="${d.recvOp ?? .62}">${uses.join('')}</g>`;
  }
  return out;
}

/* ---------- IK ---------- */
function ik(a, t, l1, l2, pole) {
  const d = sub(t, a);
  const dist = clamp(len(d), Math.abs(l1 - l2) + .5, (l1 + l2) * .999);
  const dn = norm(d);
  const w = add(a, mul(dn, dist));
  const x = (dist * dist + l1 * l1 - l2 * l2) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let pp = sub(pole, mul(dn, dot(pole, dn)));
  if (len(pp) < 1e-4) pp = Math.abs(dn[1]) < .9 ? cross(dn, [0, 1, 0]) : cross(dn, [1, 0, 0]);
  pp = norm(pp);
  return {e: add(add(a, mul(dn, x)), mul(pp, h)), w};
}

/* ---------- body constants ---------- */
const BODY = {sh: 19, shDrop: 6, hip: 9.5, hipDrop: 4, upper: 40, fore: 37, thigh: 48, shin: 46, neck: 13};
const BUILDS = {
  regular: {name: 'Regular', sh: 1, chest: 1, waist: 1, hip: 1, limb: 1},
  soft:    {name: 'Soft',    sh: 1.02, chest: 1.08, waist: 1.2, hip: 1.14, limb: 1.1},
  broad:   {name: 'Broad',   sh: 1.12, chest: 1.1, waist: 1.04, hip: 1, limb: 1.1},
};
const TOPS = {
  tee:    {name: 'Tee', sleeve: .5, ease: 1.4, flare: 1.4, hem: .02, neck: 'crew', dip: 3},
  hoodie: {name: 'Hoodie', sleeve: 1.93, ease: 3, hem: .02, neck: 'hood', dip: 4, cuff: 'rib', band: true, pocket: true},
  shirt:  {name: 'Button shirt', sleeve: 1.4, ease: 2, hem: .1, neck: 'collar', dip: 9, cuff: 'roll', placket: true},
  knit:   {name: 'Striped knit', sleeve: 1.94, ease: 2.4, hem: .03, neck: 'crew', dip: 3.5, cuff: 'rib', band: true, stripes: true},
  dress:  {name: 'Dress', sleeve: .34, ease: 1.2, flare: 1.2, hem: 0, neck: 'scoop', dip: 6.5, skirt: .98, belt: true},
};
const BOTTOMS = {
  trousers: {name: 'Trousers', len: 1.97, ease: [3.2, 3], crease: true},
  jeans:    {name: 'Jeans', len: 1.96, ease: [2.2, 2], seams: true},
  shorts:   {name: 'Shorts', len: .58, ease: [3.6, 3.6], cuff: true},
  skirt:    {name: 'Skirt', skirt: .92},
};

/* ---------- skeleton ---------- */
function skeleton(p, O) {
  const b = p.body, B = O.build;
  const yaw = (b.yaw || 0) * D2R;
  const P = b.pelvis, N = b.neck;
  const up = norm(sub(N, P));
  let X = rotY([1, 0, 0], yaw); X = norm(sub(X, mul(up, dot(X, up))));
  const F = cross(up, X);
  const down = mul(up, -1);
  const sw = BODY.sh * B.sh;
  const S = {L: add(add(N, mul(X, -sw)), mul(down, BODY.shDrop)), R: add(add(N, mul(X, sw)), mul(down, BODY.shDrop))};
  const hw = BODY.hip * B.hip;
  const hips = {L: add(add(P, mul(X, -hw)), mul(down, BODY.hipDrop)), R: add(add(P, mul(X, hw)), mul(down, BODY.hipDrop))};
  const neckTop = add(add(N, mul(up, BODY.neck)), mul(F, 1.5));
  return {P, N, up, X, F, down, yaw, yawDeg: b.yaw || 0, S, hips, neckTop, hunch: b.hunch || 0, B};
}

/* ---------- torso and top ---------- */
function torsoLevels(sk, ease) {
  const B = sk.B;
  const raw = [[-.07, 16.6 * B.hip, 10.4 * B.hip], [.27, 14.4 * B.waist, 9.8 * B.waist], [.56, 16.8 * B.chest, 10.8 * B.chest], [.8, 19.4 * B.sh, 10.4 * B.chest], [.93, 20.2 * B.sh, 8.8]];
  return raw.map(([t, w, d]) => ({t, c: tcenter(sk, t), w: w + ease, d: d + ease * .7}));
}
function tcenter(sk, t) {
  const c = lerp(sk.P, sk.N, t);
  return add(c, mul(sk.F, -sk.hunch * 7 * Math.sin(Math.PI * clamp(t, 0, 1))));
}
const ringPt = (sk, L, a, wk = 1, dk = 1) => add(add(L.c, mul(sk.X, L.w * wk * Math.cos(a))), mul(sk.F, L.d * dk * Math.sin(a)));
function torsoShape(sk, top, ease) {
  const lv = torsoLevels(sk, ease);
  const up2 = norm2(proj(sk.up));
  const u = [-up2[1], up2[0]];  // screen axis across the torso, viewer-left to viewer-right
  const left = [], right = [];
  for (const L of lv) {
    let mn = null, mx = null;
    for (let i = 0; i < 24; i++) {
      const q = proj(ringPt(sk, L, i / 24 * TAU));
      const s = dot2(q, u);
      if (!mn || s < mn.s) mn = {s, q};
      if (!mx || s > mx.s) mx = {s, q};
    }
    left.push(mn.q); right.push(mx.q);
  }
  // hem: the front half of a ring below the hip level
  const hemL = {t: lv[0].t - top.hem, c: tcenter(sk, lv[0].t - top.hem), w: lv[0].w + .5, d: lv[0].d + .3};
  const hemPts = [];
  for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU; const w3 = ringPt(sk, hemL, a); if (dot(sub(w3, hemL.c), [0, 0, 1]) >= -0.5) hemPts.push(proj(w3)); }
  hemPts.sort((a, b) => dot2(a, u) - dot2(b, u));
  const hem = hemPts.filter(p => dot2(p, u) > dot2(left[0], u) + .5 && dot2(p, u) < dot2(right[0], u) - .5);
  // neckline: front half ring around the neck base, dipping at the front
  const nr = 7.4, nd = 6.2;
  const nc = add(sk.N, mul(sk.up, -1));
  const neckPts = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - i / 10 * Math.PI;   // from viewer-left side through the front to the right side
    neckPts.push(proj(add(add(add(nc, mul(sk.X, nr * Math.cos(a))), mul(sk.F, nd * Math.sin(a))), mul(sk.down, top.dip * Math.pow(Math.sin(a), 1.6)))));
  }
  const topL = lv[lv.length - 1];
  const shL = proj(add(add(topL.c, mul(sk.X, -topL.w * .9)), mul(sk.up, 3.4)));
  const shR = proj(add(add(topL.c, mul(sk.X, topL.w * .9)), mul(sk.up, 3.4)));
  const trL = proj(add(add(lerp(topL.c, nc, .55), mul(sk.X, -(topL.w * .9 + nr) / 2)), mul(sk.up, 5.6)));
  const trR = proj(add(add(lerp(topL.c, nc, .55), mul(sk.X, (topL.w * .9 + nr) / 2)), mul(sk.up, 5.6)));
  // order the neckline from the right shoulder to the left shoulder in screen terms
  const nk = neckPts.slice();
  if (dot2(nk[0], u) < dot2(nk[nk.length - 1], u)) nk.reverse();
  const ordered = [shL, ...lvOrder(left, 'down'), ...hem, ...lvOrder(right, 'up'), shR, trR, ...nk, trL];
  return {d: crClosed(orient(dedupe(ordered))), pts: ordered, lv, u, hemL, nc, nr, nd, left, right};
}
// levels are stored bottom (hip) to top (shoulder)
function lvOrder(chain, dir) { return dir === 'down' ? chain.slice().reverse() : chain.slice(); }

function frontPt(sk, lv, t, s, out = 0) {
  // a point on the front surface: t up the torso (0 hip .. 1 neck), s across (-1..1)
  let i = 0; while (i < lv.length - 2 && lv[i + 1].t < t) i++;
  const A = lv[i], B = lv[i + 1], k = clamp((t - A.t) / (B.t - A.t), 0, 1);
  const L = {c: tcenter(sk, t), w: A.w + (B.w - A.w) * k, d: A.d + (B.d - A.d) * k};
  const a = Math.asin(clamp(s, -1, 1));
  return add(add(L.c, mul(sk.X, L.w * Math.sin(a))), mul(sk.F, (L.d + out) * Math.cos(a)));
}
const facing = (sk, s) => { const a = Math.asin(clamp(s, -1, 1)); return add(mul(sk.X, Math.sin(a)), mul(sk.F, Math.cos(a)))[2]; };

function torsoParts(ctx, list, sk, O, zT) {
  const top = TOPS[O.top.style] || TOPS.tee;
  const M = O.top.m;
  const T = torsoShape(sk, top, top.ease);
  const lv = T.lv;
  // gradient across the chest, tilted with the spine, lit side toward the light
  const c = proj(lv[2].c), u = T.u;
  const wTop = len2(sub(T.right[3], T.left[3])) / 2 + 2;
  let n = u; if (dot2(n, [L3[0], L3[1]]) < 0) n = [-n[0], -n[1]];
  const g = ctx.lin(M, add(c, add(mul(n, wTop), [0, -8])), sub(c, add(mul(n, wTop), [0, -14])), 'torso');
  const clipRef = sid => `url(#${ctx.clip(sid)})`;
  let det = '';
  const ln = M.line;
  // folds: a couple of soft creases on the shadow side at the waist and under the chest
  const sgn = dot2(n, u) > 0 ? -1 : 1;   // shadow side in s terms
  const f1 = [frontPt(sk, lv, .34, sgn * .95), frontPt(sk, lv, .3, sgn * .6), frontPt(sk, lv, .24, sgn * .38)].map(proj);
  const f2 = [frontPt(sk, lv, .5, sgn * .98), frontPt(sk, lv, .44, sgn * .7)].map(proj);
  det += `<path d="${lineD([f1[0]]) + crOpen(f1)} M${P2(f2[0])}${crOpen(f2)}" fill="none" stroke="${M.core}" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>`;
  if (top.stripes) {
    const sc = O.top.stripe || '#e85a4f', sm = ramp(sc);
    for (const t of [.1, .26, .42, .58, .74]) {
      const pts = [];
      for (let i = 0; i <= 16; i++) { const s = -1 + i / 8; pts.push(proj(frontPt(sk, lv, t, s, .2))); }
      det += `<path d="${lineD([pts[0]])}${crOpen(pts)}" fill="none" stroke="${sm.base}" stroke-width="3.4"/>`;
    }
    det += `<use xlink:href="#SIL" fill="${ctx.lin(sm, add(c, mul(n, wTop)), sub(c, mul(n, wTop)), 'torso')}" opacity="0"/>`;
  }
  if (top.pocket) {
    const pk = [frontPt(sk, lv, .02, -.6), frontPt(sk, lv, .3, -.44), frontPt(sk, lv, .3, .44), frontPt(sk, lv, .02, .6)].map(proj);
    const pd = `M${P2(pk[0])} C${P2(lerp(pk[0], pk[1], .6))} ${P2(lerp(pk[0], pk[1], .9))} ${P2(pk[1])} L${P2(pk[2])} C${P2(lerp(pk[3], pk[2], .9))} ${P2(lerp(pk[3], pk[2], .6))} ${P2(pk[3])}`;
    det += `<path d="${pd}Z" fill="${M.shade}" opacity=".28"/><path d="${pd}" fill="none" stroke="${ln}" stroke-width="1"/>`;
    const o1 = [frontPt(sk, lv, .05, -.62), frontPt(sk, lv, .2, -.52), frontPt(sk, lv, .29, -.46)].map(proj);
    const o2 = [frontPt(sk, lv, .05, .62), frontPt(sk, lv, .2, .52), frontPt(sk, lv, .29, .46)].map(proj);
    det += `<path d="M${P2(o1[0])}${crOpen(o1)} M${P2(o2[0])}${crOpen(o2)}" fill="none" stroke="${M.core}" stroke-width="1.6" opacity=".5"/>`;
  }
  if (top.placket) {
    const pl = []; for (let i = 0; i <= 6; i++) pl.push(proj(frontPt(sk, lv, .84 - i * .155, .02)));
    det += `<path d="M${P2(pl[0])}${crOpen(pl)}" fill="none" stroke="${M.shade}" stroke-width="2.6"/><path d="M${P2(pl[0])}${crOpen(pl)}" fill="none" stroke="${ln}" stroke-width=".8" opacity=".8"/>`;
    for (let i = 1; i <= 4; i++) { const b = proj(frontPt(sk, lv, .78 - i * .17, .07, .3)); det += `<circle cx="${r1(b[0])}" cy="${r1(b[1])}" r="1.05" fill="${mix(M.base, '#ffffff', .6)}" stroke="${ln}" stroke-width=".5"/>`; }
    // chest pocket
    const s0 = dot2(u, [L3[0], L3[1]]) > 0 ? -1 : 1;
    const cp = [frontPt(sk, lv, .66, s0 * .62), frontPt(sk, lv, .66, s0 * .28), frontPt(sk, lv, .52, s0 * .3), frontPt(sk, lv, .52, s0 * .6)].map(proj);
    if (facing(sk, s0 * .45) > .1) det += `<path d="${polyD(cp)}" fill="${M.shade}" opacity=".35" stroke="${ln}" stroke-width=".8" stroke-linejoin="round"/>`;
  }
  if (top.band) {
    // ribbed hem band
    const bp = [];
    for (let i = 0; i <= 16; i++) { const s = -1 + i / 8; bp.push(proj(frontPt(sk, lv, lv[0].t - top.hem + .03, s, .3))); }
    det += `<path d="M${P2(bp[0])}${crOpen(bp)}" fill="none" stroke="${M.shade}" stroke-width="4.2"/><path d="M${P2(bp[0])}${crOpen(bp)}" fill="none" stroke="${M.core}" stroke-width=".8" stroke-dasharray=".6 1.6" opacity=".7"/>`;
  }
  if (top.belt) {
    const bp = [];
    for (let i = 0; i <= 16; i++) { const s = -1 + i / 8; bp.push(proj(frontPt(sk, lv, .25, s, .2))); }
    det += `<path d="M${P2(bp[0])}${crOpen(bp)}" fill="none" stroke="${M.core}" stroke-width="2.6"/>`;
  }
  // neckline trims
  const nk = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI - i / 10 * Math.PI; nk.push(proj(add(add(add(T.nc, mul(sk.X, T.nr * Math.cos(a))), mul(sk.F, T.nd * Math.sin(a))), mul(sk.down, top.dip * Math.pow(Math.sin(a), 1.6))))); }
  let neckTrim = '';
  if (top.neck === 'crew' || top.neck === 'scoop') neckTrim = `<path d="M${P2(nk[0])}${crOpen(nk)}" fill="none" stroke="${M.shade}" stroke-width="2.6"/><path d="M${P2(nk[0])}${crOpen(nk)}" fill="none" stroke="${ln}" stroke-width="1"/>`;
  if (top.neck === 'hood') {
    // the rolled front edge of the hood around the neck, and the drawstrings
    const hk = []; for (let i = 0; i <= 10; i++) { const a = Math.PI - i / 10 * Math.PI; hk.push(proj(add(add(add(T.nc, mul(sk.X, (T.nr + 3) * Math.cos(a))), mul(sk.F, (T.nd + 3) * Math.sin(a))), mul(sk.down, (top.dip + 2) * Math.pow(Math.sin(a), 1.4))))); }
    neckTrim = `<path d="M${P2(hk[0])}${crOpen(hk)}" fill="none" stroke="${ln}" stroke-width="5.6" stroke-linecap="round"/><path d="M${P2(hk[0])}${crOpen(hk)}" fill="none" stroke="${M.lit}" stroke-width="3.6" stroke-linecap="round"/>`;
    for (const s of [-.24, .24]) {
      const a = proj(frontPt(sk, lv, .92, s, 1.5)), b = proj(frontPt(sk, lv, .72, s * 1.15, 1.5)), e = proj(frontPt(sk, lv, .62, s * 1.1, 1.5));
      const sc = O.top.string || '#fff2e0';
      neckTrim += `<path d="M${P2(a)} Q${P2(b)} ${P2(e)}" fill="none" stroke="${ln}" stroke-width="2.6" stroke-linecap="round"/><path d="M${P2(a)} Q${P2(b)} ${P2(e)}" fill="none" stroke="${sc}" stroke-width="1.4" stroke-linecap="round"/>`;
      neckTrim += `<circle cx="${r1(e[0])}" cy="${r1(e[1] + .6)}" r="1.4" fill="${O.top.aglet || '#ff6f61'}" stroke="${ln}" stroke-width=".7"/>`;
    }
  }
  if (top.neck === 'collar') {
    for (const sd of [-1, 1]) {
      const a = proj(add(add(T.nc, mul(sk.X, sd * (T.nr + .8))), mul(sk.up, 2.2)));
      const tip = proj(add(add(add(T.nc, mul(sk.X, sd * 6.5)), mul(sk.F, T.nd + 2.5)), mul(sk.down, 9.5)));
      const v = proj(add(add(T.nc, mul(sk.F, T.nd + 1.5)), mul(sk.down, top.dip)));
      const o = proj(add(add(add(T.nc, mul(sk.X, sd * (T.nr + 4.5))), mul(sk.F, 2)), mul(sk.down, 2.5)));
      neckTrim += `<path d="M${P2(a)} L${P2(v)} L${P2(tip)} L${P2(o)} Z" fill="${M.lit}" stroke="${ln}" stroke-width="1" stroke-linejoin="round"/>`;
    }
  }
  const it = solid(ctx, list, {d: T.d, pts: T.pts, z: zT, fill: g, line: ln, m: M, grp: 'torso',
    extra: sid => `<g clip-path="${clipRef(sid)}">${det.replace('#SIL', '#' + sid)}</g><use xlink:href="#${sid}" fill="none" stroke="${ln}" stroke-width="1.15"/>${neckTrim}`});
  return {it, T};
}

// the part of the top that sits behind the neck: hood, collar back, or the inside of the neckline
function collarBack(ctx, list, sk, O, z) {
  const top = TOPS[O.top.style] || TOPS.tee, M = O.top.m;
  const nc = add(sk.N, mul(sk.up, -1));
  if (top.neck === 'hood') {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + i / 12 * Math.PI;  // the back half
      const r = 13.5;
      pts.push(proj(add(add(add(nc, mul(sk.X, r * Math.cos(a))), mul(sk.F, 10 * Math.sin(a))), mul(sk.up, 5 + 6 * Math.sin(i / 12 * Math.PI)))));
    }
    pts.push(proj(add(add(nc, mul(sk.X, 12)), mul(sk.down, 2))));
    pts.push(proj(add(add(nc, mul(sk.X, -12)), mul(sk.down, 2))));
    const h = orient(hull(pts));
    const c = proj(nc);
    solid(ctx, list, {d: crClosed(h), pts: h, z, fill: ctx.lin(M, add(c, [-14, -6]), add(c, [14, 6]), 'cloth'), line: M.line, m: M, grp: 'torso', recv: M.cast,
      extra: `<path d="M${P2(proj(add(add(nc, mul(sk.X, -9)), mul(sk.up, 3))))} Q${P2(proj(add(add(nc, mul(sk.F, -7)), mul(sk.up, 9))))} ${P2(proj(add(add(nc, mul(sk.X, 9)), mul(sk.up, 3))))}" fill="none" stroke="${M.core}" stroke-width="1.2" opacity=".6"/>`});
  } else {
    // inside back of the neckline: a darker band so the neck sits inside the garment
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI + i / 10 * Math.PI; pts.push(proj(add(add(add(nc, mul(sk.X, 8 * Math.cos(a))), mul(sk.F, 6.8 * Math.sin(a))), mul(sk.up, top.neck === 'collar' ? 4.2 : 1.6)))); }
    pts.push(proj(add(nc, mul(sk.down, 3))));
    const h = orient(hull(pts));
    solid(ctx, list, {d: crClosed(h), pts: h, z, fill: top.neck === 'collar' ? M.shade : M.core, line: M.line, m: M, grp: 'torso', recv: false});
  }
}

/* ---------- hands ---------- */
// Hand shapes: per finger [splay, flex1, flex2, flex3] in degrees (flex curls toward the palm, negative bends
// back), thumb [spread, opposition, flex1, flex2]. A hand is a small 3D model: a palm slab and five chains.
const HANDS = {
  relax:   {f: [[5, 16, 22, 12], [0, 20, 26, 14], [-5, 24, 28, 15], [-10, 28, 30, 16]], t: [26, 18, 10, 12]},
  open:    {f: [[14, 2, 4, 2], [3, 0, 2, 1], [-8, 2, 3, 2], [-19, 4, 4, 2]], t: [64, 4, 2, 0]},
  flat:    {f: [[3, 0, 2, 0], [0, 0, 2, 0], [-3, 0, 2, 0], [-6, 0, 2, 0]], t: [22, 14, 4, 2]},
  fist:    {f: [[2, 90, 100, 55], [0, 92, 104, 55], [-2, 94, 104, 55], [-4, 92, 100, 55]], t: [24, 62, 30, 24]},
  point:   {f: [[4, 0, 4, 2], [0, 92, 104, 55], [-2, 94, 104, 55], [-4, 92, 100, 55]], t: [22, 58, 30, 24]},
  grip:    {f: [[3, 62, 64, 30], [0, 64, 66, 30], [-3, 66, 66, 30], [-6, 68, 66, 30]], t: [46, 42, 18, 10]},
  hook:    {f: [[4, 46, 52, 26], [1, 48, 54, 28], [-2, 50, 54, 28], [-5, 52, 54, 28]], t: [40, 30, 12, 8]},
  pull:    {f: [[3, 30, 62, 40], [0, 32, 64, 40], [-3, 34, 64, 40], [-6, 36, 62, 38]], t: [48, 36, 20, 16]},
  stretch: {f: [[5, -34, -10, -4], [1, -36, -10, -4], [-3, -34, -10, -4], [-8, -30, -8, -3]], t: [30, 6, -8, -6]},
  shade:   {f: [[2, 10, 8, 4], [0, 10, 8, 4], [-2, 10, 8, 4], [-4, 11, 8, 4]], t: [16, 22, 8, 4]},
  rest:    {f: [[5, 14, 14, 6], [1, 16, 16, 7], [-3, 17, 16, 7], [-8, 18, 16, 7]], t: [34, 14, 6, 4]},
  clutch:  {f: [[12, 48, 46, 24], [4, 52, 48, 26], [-4, 54, 50, 26], [-12, 56, 50, 26]], t: [56, 34, 24, 14]},
  shh:     {f: [[2, 4, 6, 2], [0, 86, 100, 55], [-2, 90, 100, 55], [-4, 88, 96, 55]], t: [20, 56, 30, 22]},
  tipgrip: {f: [[3, 18, 62, 40], [0, 20, 64, 40], [-3, 22, 64, 40], [-6, 26, 62, 38]], t: [30, 30, 18, 12]},
  wave:    {f: [[10, 4, 6, 2], [2, 2, 4, 2], [-6, 4, 6, 2], [-14, 6, 6, 2]], t: [48, 8, 4, 2]},
};
const FING = [
  {b: [8.5, 3.2], l: [4.3, 2.8, 2.2], r: 1.4},
  {b: [8.9, 1.05], l: [4.8, 3.1, 2.4], r: 1.45},
  {b: [8.6, -1.1], l: [4.5, 2.9, 2.2], r: 1.38},
  {b: [7.9, -3.15], l: [3.5, 2.2, 1.9], r: 1.22},
];
const PALM = [[0, -3.2], [2.4, -4], [7.9, -4.4], [9, -1.5], [9.1, 1.4], [8.5, 4.3], [3, 4.4], [.2, 3.4]];

function handParts(ctx, list, o) {
  const {k, W, E, A, skin, zH, grp} = o;
  const h = k === 'L' ? 1 : -1;               // L is the character's right hand
  let D = norm(A.dir || sub(W, E));
  let N = norm(A.palm || o.defPalm);
  N = sub(N, mul(D, dot(N, D))); if (len(N) < .05) N = cross(D, [0, 0, 1]); N = norm(N);
  const T = mul(norm(cross(N, D)), h);
  const S = HANDS[A.hand || 'relax'] || HANDS.relax;
  const hs = 1.42 * ps(W[2]) * (o.limb || 1) * (A.size || 1);
  const at = (d, t, n) => add(W, add(add(mul(D, d * hs), mul(T, t * hs)), mul(N, n * hs)));
  const pr = palmRamp(skin);
  const parts = [];
  const silParts = [];
  // palm slab
  const slab = [];
  for (const [d, t] of PALM) { slab.push(proj(at(d, t, 1.75))); slab.push(proj(at(d, t, -1.75))); }
  const ph = orient(dedupe(hull(slab)));
  const palmSide = N[2] > 0.04;
  const nVis = palmSide ? N : mul(N, -1);
  const palmCol = shadeAt(palmSide ? pr : skin, dot(nVis, L3) * .9 + .1);
  const pc = proj(at(4.6, 0, 0));
  let palmSvg = `<path d="${crClosed(ph, .9)}" fill="${palmCol}" stroke="${skin.line}" stroke-width="1" stroke-linejoin="round"/>`;
  if (palmSide && N[2] > .35) {
    const c1 = [at(6.3, -4, 1.76), at(5.4, -.5, 1.76), at(6.8, 2.6, 1.76)].map(proj);
    const c2 = [at(1.6, 2.6, 1.76), at(4.4, .6, 1.76), at(7.4, .2, 1.76)].map(proj);
    palmSvg += `<path d="M${P2(c1[0])}${crOpen(c1)} M${P2(c2[0])}${crOpen(c2)}" fill="none" stroke="${pr.shade}" stroke-width=".7" stroke-linecap="round"/>`;
  }
  parts.push({z: pc[2], svg: palmSvg});
  silParts.push(crClosed(ph, .9));
  // the knuckles' rotation axis is fixed per finger: flex rotates about it, so a curl can pass 90 degrees
  const chain = (base, dir0, hinge, lens, flex, r, nrm0, isThumb) => {
    const pts = [base], nrms = [];
    let cur = dir0, nr = nrm0, p = base;
    for (let j = 0; j < lens.length; j++) {
      const a = (flex[j] || 0) * D2R;
      cur = rotAxis(cur, hinge, a); nr = rotAxis(nr, hinge, a);
      p = add(p, mul(cur, lens[j] * hs)); pts.push(p); nrms.push(nr);
    }
    const p2 = pts.map(proj);
    const zf = p2.reduce((s, q) => s + q[2], 0) / p2.length;
    const rs = [r, r * .93, r * .84].map(v => v * hs);
    let out = '', fill = '';
    for (let j = 0; j < 3; j++) {
      out += `<path d="M${P2(p2[j])} L${P2(p2[j + 1])}" stroke="${skin.line}" stroke-width="${r2(rs[j] * 2 + 1.7)}" stroke-linecap="round"/>`;
      const nv = nrms[j][2] > 0 ? nrms[j] : mul(nrms[j], -1);
      const pal = nrms[j][2] > 0;   // the palm side of this segment faces us
      const col = shadeAt(pal ? pr : skin, dot(nv, L3) * .85 + .12);
      fill += `<path d="M${P2(p2[j])} L${P2(p2[j + 1])}" stroke="${col}" stroke-width="${r2(rs[j] * 2)}" stroke-linecap="round"/>`;
      silParts.push(tube(p2[j], p2[j + 1], rs[j], rs[j]).d);
    }
    // nail on the back of the last segment
    const nl = nrms[2];
    const segLen = len2(sub(p2[3], p2[2]));
    if (nl[2] < -0.15 && segLen > 1) {
      const m = lerp(p2[2], p2[3], .6), ang = Math.atan2(p2[3][1] - p2[2][1], p2[3][0] - p2[2][0]) / D2R;
      fill += `<ellipse cx="${r1(m[0])}" cy="${r1(m[1])}" rx="${r2(Math.min(segLen * .42, rs[2] * .95))}" ry="${r2(rs[2] * .62 * Math.min(1, -nl[2] * 1.4))}" transform="rotate(${r1(ang)} ${r1(m[0])} ${r1(m[1])})" fill="${skin.nail}" opacity=".9"/>`;
    }
    // a lit knuckle tick on the back of the hand side
    if (!isThumb && nrms[0][2] < -.2 && Math.abs(flex[0] || 0) > 35) {
      const m = p2[1];
      fill += `<circle cx="${r1(m[0] + L3[0] * rs[0] * .35)}" cy="${r1(m[1] + L3[1] * rs[0] * .35)}" r="${r2(rs[0] * .45)}" fill="${skin.hi}" opacity=".55"/>`;
    }
    parts.push({z: zf, svg: out + fill});
  };
  for (let i = 0; i < 4; i++) {
    const F = FING[i], fs = S.f[i];
    const base = at(F.b[0], F.b[1], 0);
    const dir0 = rotAxis(D, N, h * fs[0] * D2R * (h > 0 ? 1 : 1));
    const hinge = norm(cross(dir0, N));
    chain(base, dir0, hinge, F.l, fs.slice(1), F.r, N, false);
  }
  // thumb
  const ts = S.t;
  let tdir = norm(add(mul(D, Math.cos(ts[0] * D2R)), mul(T, Math.sin(ts[0] * D2R))));
  tdir = rotAxis(tdir, norm(cross(tdir, N)), ts[1] * D2R);
  const toward = norm(add(mul(T, -1), mul(N, 1.1)));
  let th = cross(tdir, toward); th = len(th) < .05 ? norm(cross(tdir, N)) : norm(th);
  const tn = norm(add(mul(T, 1), mul(N, -.6)));
  chain(at(1.4, 3.3, 1.1), tdir, th, [3.6, 3.0, 2.5], [0, ts[2], ts[3]], 1.62, mul(tn, -1), true);
  parts.sort((a, b) => a.z - b.z);
  const svg = parts.map(p => p.svg).join('');
  const sid = ctx.sil(silParts.join(' '));
  const pts = ph.concat([proj(at(14, 0, 0)), proj(at(18, 2, 0)), proj(at(6, 9, 0))]);
  list.push({z: zH, svg, sid, bb: bbox(pts.concat(ph)), recv: skin.cast, cast: true, grp, castOwn: true, k: list.length});
}

/* ---------- arms ---------- */
function armParts(ctx, list, sk, k, A, O, flags) {
  const B = sk.B;
  const S = sk.S[k];
  const side = k === 'L' ? -1 : 1;
  const pole = A.pole || add(add(mul(sk.F, -1), mul(sk.X, side * .5)), [0, .2, 0]);
  const {e: E, w: W} = ik(S, A.w, BODY.upper, BODY.fore, pole);
  const Sp = proj(S), Ep = proj(E), Wp = proj(W);
  const lb = B.limb;
  const rS = 5.6 * lb * ps(S[2]), rE = 4.3 * lb * ps(E[2]), rW = 3.2 * lb * ps(W[2]);
  const zb = A.z || 0;
  const zU = (S[2] + E[2]) / 2 + 2 + zb, zF = (E[2] + W[2]) / 2 + 2.3 + zb + (A.zf || 0);
  const skin = O.skin, top = TOPS[O.top.style] || TOPS.tee, M = O.top.m;
  const sl = O.top.sleeve ?? top.sleeve;
  const grp = 'arm' + k;
  // bare skin under/after the sleeve
  if (sl < 1) limbSolid(ctx, list, {p: [Sp, Ep, Wp], r: [rS, rE, rW], z: [zU, zF], m: skin, kind: 'skin', grp, prof: [PROF.upper, PROF.fore], crease: sl < .6});
  else if (sl < 1.97) {
    const a = lerp(Ep, Wp, (sl - 1) * .6);
    const t = tube(a, Wp, rE * .95, rW, PROF.fore);
    solid(ctx, list, {d: t.d, pts: t.pts, z: zF, fill: cylFill(ctx, skin, Ep, Wp, rE, 'skin'), line: skin.line, m: skin, grp});
  }
  // sleeve
  const ez = top.ease + .6;
  const at = t => t <= 1 ? lerp(Sp, Ep, t) : lerp(Ep, Wp, t - 1);
  const rAt = t => t <= 1 ? rS + (rE - rS) * t : rE + (rW - rE) * (t - 1);
  const sleeveSegs = [];
  const stripeM = top.stripes ? (O.top.stripeM || ramp(O.top.stripe || '#e85a4f')) : null;
  const stripesOn = (segs) => {
    let s = '';
    for (const [a, b, ra, rb] of segs) {
      if (len2(sub(b, a)) < 3) continue;
      const d = norm2(sub(b, a)), n = perp2(d);
      for (let q = .2; q < .99; q += .27) {
        const c = lerp(a, b, q), r = ra + (rb - ra) * q + 1;
        const bow = mul(d, r * .3 * (d[1] >= 0 ? 1 : -1));
        s += `M${P2(add(c, mul(n, r)))} Q${P2(add(c, bow))} ${P2(sub(c, mul(n, r)))} `;
      }
    }
    return s ? `<path d="${s}" fill="none" stroke="${stripeM.base}" stroke-width="3.4"/>` : '';
  };
  if (sl > 0) {
    const flare = top.flare || 0;
    if (sl <= 1) {
      sleeveSegs.push([Sp, at(sl), rS + ez, rAt(sl) + ez + flare, zU + .4]);
      const t = tube(Sp, at(sl), rS + ez, rAt(sl) + ez + flare, PROF.sleeve);
      solid(ctx, list, {d: t.d, pts: t.pts, z: zU + .4, fill: cylFill(ctx, M, Sp, at(sl), rS + ez, 'cloth'), line: M.line, m: M, grp, castOwn: true,
        extra: stripeM ? sid => `<g clip-path="url(#${ctx.clip(sid)})">${stripesOn(sleeveSegs)}</g><use xlink:href="#${sid}" fill="none" stroke="${M.line}" stroke-width="1.1"/>` : ''});
    } else {
      const e = at(sl);
      sleeveSegs.push([Sp, Ep, rS + ez, rE + ez, zU + .4], [Ep, e, rE + ez - .2, rAt(sl) + ez, zF + .4]);
      limbSolid(ctx, list, {p: [Sp, Ep, e], r: [rS + ez, rE + ez - .2, rAt(sl) + ez], z: [zU + .4, zF + .4], m: M, kind: 'cloth', grp, castOwn: true,
        prof: [PROF.sleeve, PROF.sleeve], inner: stripeM ? () => stripesOn(sleeveSegs) : null});
    }
  }
  // cuff detail at the sleeve end
  if (sl > 0 && sleeveSegs.length) {
    const [a, b, , rb, z] = sleeveSegs[sleeveSegs.length - 1];
    const d = norm2(sub(b, a)), n = perp2(d);
    const L = len2(sub(b, a));
    let s = '';
    if (top.cuff === 'rib' && L > 4) {
      const c0 = sub(b, mul(d, 4.2));
      const t = tube(c0, b, rb - .3, rb - .3);
      const cm = O.top.mRib || M;
      s = `<path d="${t.d}" fill="${cylFill(ctx, cm, c0, b, rb, 'cloth')}" stroke="${M.line}" stroke-width="1"/>`;
      for (const q of [-.55, 0, .55]) s += `<path d="M${P2(add(c0, mul(n, rb * q)))} L${P2(add(b, mul(n, rb * q)))}" stroke="${M.core}" stroke-width=".6" opacity=".6"/>`;
    } else if (top.cuff === 'roll' && L > 4) {
      const c0 = sub(b, mul(d, 5));
      const t = tube(c0, b, rb + 1, rb + 1);
      s = `<path d="${t.d}" fill="${cylFill(ctx, M, c0, b, rb, 'cloth')}" stroke="${M.line}" stroke-width="1"/><path d="M${P2(add(lerp(c0, b, .45), mul(n, rb + 1)))} L${P2(sub(lerp(c0, b, .45), mul(n, rb + 1)))}" stroke="${M.shade}" stroke-width=".9"/>`;
    } else if (sl < 1 || top.flare) {
      const c0 = sub(b, mul(d, 2.2)), r = rb + .2;
      s = `<path d="M${P2(add(c0, mul(n, r)))} Q${P2(add(c0, mul(d, r * .3)))} ${P2(sub(c0, mul(n, r)))}" fill="none" stroke="${M.shade}" stroke-width="1" stroke-dasharray="1.2 1"/>`;
    }
    if (s) list.push({z: z + .05, svg: s, k: list.length});
  }
  // hand: before the sleeve end so the cuff overlaps the wrist, unless the hand points at us
  const hc = add(W, mul(norm(A.dir || sub(W, E)), 9));
  const handFront = hc[2] - W[2] > 3.5 || (A.handZ || 0) > 0;
  const zH = (sl >= 1.9 ? zF + (handFront ? .7 : .2) : zF + .5) + (A.handZ || 0);
  const defPalm = mul(sk.X, k === 'L' ? 1 : -1);
  handParts(ctx, list, {k, W, E, A, skin, zH, grp, defPalm, limb: lb});
  // the signature: a pasta-yellow scrunchie, always on one wrist
  if (flags.band) {
    const c = lerp(Ep, Wp, sl >= 1.9 ? .86 : .9);
    const r = (sl >= 1.9 ? rAt(1.86) + ez : rAt(1.9)) + 1.3;
    const d = norm2(sub(Wp, Ep)), n = perp2(d);
    const a = sub(c, mul(d, 1.9)), b = add(c, mul(d, 1.9));
    const t = tube(a, b, r, r);
    const bm = O.bandM;
    let s = '';
    for (const q of [-.5, .1, .62]) s += `<path d="M${P2(add(a, mul(n, r * q)))} Q${P2(add(c, add(mul(n, r * q), mul(d, .8))))} ${P2(add(b, mul(n, r * q)))}" fill="none" stroke="${bm.shade}" stroke-width=".8"/>`;
    solid(ctx, list, {d: t.d, pts: t.pts, z: zF + .9, fill: cylFill(ctx, bm, a, b, r, 'cloth'), line: bm.line, m: bm, grp, castOwn: true, extra: s});
  }
  return {S, E, W, zU, zF};
}

/* ---------- legs, bottoms, shoes ---------- */
function legParts(ctx, list, sk, k, Lg, O, zTorso) {
  const B = sk.B;
  const H = sk.hips[k];
  const side = k === 'L' ? -1 : 1;
  const pole = Lg.pole || add(sk.F, mul(sk.X, side * .12));
  const {e: K, w: A} = ik(H, Lg.a, BODY.thigh, BODY.shin, pole);
  const Hp = proj(H), Kp = proj(K), Ap = proj(A);
  const lb = B.limb;
  const rH = 7.4 * lb * ps(H[2]) * (B.hip > 1.05 ? 1.06 : 1), rK = 5.2 * lb * ps(K[2]), rA = 3.5 * lb * ps(A[2]);
  const zb = Lg.z || 0;
  // a standing thigh tucks under the top's hem; a seated one (knee toward us) comes out over the lap
  const seated = (K[1] - H[1]) < BODY.thigh * .6;
  const zT = (Lg.zT != null ? Lg.zT : seated ? (H[2] + K[2]) / 2 : Math.min((H[2] + K[2]) / 2, zTorso - 1.5)) + zb;
  const zS = (K[2] + A[2]) / 2 + zb + .2;
  const skin = O.skin, bt = O.bottom, BS = BOTTOMS[bt.style] || BOTTOMS.trousers, M = bt.m;
  const dress = (TOPS[O.top.style] || {}).skirt;
  const covered = dress ? (O.top.long ? 1.9 : 0) : (BS.len || 0);
  const grp = 'leg' + k;
  const longDress = dress && O.top.long;
  if (covered < 1 && !longDress) limbSolid(ctx, list, {p: [Hp, Kp, Ap], r: [rH, rK, rA], z: [zT, zS], zj: zT, m: skin, kind: 'skin', grp, prof: [PROF.thigh, PROF.shin], crease: false});
  else if (covered < 1.95) {
    const a0 = covered > 1 ? lerp(Kp, Ap, covered - 1) : Kp;
    const t = tube(a0, Ap, rK, rA, PROF.shin);
    solid(ctx, list, {d: t.d, pts: t.pts, z: zS, fill: cylFill(ctx, skin, Kp, Ap, rK, 'skin'), line: skin.line, m: skin, grp});
  }
  if (covered < 1.95) {
    // socks
    const sk0 = lerp(Kp, Ap, .8);
    const st = tube(sk0, Ap, rA * 1.18 + .5, rA * 1.1 + .6);
    const sm = O.sockM;
    solid(ctx, list, {d: st.d, pts: st.pts, z: zS + .1, fill: cylFill(ctx, sm, sk0, Ap, rA, 'cloth'), line: sm.line, m: sm, grp, castOwn: true,
      extra: `<path d="M${P2(add(sk0, mul(perp2(norm2(sub(Ap, Kp))), rA * 1.2)))} L${P2(sub(sk0, mul(perp2(norm2(sub(Ap, Kp))), rA * 1.2)))}" stroke="${sm.shade}" stroke-width="1"/>`});
  }
  if (covered > 0 && !dress) {
    const [e1, e2] = BS.ease;
    const at = t => t <= 1 ? lerp(Hp, Kp, t) : lerp(Kp, Ap, t - 1);
    const rAt = t => t <= 1 ? rH + (rK - rH) * t : rK + (rA - rK) * (t - 1);
    if (covered <= 1) {
      const e = at(covered);
      const t = tube(Hp, e, rH + e1, rAt(covered) + e1 + 1.2, PROF.sleeve);
      const d = norm2(sub(e, Hp)), n = perp2(d), r = rAt(covered) + e1 + 1.2;
      solid(ctx, list, {d: t.d, pts: t.pts, z: zT + .4, fill: cylFill(ctx, M, Hp, e, rH + e1, 'cloth'), line: M.line, m: M, grp, castOwn: true,
        extra: BS.cuff ? `<path d="M${P2(add(sub(e, mul(d, 3)), mul(n, r)))} Q${P2(sub(e, mul(d, 1.6)))} ${P2(sub(sub(e, mul(d, 3)), mul(n, r)))}" fill="none" stroke="${M.shade}" stroke-width="1.1"/>` : ''});
    } else {
      const e = at(covered);
      const re = rA + e2 + .9;
      let inner = '';
      if (BS.crease) inner = `<path d="M${P2(lerp(Hp, Kp, .3))} L${P2(lerp(Hp, Kp, .92))} M${P2(lerp(Kp, e, .08))} L${P2(lerp(Kp, e, .92))}" stroke="${M.lit}" stroke-width=".9" opacity=".6"/>`;
      if (BS.seams) {
        const n1 = perp2(norm2(sub(Kp, Hp))), n2 = perp2(norm2(sub(e, Kp)));
        const o1 = -side * (rH + e1 - 1.8), o2 = -side * (rK + e2 - 1.6), o3 = -side * (re - 1.4);
        inner = `<path d="M${P2(add(lerp(Hp, Kp, .12), mul(n1, o1)))} L${P2(add(Kp, mul(n2, o2)))} L${P2(add(e, mul(n2, o3)))}" fill="none" stroke="#e9bd62" stroke-width=".7" stroke-dasharray="1.3 1" opacity=".9"/>`;
      }
      // the hem sits on the shoe: a small break
      const d2 = norm2(sub(e, Kp)), n2 = perp2(d2);
      const hem = `<path d="M${P2(add(sub(e, mul(d2, 2.2)), mul(n2, re)))} Q${P2(add(e, mul(d2, .4)))} ${P2(sub(sub(e, mul(d2, 2.2)), mul(n2, re)))}" fill="none" stroke="${M.core}" stroke-width="1" opacity=".7"/>`;
      limbSolid(ctx, list, {p: [Hp, Kp, e], r: [rH + e1, rK + e2, re], z: [zT + .4, zS + .5], zj: zT + .4, m: M, kind: 'cloth', grp, castOwn: true, prof: [PROF.sleeve, PROF.sleeve], inner: () => inner + hem});
    }
  }
  // shoe: a 3D box of a foot (heel, toe, width), hulled, so a foot pointing at us still has a shape
  const fd0 = Lg.foot ? norm(Lg.foot) : norm(add(sk.F, mul(sk.X, side * .3)));
  const fd = norm([fd0[0], 0, fd0[2]]);
  const fx = norm(cross([0, -1, 0], fd));   // across the foot
  const tip = Lg.tip || 0;
  const sole = O.soleM, shoe = O.shoeM;
  const fl = 17 - tip * 3, fw = 4.4;
  const base = add(A, [0, 7.4 - tip * 4, 0]);
  const heelB = add(base, mul(fd, -3.4)), toeB = add(add(base, mul(fd, fl - 3.4)), [0, tip * 9, 0]);
  const ball = lerp(heelB, toeB, .68);
  const box = [];
  const pushRing = (c, w, hgt) => { for (const sw of [-1, 1]) { box.push(proj(add(c, mul(fx, sw * w)))); box.push(proj(add(add(c, mul(fx, sw * w * .8)), [0, -hgt, 0]))); } };
  pushRing(heelB, fw * .85, 6.4);
  pushRing(ball, fw * 1.08, 4.6);
  pushRing(toeB, fw * .7, 3.2);
  box.push(proj(add(toeB, mul(fd, 1.6))));
  box.push(proj(add(A, [0, -1.5, 0])));
  const up = orient(dedupe(hull(box)));
  const solePts = [];
  for (const c of [heelB, ball, toeB]) for (const sw of [-1, 1]) { solePts.push(proj(add(c, mul(fx, sw * fw * 1.05)))); solePts.push(proj(add(add(c, mul(fx, sw * fw * 1.05)), [0, 2.4, 0]))); }
  solePts.push(proj(add(add(toeB, mul(fd, 1.8)), [0, 1.2, 0])));
  const sh = orient(dedupe(hull(solePts)));
  const hp = proj(heelB), tp = proj(toeB);
  const zF = (A[2] + base[2]) / 2 + Math.max(0, fd[2]) * 4 + zb + .1;
  const bc = proj(lerp(heelB, toeB, .5));
  const lp = proj(add(lerp(heelB, toeB, .62), [0, -4.2, 0]));
  const lp2 = proj(add(lerp(heelB, toeB, .46), [0, -5, 0]));
  const lc = mix(shoe.base, '#ffffff', .75);
  const lw = fw * .55;
  const lace = `<path d="M${P2(add(lp, mul(proj(fx), -lw)))} L${P2(add(lp, mul(proj(fx), lw)))} M${P2(add(lp2, mul(proj(fx), -lw)))} L${P2(add(lp2, mul(proj(fx), lw)))}" stroke="${shoe.line}" stroke-width="1.9" stroke-linecap="round"/><path d="M${P2(add(lp, mul(proj(fx), -lw)))} L${P2(add(lp, mul(proj(fx), lw)))} M${P2(add(lp2, mul(proj(fx), -lw)))} L${P2(add(lp2, mul(proj(fx), lw)))}" stroke="${lc}" stroke-width=".9" stroke-linecap="round"/>`;
  const stripe = O.shoeStripe ? `<path d="M${P2(proj(add(add(heelB, mul(fx, fw * .95 * (fx[2] > 0 ? 1 : -1))), [0, -2.6, 0])))} Q${P2(proj(add(add(ball, mul(fx, fw * 1.1 * (fx[2] > 0 ? 1 : -1))), [0, -2.6, 0])))} ${P2(proj(add(add(ball, mul(fx, fw * (fx[2] > 0 ? 1 : -1))), [0, -4.2, 0])))}" fill="none" stroke="${O.shoeStripe}" stroke-width="1.6" stroke-linecap="round"/>` : '';
  solid(ctx, list, {d: crClosed(up, .6), pts: up.concat(sh), z: zF, fill: ctx.lin(shoe, add(bc, [-4, -6]), add(bc, [4, 5]), 'cloth'), line: shoe.line, m: shoe, grp,
    pre: `<path d="${crClosed(sh, .4)}" fill="${sole.base}" stroke="${sole.line}" stroke-width="1"/>`, extra: stripe + (Math.abs(fd[2]) > .5 || len2(sub(tp, hp)) > 7 ? lace : '')});
  return {H, K, A, heel: proj(add(heelB, [0, 2.4, 0])), toe: proj(add(toeB, [0, 2.4, 0])), zT};
}

function pelvisPiece(ctx, list, sk, O, legs, z) {
  const bt = O.bottom, BS = BOTTOMS[bt.style] || BOTTOMS.trousers, M = bt.m;
  const top = TOPS[O.top.style] || {};
  const B = sk.B;
  const ring = (c, w, d, n = 14) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; o.push(proj(add(add(c, mul(sk.X, w * Math.cos(a))), mul(sk.F, d * Math.sin(a))))); } return o; };
  const waist = ring(add(sk.P, mul(sk.up, 12)), 15.6 * B.waist + 1.5, 10.4 * B.waist);
  const skirtLen = top.skirt || BS.skirt;
  if (skirtLen) {
    const SM = top.skirt ? O.top.m : M;
    const pts = waist.slice();
    for (const k of ['L', 'R']) {
      const g = legs[k];
      const c = lerp(g.H, g.K, skirtLen);
      const flare = 13.5 * B.hip;
      pts.push(...ring(c, flare, flare * .8, 16));
    }
    const h = orient(dedupe(hull(pts)));
    // pleat lines from waist to hem, and the hem line, in the front
    const c0 = proj(add(sk.P, mul(sk.up, 10)));
    let det = '';
    for (const k of ['L', 'R']) {
      const g = legs[k];
      const hc = proj(lerp(g.H, g.K, skirtLen));
      det += `<path d="M${P2(lerp(c0, hc, .25))} Q${P2(lerp(c0, hc, .7))} ${P2(add(hc, [0, 2]))}" fill="none" stroke="${SM.shade}" stroke-width="1.1" opacity=".7"/>`;
    }
    const bb = bbox(h);
    const g = ctx.lin(SM, [bb[0], bb[1]], [bb[2], bb[3] * .6 + bb[1] * .4], 'torso');
    const zs = Math.max(legs.L.zT, legs.R.zT) + .6;
    solid(ctx, list, {d: crClosed(h, .85), pts: h, z: Math.max(z, zs), fill: g, line: SM.line, m: SM, grp: 'pelvis', extra: det});
    return;
  }
  if (!BS.ease) return;
  const pts = waist.slice();
  pts.push(...ring(sk.P, 16.6 * B.hip + 3, 10.6 * B.hip));
  for (const k of ['L', 'R']) {
    const g = legs[k];
    const hp = proj(g.H), kp = proj(g.K);
    const t = lerp(hp, kp, .2), n = perp2(norm2(sub(kp, hp))), r = 8.3 * B.limb + BS.ease[0];
    pts.push(add(t, mul(n, r)), sub(t, mul(n, r)));
  }
  pts.push(proj(add(sk.P, mul(sk.down, 9))));
  const h = orient(dedupe(hull(pts)));
  const bb = bbox(h);
  const g = ctx.lin(M, [bb[0], bb[1]], [bb[2], bb[1] + (bb[3] - bb[1]) * .5], 'cloth');
  const fly = [proj(frontPt(sk, torsoLevels(sk, 0), .12, .05, 1)), proj(add(sk.P, mul(sk.down, 6)))];
  solid(ctx, list, {d: crClosed(h, .8), pts: h, z, fill: g, line: M.line, m: M, grp: 'pelvis', sw: 1.1,
    extra: `<path d="M${P2(fly[0])} L${P2(fly[1])}" stroke="${M.shade}" stroke-width=".9"/>`});
}

/* ---------- head ---------- */
// Head space: centre of the skull at 0,0,0, x right, y down, z toward the face. The skull is about 40 wide.
function headFrame(sk, hd) {
  const yaw = (hd.yaw ?? sk.yawDeg * .7) * D2R, pitch = (hd.pitch || 0) * D2R, roll = (hd.roll || 0) * D2R;
  const nt = proj(sk.neckTop);
  const Fp = proj(sk.F);
  const s = hd.scale || 1;
  const off = rot2([(Fp[0] * 2.5 + (hd.dx || 0)) * s, (-15.5 + (hd.dy || 0)) * s], roll);
  const c = [nt[0] + off[0], nt[1] + off[1]];
  const z = sk.neckTop[2] + 2;
  const pl = p => { let q = rotY(p, yaw); q = rotX(q, pitch); return [q[0] * s, (q[1] + q[2] * CAM) * s, q[2] * s]; };
  const w = q => { const r = rot2(q, roll); return [c[0] + r[0], c[1] + r[1]]; };
  const P = p => { const q = pl(p); const r = w(q); return [r[0], r[1], q[2] + z]; };
  const nz = p => { let q = rotY(norm(p), yaw); q = rotX(q, pitch); return q[2]; };
  return {c, z, s, yaw, pitch, roll, pl, w, P, nz, rollDeg: hd.roll || 0};
}
const CRAN = {cy: -3, rx: 20.4, ry: 20};
const ellR = (a, rx, ry) => rx * ry / Math.sqrt((ry * Math.cos(a)) ** 2 + (rx * Math.sin(a)) ** 2);
const JAW = [[19, 5.5, 6], [-19, 5.5, 6], [15.2, 14.5, 5], [-15.2, 14.5, 5], [7.6, 21, 10], [-7.6, 21, 10], [0, 22.6, 11.2], [16, 12, -5], [-16, 12, -5]];
function faceHull(Hf) {
  const pts = [];
  for (let i = 0; i < 28; i++) { const a = i / 28 * TAU; pts.push([CRAN.rx * Math.cos(a) * Hf.s, (CRAN.cy + CRAN.ry * Math.sin(a)) * Hf.s]); }
  for (const j of JAW) { const q = Hf.pl(j); pts.push(q); }
  return orient(dedupe(hull(pts)).map(Hf.w));
}

/* Hair styles. loop: the hairline as a closed 3D loop in head space. The visible run of it plus the silhouette
   arc over the top makes the front shape, so hair turns with the head. pad(a): volume beyond the skull. */
const HAIR = {
  crop: {name: 'Crop', ears: true,
    loop: [[18.6, 7, -3], [18.4, 6.5, 3.5], [17.6, -1, 8.5], [14, -8.5, 13.5], [8.4, -12.6, 16.4], [3.4, -11.6, 18.3], [-.6, -7.6, 19.4], [-3.2, -11.8, 18.6], [-9.6, -11.2, 16.2], [-15.4, -6, 11.6], [-18.2, 1, 7.6], [-18.8, 7, 2], [-19, 4, -8], [-12, 12, -15], [0, 14, -19], [12, 12, -15], [19, 4, -8]],
    pad: a => 2.2 + 3.2 * Math.max(0, -Math.sin(a)) + .8 * Math.max(0, -Math.cos(a)),
    strands: [[[2, -24, 2], [5, -18, 12], [2, -12, 17]], [[-6, -23, 4], [-8, -17, 12], [-9, -12, 15.5]], [[9, -21, 4], [12, -15, 10], [14, -9, 12.5]]],
    cow: [[1, -24, 1], [3, -29, 0], [7.5, -31.5, -1], [10, -28.5, -1], [7.4, -26.6, -1], [5.6, -29.4, -1], [8, -33.6, -2], [12.5, -34.4, -2]]},
  coils: {name: 'Coils', ears: false,
    loop: [[19, 8, -1], [18.6, 5, 4], [17, -3, 9.4], [12, -10.4, 14.4], [5, -13.4, 17.4], [-5, -13.4, 17.4], [-12, -10.4, 14.4], [-17, -3, 9.4], [-18.6, 5, 4], [-19, 8, -1], [-18, 6, -9], [0, 12, -19], [18, 6, -9]],
    pad: a => 7 + 3.4 * Math.max(0, -Math.sin(a)) + 1.5 * Math.abs(Math.sin(a * 7.5)), cy: -4, step: 5, coils: true},
  long: {name: 'Long', ears: false,
    loop: [[17.4, 31, 2], [18.6, 18, 7], [18.4, 6, 10], [16.6, -3, 12.4], [12.4, -9.6, 15.4], [5.6, -13, 17.6], [.8, -13.6, 18.4], [-1.2, -12.2, 18.6], [-8, -11, 16.6], [-14.6, -5, 13], [-18, 5, 10], [-18.6, 18, 7], [-17.4, 31, 2], [-14.6, 34, -1], [-21, 22, -10], [0, 22, -20], [21, 22, -10], [14.6, 34, -1]],
    pad: a => 2.6 + 1.8 * Math.max(0, -Math.sin(a)),
    back: [[22.5, 20], [21, 34], [13, 40], [-13, 40], [-21, 34], [-22.5, 20]],
    strands: [[[1, -24, 3], [-6, -17, 13], [-14, -6, 13.5], [-17, 8, 10.5]], [[1, -24, 3], [8, -17, 13], [15, -6, 13], [17, 8, 10.5]]]},
  bun: {name: 'Bun', ears: true,
    loop: [[18.8, 6, -4], [18.6, 5.5, 3], [17, -2, 9.6], [11.4, -10.4, 15], [3, -13.6, 18], [-5, -13.2, 17.6], [-12, -9.6, 14.6], [-17.2, -2, 9.4], [-18.8, 5.5, 2.4], [-19, 5, -6], [0, 12, -19], [19, 5, -6]],
    pad: a => 1.2 + 1.4 * Math.max(0, -Math.sin(a)),
    bun: [0, -21, -9], strands: [[[0, -21, 4], [-6, -16, 13], [-12, -9, 14.8]], [[0, -21, 4], [6, -16, 13], [12, -9, 14.8]]]},
  bald: {name: 'Bald', ears: true},
  cap: {name: 'Cap', ears: true, under: 'crop'},
  hijab: {name: 'Hijab', ears: false, covered: true},
};

function hairRun(Hf, loop) {
  const q = loop.map(p => Hf.pl(p));
  const vis = q.map(v => v[2] > -1.2);
  const n = q.length;
  let best = null;
  for (let i = 0; i < n; i++) {
    if (!vis[i] || vis[(i - 1 + n) % n]) continue;
    const run = [];
    for (let j = 0; j < n && vis[(i + j) % n]; j++) run.push(q[(i + j) % n]);
    if (!best || run.length > best.length) best = run;
  }
  if (!best) best = vis.every(Boolean) ? q.slice() : [];
  return best;
}
function hairPoly(Hf, st) {
  const run = hairRun(Hf, st.loop);
  if (run.length < 2) return null;
  const cy = (st.cy ?? CRAN.cy) * Hf.s;
  const first = run[0], last = run[run.length - 1];
  const aL = Math.atan2(last[1] - cy, last[0]), aF = Math.atan2(first[1] - cy, first[0]);
  const nm = a => ((a % TAU) + TAU) % TAU;
  const inc = nm(aF - aL), topRel = nm(-Math.PI / 2 - aL);
  const sweep = topRel < inc ? inc : -(TAU - inc);
  const steps = Math.max(6, Math.ceil(Math.abs(sweep) / ((st.step || 12) * D2R)));
  const arc = [];
  for (let i = 1; i < steps; i++) {
    const a = aL + sweep * i / steps;
    const r = (ellR(a, CRAN.rx, CRAN.ry) + st.pad(a)) * Hf.s;
    arc.push([r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return run.map(p => [p[0], p[1]]).concat(arc);
}

const FEAT = '#2a1410';
function hairM(O) { return O.hair.m; }

function headParts(ctx, list, sk, p, O, zHead) {
  const hd = p.head || {}, F = Object.assign({}, p.face || {});
  const Hf = headFrame(sk, hd);
  const skin = O.skin, hs = HAIR[O.hair.style] || HAIR.crop;
  const HM = hairM(O);
  const s = Hf.s;
  const lw = Hf.s;
  const face = faceHull(Hf);
  const faceD = crClosed(face);
  const faceSid = ctx.sil(faceD);
  const back = [];   // drawn behind the torso
  let pre = '', out = '';
  const W = q => Hf.w(q);
  const toW = pts => pts.map(W);
  // light centre for the head, fixed in the world
  const lc = [Hf.c[0] - 8 * s, Hf.c[1] - 10 * s];
  // --- hijab: cover behind the face ---
  const hijab = O.hair.style === 'hijab';
  let hijabOuter = null;
  if (hijab) {
    const pts = [];
    for (let i = 0; i <= 20; i++) { const a = Math.PI * .86 + i / 20 * Math.PI * 1.28; const r = ellR(a, CRAN.rx, CRAN.ry) + 4.2 + 1.5 * Math.max(0, -Math.sin(a)); pts.push([r * Math.cos(a) * s, (CRAN.cy + r * Math.sin(a)) * s]); }
    for (const q of [[22, 16, 0], [17, 28, 4], [0, 32, 10], [-17, 28, 4], [-22, 16, 0]]) pts.push(Hf.pl(q));
    hijabOuter = orient(dedupe(hull(pts)).map(W));
    pre += `<path d="${crClosed(hijabOuter)}" fill="${ctx.rad(HM, lc, 40 * s, 'sph')}" stroke="${HM.line}" stroke-width="${r2(1.15 * lw)}" stroke-linejoin="round"/>`;
  }
  // --- back hair (behind the torso) ---
  if (hs.back) {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const a = Math.PI * .92 + i / 16 * Math.PI * 1.16; const r = ellR(a, CRAN.rx, CRAN.ry) + hs.pad(a) + .5; pts.push([r * Math.cos(a) * s, (CRAN.cy + r * Math.sin(a)) * s]); }
    for (const q of hs.back) pts.push([q[0] * s, q[1] * s]);
    const h = orient(dedupe(hull(pts)).map(W));
    back.push(`<path d="${crClosed(h)}" fill="${ctx.rad(HM, lc, 46 * s, 'hair')}" stroke="${HM.line}" stroke-width="${r2(1.15 * lw)}"/>`);
    back.push(`<path d="${crClosed(h)}" fill="${HM.core}" opacity=".35"/>`);
  }
  if (hs.bun) {
    const b = Hf.P(hs.bun), r = 8.6 * s;
    const svg = `<circle cx="${r1(b[0])}" cy="${r1(b[1])}" r="${r1(r)}" fill="${ctx.rad(HM, [b[0] - 3, b[1] - 4], r * 1.6, 'hair')}" stroke="${HM.line}" stroke-width="${r2(1.1 * lw)}"/><path d="M${r1(b[0] - 5 * s)} ${r1(b[1] - 1)} q${r1(5 * s)} ${r1(-5 * s)} ${r1(9 * s)} ${r1(1 * s)}" fill="none" stroke="${HM.shade}" stroke-width="1"/>`;
    if (b[2] < Hf.z) pre += svg; else back.push('');
    if (b[2] >= Hf.z) out += svg;
  }
  if (O.hair.style === 'coils') {
    // the back of the volume sits behind the face too
  }
  // --- ears ---
  let earsBehind = '', earsFront = '';
  if (!hijab) {
    for (const sd of [-1, 1]) {
      const e = Hf.pl([sd * 19.6, 4.5, -1.5]);
      const nzE = Hf.nz([sd, 0, .2]);
      if (e[2] < -7) continue;
      const showHair = hs.ears === false;
      const insideBy = ellR(Math.atan2(e[1] - CRAN.cy * s, e[0]), CRAN.rx * s, CRAN.ry * s) - len2([e[0], e[1] - CRAN.cy * s]);
      const front = nzE > .25 && insideBy > 2;
      if (showHair && !front) continue;
      const ew = W([e[0], e[1]]);
      const rx = (2.6 + 1.6 * Math.abs(nzE)) * s, ry = 5 * s;
      const ang = Hf.rollDeg;
      const ec = shadeAt(skin, (front ? .2 : -.05));
      const svg = `<ellipse cx="${r1(ew[0])}" cy="${r1(ew[1])}" rx="${r2(rx)}" ry="${r2(ry)}" transform="rotate(${r1(ang)} ${r1(ew[0])} ${r1(ew[1])})" fill="${ec}" stroke="${skin.line}" stroke-width="${r2(1.05 * lw)}"/>` +
        `<path d="M${P2(W([e[0] + sd * .2 * s, e[1] - 2.6 * s]))} Q${P2(W([e[0] - sd * 1.6 * s, e[1]]))} ${P2(W([e[0] + sd * .4 * s, e[1] + 2.6 * s]))}" fill="none" stroke="${skin.shade}" stroke-width="${r2(1.1 * lw)}" stroke-linecap="round"/>`;
      if (front) earsFront += svg; else earsBehind += svg;
    }
  }
  // --- face ---
  let faceSvg = `<use xlink:href="#${faceSid}" fill="${ctx.rad(skin, lc, 33 * s, 'sph')}" stroke="${skin.line}" stroke-width="${r2(1.15 * lw)}"/>`;
  // a soft sheen on the forehead, tuned per tone
  const shc = W(Hf.pl([-6, -9, 17]));
  faceSvg += `<ellipse cx="${r1(shc[0])}" cy="${r1(shc[1])}" rx="${r1(5.2 * s)}" ry="${r1(2.6 * s)}" transform="rotate(${r1(-24 + Hf.rollDeg)} ${r1(shc[0])} ${r1(shc[1])})" fill="${skin.spec}" opacity="${r2(skin.specOp * .55)}"/>`;
  // --- hair front shape (needed now for its cast shadow on the forehead) ---
  let hairD = null, hairPts = null, capD = null;
  const styleForFront = hs.under ? HAIR[hs.under] : hs;
  if (styleForFront && styleForFront.loop) {
    const poly = hairPoly(Hf, styleForFront);
    if (poly) { hairPts = toW(poly); hairD = crClosed(hairPts, styleForFront.coils ? 1 : .95); }
  }
  let capPts = null, billPts = null;
  if (O.hair.style === 'cap') {
    const capSt = {loop: [[19.6, 1, -6], [19.4, 0, 3], [17.4, -4.4, 10], [11.4, -8.2, 16.2], [0, -9.4, 19.4], [-11.4, -8.2, 16.2], [-17.4, -4.4, 10], [-19.4, 0, 3], [-19.6, 1, -6], [0, 4, -20]], pad: a => 2.6 + 1.4 * Math.max(0, -Math.sin(a))};
    const poly = hairPoly(Hf, capSt);
    if (poly) { capPts = toW(poly); capD = crClosed(capPts, .9); }
    billPts = [[-12.6, -8, 16], [-9.8, -7.4, 26], [0, -6.8, 31.5], [9.8, -7.4, 26], [12.6, -8, 16], [0, -9.6, 19.6]].map(q => W(Hf.pl(q)));
  }
  // --- face features ---
  let feat = '';
  const fz = q => Hf.pl(q);
  // cast shadow of the hair / cap brim / hijab on the face, clipped to the face
  let shadowOn = '';
  const sh = mul(LS, 2.2 * s);
  if (hairD && O.hair.style !== 'cap') shadowOn += `<path d="${hairD}" transform="translate(${r1(sh[0])} ${r1(sh[1])})"/>`;
  if (billPts) { const b = crClosed(orient(hull(billPts))); shadowOn += `<path d="${b}" transform="translate(${r1(sh[0] * .6)} ${r1(sh[1] + 3.6 * s)})"/>`; }
  if (capD) shadowOn += `<path d="${capD}" transform="translate(${r1(sh[0])} ${r1(sh[1])})"/>`;
  if (shadowOn) feat += `<g clip-path="url(#${ctx.clip(faceSid)})" fill="${skin.cast}" opacity=".5">${shadowOn}</g>`;
  // blush
  const bo = (F.blush ?? 1) * skin.blushOp;
  for (const sd of [-1, 1]) {
    const q = fz([sd * 10.8, 9.6, 15.6]);
    if (q[2] < 3) continue;
    const b = W(q), k = clamp(Hf.nz([sd * .6, .2, .8]) * 1.2, .3, 1);
    feat += `<ellipse cx="${r1(b[0])}" cy="${r1(b[1])}" rx="${r2(3.7 * s * k)}" ry="${r2(2.3 * s)}" transform="rotate(${r1(Hf.rollDeg)} ${r1(b[0])} ${r1(b[1])})" fill="${skin.blush}" opacity="${r2(bo)}"/>`;
  }
  // eyes
  const eyes = F.eyes || 'open';
  const lid = F.lid ?? .3;
  const look = F.look || [0, 0];
  const lwF = (K => K)(1.5 * lw * (F.mini ? 1.7 : 1));
  for (const sd of [-1, 1]) {
    const q = fz([sd * 7.7, 1.6, 17.4]);
    if (q[2] < 1) continue;
    const fs = clamp(Hf.nz([sd * .42, .08, .9]), .25, 1);
    const c = W(q);
    const T = `translate(${r1(c[0])} ${r1(c[1])}) rotate(${r1(Hf.rollDeg)}) scale(${r2(fs * s)} ${r2(s)})`;
    let g = '';
    const lx = look[0] * 1.1, ly = look[1] * .9;
    if (eyes === 'open' || eyes === 'tired') {
      const ry = 3.7, rx = 2.85;
      const L = eyes === 'tired' ? Math.max(lid, .58) : lid;
      const yl = -ry + 2 * ry * L;
      const xi = rx * Math.sqrt(Math.max(0, 1 - (yl / ry) ** 2));
      const large = yl < 0 ? 1 : 0;
      g += `<path d="M${r1(-xi + lx)} ${r1(yl + ly * .3)} A${rx} ${ry} 0 ${large} 0 ${r1(xi + lx)} ${r1(yl + ly * .3)} Q${r1(lx)} ${r1(yl - 1.2 + ly * .3)} ${r1(-xi + lx)} ${r1(yl + ly * .3)}Z" fill="${FEAT}"/>`;
      if (L < .75) g += `<circle cx="${r1(.95 + lx)}" cy="${r1(Math.max(yl + 1.5, -1.3) + ly * .4)}" r="1" fill="#fff"/><circle cx="${r1(-.9 + lx)}" cy="${r1(1.6 + ly * .4)}" r=".45" fill="#fff" opacity=".8"/>`;
      // the heavy upper lid: the signature deadpan
      const lift = 1.2 + (1 - L) * .4;
      g += `<path d="M${r1(-xi - 1 + lx * .4)} ${r1(yl + .5)} Q${r1(lx * .4)} ${r1(yl - lift - .4)} ${r1(xi + 1.5 + lx * .4)} ${r1(yl - .1)}" fill="none" stroke="${FEAT}" stroke-width="${r2(lwF / s)}" stroke-linecap="round"/>`;
      if (eyes === 'tired') g += `<path d="M-2.4 4.6 Q0 5.6 2.4 4.6" fill="none" stroke="${skin.shade}" stroke-width="1"/>`;
    } else if (eyes === 'wide') {
      g += `<ellipse cx="0" cy="0" rx="3.7" ry="4.5" fill="#fffaf2" stroke="${FEAT}" stroke-width="1.2"/><circle cx="${r1(lx * 1.2)}" cy="${r1(.4 + ly)}" r="2.3" fill="${FEAT}"/><circle cx="${r1(lx * 1.2 + .8)}" cy="${r1(ly - .5)}" r=".8" fill="#fff"/>`;
    } else if (eyes === 'shut') {
      g += `<path d="M-3.2 .2 Q0 2.8 3.2 .2" fill="none" stroke="${FEAT}" stroke-width="${r2(lwF / s)}" stroke-linecap="round"/><path d="M${sd * 3.1} .3 l${sd * 1.2} -.9" stroke="${FEAT}" stroke-width="1.1" stroke-linecap="round"/>`;
    } else if (eyes === 'happy') {
      g += `<path d="M-3.2 1.6 Q0 -2.6 3.2 1.6" fill="none" stroke="${FEAT}" stroke-width="${r2(lwF * 1.05 / s)}" stroke-linecap="round"/>`;
    } else if (eyes === 'squeeze') {
      const a = -sd * 2.6;
      g += `<path d="M${a} -2.4 L${-a} 0 L${a} 2.4" fill="none" stroke="${FEAT}" stroke-width="${r2(lwF / s)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    feat += `<g transform="${T}">${g}</g>`;
    // brows
    const bq = fz([sd * 8, -6.6, 17.6]);
    const bc = W(bq);
    const br = F.brows || 'flat';
    const BR = {flat: [0, 0, -.6], up: [-2.2, -1.6, -1.2], worried: [-2.6, .9, -.3], cross: [1.7, -1.3, -.2], low: [1, .7, 0], sad: [-1.7, 1.5, -.2], soft: [-.8, -.4, -1]};
    let v = BR[br] || BR.flat;
    if (br === 'one') v = sd < 0 ? [.9, .6, 0] : [-1.6, -2.2, -1.4];
    const ix = -sd * 3.6, ox = sd * 3.6;
    const bwid = (O.hair.brow || 2.5) * (F.mini ? 1.5 : 1);
    const bcol = O.hair.browC;
    feat += `<path transform="translate(${r1(bc[0])} ${r1(bc[1])}) rotate(${r1(Hf.rollDeg)}) scale(${r2(clamp(Hf.nz([sd * .45, -.3, .85]), .3, 1) * s)} ${r2(s)})" d="M${ix} ${v[0]} Q0 ${r1((v[0] + v[1]) / 2 + v[2] - .6)} ${ox} ${v[1]}" fill="none" stroke="${bcol}" stroke-width="${r2(bwid)}" stroke-linecap="round"/>`;
  }
  // nose: a soft bulb that catches the light, its shadow falls down and right
  const nt = fz([0, 8.6, 22.2]);
  if (nt[2] > 0) {
    const n = W(nt);
    const nb = W(fz([0, 1, 19.4]));
    const side = Math.sin(Hf.yaw);
    const T = `translate(${r1(n[0])} ${r1(n[1])}) rotate(${r1(Hf.rollDeg)}) scale(${r2(s)})`;
    let g = `<ellipse cx="2.2" cy="2.8" rx="3.6" ry="2.2" fill="${skin.cast}" opacity=".55"/>`;
    if (Math.abs(side) > .18) {
      // bridge on the far side when turned
      const b0 = Hf.pl([side > 0 ? 1.5 : -1.5, -1.5, 19.8]);
      const bw = rot2([b0[0] - nt[0], b0[1] - nt[1]], 0);
      g += `<path d="M${r1(bw[0] / s)} ${r1(bw[1] / s)} Q${r1(bw[0] / s * .3 + side * 2)} ${r1(bw[1] / s * .4)} ${r1(side * 2.4)} ${r1(-1)}" fill="none" stroke="${skin.shade}" stroke-width="1.2" stroke-linecap="round"/>`;
      void nb;
    }
    g += `<ellipse cx="0" cy="0" rx="3.3" ry="2.9" fill="${shadeAt(skin, .45)}"/>`;
    g += `<path d="M-2.6 1.8 Q0 3.6 2.9 1.4" fill="none" stroke="${skin.shade}" stroke-width="1.15" stroke-linecap="round"/>`;
    g += `<path d="M${r1(1.6 + side)} 1.6 q.9 .2 1.2 -.6" fill="none" stroke="${skin.line}" stroke-width=".9" stroke-linecap="round" opacity=".7"/>`;
    g += `<ellipse cx="-1.1" cy="-1.1" rx="1.3" ry=".9" fill="${skin.hi}" opacity=".85"/>`;
    feat += `<g transform="${T}">${g}</g>`;
  }
  // mouth
  const mq = fz([0, 15.4, 16.8]);
  if (mq[2] > 0) {
    const m = W(mq);
    const fs = clamp(Hf.nz([0, .4, .9]), .3, 1);
    const ms = F.mouth || 'smile';
    const mw = r2((F.mini ? 2.4 : 1.45));
    const MO = {
      smile: `<path d="M-3.8 -.4 Q0 3 3.8 -.4" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/>`,
      smirk: `<path d="M-3.2 .8 Q.8 2.2 3.8 -1.2" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/><path d="M3.6 -2 l.9 1.6" stroke="${skin.shade}" stroke-width="1" stroke-linecap="round"/>`,
      flat: `<path d="M-3 .6 L3 .4" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/>`,
      frown: `<path d="M-3.2 1.8 Q0 -.8 3.2 1.8" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/>`,
      pout: `<path d="M-2.2 1.1 Q0 -.6 2.2 1.1" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/><path d="M-1.6 2.8 Q0 3.6 1.6 2.8" fill="none" stroke="${skin.shade}" stroke-width="1.1" stroke-linecap="round"/>`,
      o: `<ellipse cx="0" cy="1" rx="2" ry="2.5" fill="#6e2420" stroke="${FEAT}" stroke-width="1"/><ellipse cx="0" cy="2.3" rx="1.2" ry=".7" fill="#e0716a"/>`,
      shh: `<ellipse cx="0" cy=".8" rx="1.4" ry="1.5" fill="#6e2420" stroke="${FEAT}" stroke-width="1"/>`,
      grin: `<path d="M-4.8 -.8 Q0 .4 4.8 -.8 Q4.2 5.8 0 6 Q-4.2 5.8 -4.8 -.8Z" fill="#6e2420" stroke="${FEAT}" stroke-width="1.1" stroke-linejoin="round"/><path d="M-4.2 -.4 Q0 .5 4.2 -.4 L3.9 1.2 Q0 1.9 -3.9 1.2Z" fill="#fffaf2"/><path d="M-2.4 4.8 Q0 3.2 2.4 4.8 Q0 5.8 -2.4 4.8Z" fill="#e0716a"/>`,
      aah: `<path d="M-3.6 -.4 Q0 -1.4 3.6 -.4 Q3.6 6.4 0 6.6 Q-3.6 6.4 -3.6 -.4Z" fill="#6e2420" stroke="${FEAT}" stroke-width="1.1" stroke-linejoin="round"/><path d="M-2.2 5.4 Q0 3.8 2.2 5.4 Q0 6.4 -2.2 5.4Z" fill="#e0716a"/>`,
      grit: `<path d="M-4 -.6 L4 -.6 L3.6 2.8 L-3.6 2.8Z" fill="#fffaf2" stroke="${FEAT}" stroke-width="1.1" stroke-linejoin="round"/><path d="M-3.8 1.1 L3.8 1.1 M-1.3 -.6 L-1.3 2.8 M1.3 -.6 L1.3 2.8" stroke="${FEAT}" stroke-width=".6"/>`,
      wobble: `<path d="M-4.2 1 q1 -1.6 2.1 0 t2.1 0 t2.1 0 t2.1 0" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/>`,
      calm: `<path d="M-2.2 .3 Q0 1.6 2.2 .3" fill="none" stroke="${FEAT}" stroke-width="${mw}" stroke-linecap="round"/>`,
    };
    let g = MO[ms] || MO.smile;
    if (['smile', 'smirk', 'flat', 'calm'].includes(ms) && !F.mini) g += `<path d="M-1.6 3.6 Q0 4.4 1.6 3.6" fill="none" stroke="${skin.shade}" stroke-width="1" stroke-linecap="round" opacity=".8"/>`;
    feat += `<g transform="translate(${r1(m[0])} ${r1(m[1])}) rotate(${r1(Hf.rollDeg)}) scale(${r2(fs * s)} ${r2(s)})">${g}</g>`;
  }
  // --- hair front ---
  let hairSvg = '';
  if (hairD) {
    const hsid = ctx.sil(hairD);
    const hfill = ctx.rad(HM, [Hf.c[0] - 9 * s, Hf.c[1] - 17 * s], 36 * s, 'hair');
    let det = '';
    const st = styleForFront;
    // a shine band toward the light, and a few strands, clipped to the hair
    const sa = -2.3 - Hf.roll, sb = -1.75 - Hf.roll;
    const shine = [];
    for (let i = 0; i <= 6; i++) { const a = sa + (sb - sa) * i / 6; const r = (ellR(a, CRAN.rx, CRAN.ry) + st.pad(a)) * .8 * s; shine.push(W([r * Math.cos(a), ((st.cy ?? CRAN.cy) * s) + r * Math.sin(a)])); }
    if (!st.coils) det += `<path d="M${P2(shine[0])}${crOpen(shine)}" fill="none" stroke="${HM.hi}" stroke-width="${r1(2.6 * s)}" stroke-linecap="round" opacity=".7"/>`;
    for (const sl of (st.strands || [])) {
      const pts = sl.map(q => Hf.pl(q)).filter(q => q[2] > 0).map(q => W(q));
      if (pts.length > 1) det += `<path d="M${P2(pts[0])}${crOpen(pts)}" fill="none" stroke="${HM.shade}" stroke-width="${r2(1 * s)}" stroke-linecap="round"/>`;
    }
    if (st.coils) {
      const spots = [[-12, -22], [-2, -27], [9, -24], [-19, -12], [18, -12], [-7, -17], [5, -18], [14, -19], [-15, -20], [0, -21]];
      for (const [x, y] of spots) {
        const c = W([x * s, y * s]);
        det += `<path d="M${r1(c[0] - 1.6)} ${r1(c[1])} a1.7 1.7 0 1 1 2.2 1.6" fill="none" stroke="${HM.shade}" stroke-width="${r2(.9 * s)}" stroke-linecap="round"/>`;
      }
      const hl = [[-13, -19], [-6, -24], [-17, -9]];
      for (const [x, y] of hl) { const c = W([x * s, y * s]); det += `<path d="M${r1(c[0] - 1.4)} ${r1(c[1])} a1.5 1.5 0 0 1 2.6 -.6" fill="none" stroke="${HM.hi}" stroke-width="${r2(1 * s)}" stroke-linecap="round" opacity=".8"/>`; }
    }
    if (st.cow && !F.tiny) {
      const cw = st.cow.map(q => Hf.pl(q)).map(q => W(q));
      hairSvg += '';
      det += '';
      F._cow = `<path d="M${P2(cw[0])}${crOpen(cw)}" fill="none" stroke="${HM.line}" stroke-width="${r2(4.4 * s)}" stroke-linecap="round" stroke-linejoin="round"/><path d="M${P2(cw[0])}${crOpen(cw)}" fill="none" stroke="${HM.lit}" stroke-width="${r2(2.3 * s)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    if (F.mess) {
      for (const [a, b] of [[[-9, -22], [-13, -31]], [[-1, -25], [-2, -34]], [[7, -23], [11, -31]], [[14, -17], [21, -21]]]) det += `<path d="M${P2(W([a[0] * s, a[1] * s]))} Q${P2(W([(a[0] + b[0]) / 2 * s + 2, (a[1] + b[1]) / 2 * s]))} ${P2(W([b[0] * s, b[1] * s]))}" fill="none" stroke="${HM.line}" stroke-width="${r2(1.4 * s)}" stroke-linecap="round"/>`;
    }
    hairSvg = (F._cow || '') + `<use xlink:href="#${hsid}" fill="${hfill}" stroke="${HM.line}" stroke-width="${r2(1.15 * lw)}" stroke-linejoin="round"/><g clip-path="url(#${ctx.clip(hsid)})">${det}</g>`;
  } else if (O.hair.style === 'bald') {
    const c = W([-7 * s, -15 * s]);
    hairSvg = `<ellipse cx="${r1(c[0])}" cy="${r1(c[1])}" rx="${r1(6.5 * s)}" ry="${r1(3.4 * s)}" transform="rotate(${r1(-30 + Hf.rollDeg)} ${r1(c[0])} ${r1(c[1])})" fill="${skin.spec}" opacity="${r2(skin.specOp * .9)}"/>`;
  }
  // --- cap ---
  let capSvg = '';
  if (capD) {
    const CM = O.hair.capM;
    const csid = ctx.sil(capD);
    const btn = W(Hf.pl([0, -23.6, 1]));
    const seams = [[0, -23, 1], [0, -18, 12], [0, -10.5, 18.6]].map(q => Hf.pl(q)).filter(q => q[2] > -2).map(W);
    const s2 = [[0, -23, 1], [9, -18, 9], [14, -8.6, 13.4]].map(q => Hf.pl(q)).filter(q => q[2] > -2).map(W);
    const s3 = [[0, -23, 1], [-9, -18, 9], [-14, -8.6, 13.4]].map(q => Hf.pl(q)).filter(q => q[2] > -2).map(W);
    let det = '';
    for (const sm of [seams, s2, s3]) if (sm.length > 1) det += `<path d="M${P2(sm[0])}${crOpen(sm)}" fill="none" stroke="${CM.shade}" stroke-width="1"/>`;
    const sa = -2.3 - Hf.roll, sb = -1.8 - Hf.roll;
    const shine = []; for (let i = 0; i <= 5; i++) { const a = sa + (sb - sa) * i / 5; const r = (ellR(a, CRAN.rx, CRAN.ry) + 3) * .78 * s; shine.push(W([r * Math.cos(a), CRAN.cy * s + r * Math.sin(a)])); }
    det += `<path d="M${P2(shine[0])}${crOpen(shine)}" fill="none" stroke="${CM.hi}" stroke-width="${r1(2.4 * s)}" stroke-linecap="round" opacity=".6"/>`;
    capSvg += `<use xlink:href="#${csid}" fill="${ctx.rad(CM, [Hf.c[0] - 9 * s, Hf.c[1] - 17 * s], 36 * s, 'sph')}" stroke="${CM.line}" stroke-width="${r2(1.15 * lw)}"/><g clip-path="url(#${ctx.clip(csid)})">${det}</g>`;
    if (Hf.P([0, -23.6, 1])[2] > Hf.z - 4) capSvg += `<circle cx="${r1(btn[0])}" cy="${r1(btn[1])}" r="${r1(1.6 * s)}" fill="${CM.base}" stroke="${CM.line}" stroke-width=".8"/>`;
    const bill = crClosed(orient(hull(billPts)), .85);
    const bc = W(Hf.pl([0, -7.6, 26]));
    capSvg += `<path d="${bill}" fill="${ctx.lin(CM, [bc[0] - 12, bc[1] - 4], [bc[0] + 12, bc[1] + 4], 'cloth')}" stroke="${CM.line}" stroke-width="${r2(1.1 * lw)}" stroke-linejoin="round"/>`;
  }
  // --- hijab front frame (outer minus the face opening) ---
  let hijabSvg = '';
  if (hijab) {
    const open = [[0, -12.6, 18.6], [8.6, -11, 16.8], [14.6, -4, 12.6], [16, 5, 10.6], [14, 14, 9], [8, 20.6, 10], [0, 22.8, 11.4], [-8, 20.6, 10], [-14, 14, 9], [-16, 5, 10.6], [-14.6, -4, 12.6], [-8.6, -11, 16.8]].map(q => W(Hf.pl(q)));
    const od = crClosed(open);
    hijabSvg = `<path d="${crClosed(hijabOuter)} ${od}" fill-rule="evenodd" fill="${ctx.rad(HM, lc, 40 * s, 'sph')}" stroke="${HM.line}" stroke-width="${r2(1.15 * lw)}" stroke-linejoin="round"/>`;
    // the fold where the scarf meets the face, and a drape fold
    const f1 = [[-13, -3, 14], [-15, 8, 12], [-12, 17, 11], [-5, 23, 12]].map(q => W(Hf.pl(q)));
    hijabSvg += `<path d="M${P2(f1[0])}${crOpen(f1)}" fill="none" stroke="${HM.shade}" stroke-width="${r2(1.6 * s)}" stroke-linecap="round" opacity=".8"/>`;
    hijabSvg += `<path d="${od}" fill="none" stroke="${HM.hi}" stroke-width="${r2(1.3 * s)}" opacity=".45"/>`;
  }
  // --- glasses ---
  let accSvg = '';
  if ((O.acc || []).includes('glasses')) {
    const gm = O.glassC || '#2a1a22';
    let g = '';
    const L = [];
    for (const sd of [-1, 1]) {
      const q = fz([sd * 7.8, 2, 19.6]);
      if (q[2] < 1) { L.push(null); continue; }
      const fs = clamp(Hf.nz([sd * .42, .05, .9]), .2, 1);
      const c = W(q);
      L.push({c, fs, sd});
      g += `<rect x="${r1(c[0] - 4.6 * fs * s)}" y="${r1(c[1] - 3.9 * s)}" width="${r1(9.2 * fs * s)}" height="${r1(7.6 * s)}" rx="${r1(3 * fs * s)}" transform="rotate(${r1(Hf.rollDeg)} ${r1(c[0])} ${r1(c[1])})" fill="#ffffff" fill-opacity=".14" stroke="${gm}" stroke-width="${r2(1.25 * s)}"/>`;
      g += `<path d="M${r1(c[0] - 2.4 * fs * s)} ${r1(c[1] + 1.8 * s)} l${r1(3.4 * fs * s)} ${r1(-3.6 * s)}" stroke="#ffffff" stroke-width="${r2(.9 * s)}" stroke-linecap="round" opacity=".55"/>`;
      const tq = fz([sd * 19, 1, 4]);
      if (tq[2] > -2 && Hf.nz([sd, 0, .3]) > .1) { const t = W(tq); g += `<path d="M${r1(c[0] + sd * 4.4 * fs * s)} ${r1(c[1] - 1.6 * s)} L${P2(t)}" stroke="${gm}" stroke-width="${r2(1.2 * s)}"/>`; }
    }
    if (L[0] && L[1]) g += `<path d="M${r1(L[0].c[0] + 4.6 * L[0].fs * s)} ${r1(L[0].c[1] - 1)} Q${r1((L[0].c[0] + L[1].c[0]) / 2)} ${r1((L[0].c[1] + L[1].c[1]) / 2 - 2.4)} ${r1(L[1].c[0] - 4.6 * L[1].fs * s)} ${r1(L[1].c[1] - 1)}" fill="none" stroke="${gm}" stroke-width="${r2(1.2 * s)}"/>`;
    accSvg += g;
  }
  if ((O.acc || []).includes('headphones') || p.headphones) {
    const hm = O.phonesM;
    const pts = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * 1.06 + i / 12 * Math.PI * .88; const r = (ellR(a, CRAN.rx, CRAN.ry) + (hs.pad ? hs.pad(a) : 2) + 2) * s; pts.push(W([r * Math.cos(a), (hs.cy ?? CRAN.cy) * s + r * Math.sin(a)])); }
    accSvg += `<path d="M${P2(pts[0])}${crOpen(pts)}" fill="none" stroke="${hm.line}" stroke-width="${r1(4.6 * s)}" stroke-linecap="round"/><path d="M${P2(pts[0])}${crOpen(pts)}" fill="none" stroke="#5c4152" stroke-width="${r1(2.8 * s)}" stroke-linecap="round"/>`;
    for (const sd of [-1, 1]) {
      const q = fz([sd * 21, 3.6, -1]);
      if (q[2] < -9) continue;
      const c = W(q), fs = clamp(Math.abs(Hf.nz([sd, 0, 0])) + .35, .45, 1);
      const cup = `<rect x="${r1(c[0] - 4.4 * fs * s)}" y="${r1(c[1] - 7 * s)}" width="${r1(8.8 * fs * s)}" height="${r1(14 * s)}" rx="${r1(4 * fs * s)}" transform="rotate(${r1(Hf.rollDeg)} ${r1(c[0])} ${r1(c[1])})" fill="${ctx.lin(hm, [c[0] - 5, c[1] - 6], [c[0] + 5, c[1] + 6], 'cloth')}" stroke="${hm.line}" stroke-width="${r2(1.1 * s)}"/>`;
      accSvg += cup;
    }
  }
  // assemble: everything in head space is one drawable; back hair is another, behind the torso
  const svg = pre + earsBehind + faceSvg + feat + earsFront + hairSvg + capSvg + hijabSvg + accSvg + out;
  const hb = bbox(face.concat(hairPts || [], capPts || []));
  list.push({z: zHead, svg, sid: faceSid, bb: hb, recv: skin.cast, recvOp: .5, cast: true, grp: 'head', k: list.length});
  if (back.length && back.join('')) list.push({z: -50, svg: back.join(''), k: list.length, zBack: true});
  return {Hf, face, faceSid, hijabOuter};
}

// the scarf drape over neck and shoulders, between torso and head
function hijabDrape(ctx, list, sk, Hf, O, z) {
  const HM = O.hair.m;
  const pts = [];
  for (const q of [[18, 22, 2], [11, 29, 7], [0, 32, 10], [-11, 29, 7], [-18, 22, 2]]) pts.push(Hf.w(Hf.pl(q)));
  pts.push(proj(add(add(sk.S.L, mul(sk.X, 2)), mul(sk.up, 3))), proj(add(add(sk.S.R, mul(sk.X, -2)), mul(sk.up, 3))));
  pts.push(proj(add(add(sk.N, mul(sk.F, 9)), mul(sk.down, 24))));
  pts.push(proj(add(add(add(sk.N, mul(sk.F, 6)), mul(sk.down, 19)), mul(sk.X, -11))), proj(add(add(add(sk.N, mul(sk.F, 6)), mul(sk.down, 19)), mul(sk.X, 11))));
  const h = orient(dedupe(hull(pts)));
  const c = proj(sk.N);
  const f = [proj(add(add(sk.N, mul(sk.F, 9)), mul(sk.X, -4))), proj(add(add(add(sk.N, mul(sk.F, 9)), mul(sk.down, 12)), mul(sk.X, -2))), proj(add(add(sk.N, mul(sk.F, 9)), mul(sk.down, 22)))];
  solid(ctx, list, {d: crClosed(h, .9), pts: h, z, fill: ctx.lin(HM, add(c, [-20, -10]), add(c, [20, 14]), 'cloth'), line: HM.line, m: HM, grp: 'drape',
    extra: `<path d="M${P2(f[0])}${crOpen(f)}" fill="none" stroke="${HM.shade}" stroke-width="1.3" stroke-linecap="round"/>`});
}

/* ---------- props ---------- */
const PROPM = {
  wood: ramp('#d9a066', {tag: 'w'}), woodDk: ramp('#a9744a', {tag: 'wd'}), chair: ramp('#8a6aa0', {tag: 'c'}), chairDk: ramp('#4d3a5e', {tag: 'cd'}),
  metal: ramp('#c9c2cf', {tag: 'm'}), tomato: ramp('#ff6f61', {tag: 't'}), glass: ramp('#bfe8ff', {tag: 'g'}), sky: ramp('#8fd6ff', {tag: 's'}),
  frame: ramp('#fff2e0', {tag: 'f'}), mint: ramp('#7ef0c4', {tag: 'mi'}),
};
function chairProp(ctx, list, at, yawDeg, z) {
  // an office chair, a little turned with the body
  const yaw = yawDeg * D2R;
  const X = rotY([1, 0, 0], yaw), F = rotY([0, 0, 1], yaw);
  const C = at;
  const P = (x, y, f) => proj(add(add(add(C, mul(X, x)), [0, y, 0]), mul(F, f)));
  const seat = [P(-17, 0, -15), P(17, 0, -15), P(18, 0, 15), P(-18, 0, 15), P(-18, 5, 15), P(18, 5, 15), P(17, 5, -15), P(-17, 5, -15)];
  const sh = orient(hull(seat));
  const back = [P(-15, -8, -17), P(15, -8, -17), P(16, -48, -20), P(-16, -48, -20), P(-15, -8, -21), P(15, -8, -21), P(16, -48, -24), P(-16, -48, -24)];
  const bh = orient(hull(back));
  const post = tube(P(0, 5, 0), P(0, 30, 0), 2.6, 2.6);
  let base = '';
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + .3;
    const e = proj(add(add(C, [0, 36, 0]), add(mul(X, 22 * Math.cos(a)), mul(F, 22 * Math.sin(a)))));
    const c0 = proj(add(C, [0, 31, 0]));
    base += `<path d="M${P2(c0)} L${P2(e)}" stroke="${PROPM.chairDk.line}" stroke-width="4.4" stroke-linecap="round"/><path d="M${P2(c0)} L${P2(e)}" stroke="${PROPM.chairDk.base}" stroke-width="2.6" stroke-linecap="round"/><circle cx="${r1(e[0])}" cy="${r1(e[1] + 3)}" r="3" fill="#2b1a2a" stroke="${PROPM.chairDk.line}" stroke-width="1"/>`;
  }
  const bb = bbox(bh);
  list.push({z, svg: base + `<path d="${post.d}" fill="${PROPM.chairDk.shade}" stroke="${PROPM.chairDk.line}" stroke-width="1"/>` +
    `<path d="${crClosed(bh, .5)}" fill="${ctx.lin(PROPM.chair, [bb[0], bb[1]], [bb[2], bb[3]], 'cloth')}" stroke="${PROPM.chair.line}" stroke-width="1.1"/>` +
    `<path d="${crClosed(sh, .5)}" fill="${ctx.lin(PROPM.chair, [bbox(sh)[0], bbox(sh)[1]], [bbox(sh)[2], bbox(sh)[3]], 'cloth')}" stroke="${PROPM.chair.line}" stroke-width="1.1"/>`, k: list.length});
}
function deskProp(ctx, list, o) {
  // a desk top seen from the front-side, a laptop with its back to us, maybe a mug
  const {at, yaw: yd, w = 46, d = 26, z = 30, laptop = true, mug = true, glow = true} = o;
  const yaw = yd * D2R;
  const X = rotY([1, 0, 0], yaw), F = rotY([0, 0, 1], yaw);
  const P = (x, y, f) => proj(add(add(add(at, mul(X, x)), [0, y, 0]), mul(F, f)));
  const top = [P(-w, 0, -d), P(w, 0, -d), P(w, 0, d), P(-w, 0, d)];
  const slab = orient(hull(top.concat([P(-w, 5, -d), P(w, 5, -d), P(w, 5, d), P(-w, 5, d)])));
  const tb = bbox(slab);
  let s = '';
  for (const [x, f] of [[-w + 4, d - 4], [w - 4, d - 4], [-w + 4, -d + 4], [w - 4, -d + 4]]) {
    const t = tube(P(x, 5, f), P(x, 96, f), 3.2, 2.8);
    s += `<path d="${t.d}" fill="${ctx.lin(PROPM.woodDk, P(x - 3, 40, f), P(x + 3, 40, f), 'cloth')}" stroke="${PROPM.woodDk.line}" stroke-width="1"/>`;
  }
  const apron = orient(hull([P(-w + 2, 5, d - 2), P(w - 2, 5, d - 2), P(w - 2, 13, d - 2), P(-w + 2, 13, d - 2), P(-w + 2, 5, -d + 2), P(-w + 2, 13, -d + 2), P(w - 2, 5, -d + 2), P(w - 2, 13, -d + 2)]));
  s += `<path d="${polyD(apron)}" fill="${PROPM.woodDk.shade}" stroke="${PROPM.woodDk.line}" stroke-width="1" stroke-linejoin="round"/>`;
  s += `<path d="${polyD(slab)}" fill="${PROPM.woodDk.base}" stroke="${PROPM.woodDk.line}" stroke-width="1.1" stroke-linejoin="round"/>`;
  s += `<path d="${polyD(orient(hull(top)))}" fill="${ctx.lin(PROPM.wood, [tb[0], tb[1]], [tb[2], tb[3]], 'soft')}" stroke="${PROPM.wood.line}" stroke-width="1.1" stroke-linejoin="round"/>`;
  s += `<path d="M${P2(P(-w + 3, -.1, -d + 4))} L${P2(P(w - 6, -.1, -d + 4))}" stroke="${PROPM.wood.hi}" stroke-width="1.2" opacity=".7"/>`;
  let fr = '';
  if (laptop) {
    // base on the desk, lid up, its back toward the viewer
    const L = (x, y, f) => P(x + (o.lx || -14), y, f + (o.lf || -6));
    const base = orient(hull([L(-14, -.5, -10), L(14, -.5, -10), L(14, -.5, 10), L(-14, -.5, 10), L(-14, -2, -10), L(14, -2, -10), L(14, -2, 10), L(-14, -2, 10)]));
    const lid = orient(hull([L(-14, -2, -10), L(14, -2, -10), L(14, -24, -13), L(-14, -24, -13), L(-14, -2, -11.5), L(14, -2, -11.5), L(14, -24, -14.5), L(-14, -24, -14.5)]));
    const lb = bbox(lid);
    fr += `<path d="${polyD(base)}" fill="${PROPM.metal.shade}" stroke="${PROPM.metal.line}" stroke-width="1" stroke-linejoin="round"/>`;
    if (glow) fr += `<path d="${polyD([L(-14, -2, -10), L(14, -2, -10), L(14, -24, -13), L(-14, -24, -13)])}" fill="#8fd6ff" opacity=".18"/>`;
    fr += `<path d="${polyD(lid)}" fill="${ctx.lin(PROPM.metal, [lb[0], lb[1]], [lb[2], lb[3]], 'cloth')}" stroke="${PROPM.metal.line}" stroke-width="1.1" stroke-linejoin="round"/>`;
    // a sticker on the back of the lid: a noodle
    const sc = L(0, -13, -14.6);
    fr += `<circle cx="${r1(sc[0])}" cy="${r1(sc[1])}" r="3.6" fill="#ffc95c" stroke="#8a5a1a" stroke-width=".7"/><path d="M${r1(sc[0] - 2)} ${r1(sc[1] + 1)} q1 -2.4 2 0 t2 0" fill="none" stroke="#8a5a1a" stroke-width=".8" stroke-linecap="round"/>`;
  }
  if (mug) {
    const m = P(o.mx ?? 26, 0, o.mf ?? 6);
    fr += mugSvg(ctx, [m[0], m[1] - 6], 1);
  }
  list.push({z, svg: s, k: list.length});
  if (fr) list.push({z: z + (o.frontZ ?? 1), svg: fr, k: list.length});
}
function mugSvg(ctx, c, sc = 1) {
  const m = PROPM.tomato;
  return `<g transform="translate(${r1(c[0])} ${r1(c[1])}) scale(${sc})">` +
    `<path d="M5 -3 C10 -3 10 4 5 4" fill="none" stroke="${m.line}" stroke-width="4"/><path d="M5 -3 C10 -3 10 4 5 4" fill="none" stroke="${m.shade}" stroke-width="2"/>` +
    `<path d="M-6 -6 L6 -6 L5.4 6 C5.2 7.6 -5.2 7.6 -5.4 6 Z" fill="${ctx.lin(m, [-6, 0], [6, 0], 'cloth')}" stroke="${m.line}" stroke-width="1" stroke-linejoin="round"/>` +
    `<ellipse cx="0" cy="-6" rx="6" ry="1.5" fill="#5a2a1a" stroke="${m.line}" stroke-width=".8"/>` +
    `<path d="M-2 -10 q-1.6 -2.4 0 -4.8 M2 -11 q-1.6 -2.4 0 -4.8" fill="none" stroke="#fff2e0" stroke-width="1" stroke-linecap="round" opacity=".6"/></g>`;
}
function windowProp(ctx, x, y) {
  const fm = PROPM.frame;
  return `<g><rect x="${x}" y="${y}" width="54" height="78" rx="2" fill="${fm.base}" stroke="${fm.line}" stroke-width="1.2"/>` +
    `<rect x="${x + 4}" y="${y + 4}" width="46" height="70" fill="${ctx.lin(PROPM.sky, [x, y], [x, y + 70], 'soft')}"/>` +
    `<circle cx="${x + 38}" cy="${y + 16}" r="6" fill="#fff4cf"/>` +
    `<path d="M${x + 4} ${y + 56} C${x + 14} ${y + 46} ${x + 24} ${y + 54} ${x + 32} ${y + 48} C${x + 40} ${y + 43} ${x + 46} ${y + 50} ${x + 50} ${y + 48} L${x + 50} ${y + 74} L${x + 4} ${y + 74}Z" fill="#7ef0c4" opacity=".9"/>` +
    `<path d="M${x + 12} ${y + 24} q3 -3 6 0 q3 -3 6 0 M${x + 26} ${y + 34} q2 -2 4 0 q2 -2 4 0" fill="none" stroke="#2b1410" stroke-width="1.1" stroke-linecap="round"/>` +
    `<path d="M${x + 27} ${y + 4} L${x + 27} ${y + 74} M${x + 4} ${y + 39} L${x + 50} ${y + 39}" stroke="${fm.base}" stroke-width="2.6"/>` +
    `<rect x="${x - 3}" y="${y + 77}" width="60" height="5" rx="1.5" fill="${fm.shade}" stroke="${fm.line}" stroke-width="1"/></g>`;
}

/* ---------- marks (2D, drawn last) ---------- */
const MARKS = {
  sweat: (x, y, s = 1, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 -5 C2.6 -1.6 3.5 .6 3.5 2 A3.5 3.5 0 0 1 -3.5 2 C-3.5 .6 -2.6 -1.6 0 -5Z" fill="#a9e2ff" stroke="#2a5a7a" stroke-width=".9"/><ellipse cx="-1.2" cy="1.4" rx=".9" ry="1.3" fill="#fff" opacity=".85"/></g>`,
  sparkle: (x, y, s = 1, c = '#fff4cf') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -6 Q.8 -.8 6 0 Q.8 .8 0 6 Q-.8 .8 -6 0 Q-.8 -.8 0 -6Z" fill="${c}"/>`,
  lines: (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 0 L6 0 M-4 5 L4 5 M-4 -5 L4 -5" fill="none" stroke="#fff2e0" stroke-width="1.6" stroke-linecap="round" opacity=".75"/></g>`,
  arc: (x, y, r = 0, s = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M-8 4 Q0 -6 8 4" fill="none" stroke="#fff2e0" stroke-width="1.6" stroke-linecap="round" opacity=".7" stroke-dasharray="3 3"/><path d="M8 4 l-3.4 -.6 M8 4 l.4 -3.4" stroke="#fff2e0" stroke-width="1.6" stroke-linecap="round" opacity=".7"/></g>`,
  zz: (x, y) => `<path d="M${x} ${y} l6 0 l-6 7 l6 0 M${x + 9} ${y - 8} l4 0 l-4 5 l4 0" fill="none" stroke="#c9f8e6" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  bang: (x, y) => `<path d="M${x - 2.2} ${y - 13} L${x + 2.2} ${y - 13} L${x + 1.1} ${y} L${x - 1.1} ${y} Z" fill="#ff6f61" stroke="#4a1a14" stroke-width="1.2" stroke-linejoin="round"/><circle cx="${x}" cy="${y + 4.4}" r="2.2" fill="#ff6f61" stroke="#4a1a14" stroke-width="1.1"/>`,
  clock: (x, y) => `<g transform="translate(${x} ${y})"><circle r="10" fill="#fff2e0" stroke="#4a1a14" stroke-width="1.8"/><circle r="10" fill="none" stroke="#e5cfb2" stroke-width="2" transform="translate(1 1)" opacity=".6"/><path d="M0 0 L0 -6.4 M0 0 L4.6 2.4" stroke="#4a1a14" stroke-width="1.6" stroke-linecap="round"/></g>`,
  note: (x, y) => `<g transform="translate(${x} ${y})"><path d="M0 0 L0 -10 L7 -12 L7 -2" fill="none" stroke="#c9f8e6" stroke-width="1.5" stroke-linejoin="round"/><ellipse cx="-1.6" cy="0" rx="2.4" ry="1.8" fill="#c9f8e6"/><ellipse cx="5.4" cy="-2" rx="2.4" ry="1.8" fill="#c9f8e6"/></g>`,
};

/* ---------- outfit resolution ---------- */
function resolveOutfit(O) {
  const o = Object.assign({}, O);
  o.skin = typeof O.skin === 'string' ? SKIN[O.skin] : O.skin;
  o.build = BUILDS[O.build || 'regular'] || BUILDS.regular;
  o.top = Object.assign({}, O.top); o.top.m = ramp(o.top.colour, {tag: 't'});
  o.top.mRib = ramp(mix(o.top.colour, '#3a2030', .1), {tag: 'r'});
  if (o.top.stripe) o.top.stripeM = ramp(o.top.stripe, {tag: 's'});
  o.bottom = Object.assign({}, O.bottom || {style: 'trousers', colour: '#6a72b8'}); o.bottom.m = ramp(o.bottom.colour, {tag: 'b'});
  o.hair = Object.assign({}, O.hair);
  o.hair.m = ramp(o.hair.colour, {tag: 'h', hi: o.hair.style === 'hijab' ? .3 : .42, lit: .14});
  if (o.hair.cap) o.hair.capM = ramp(o.hair.cap, {tag: 'cap'});
  o.hair.browC = o.hair.brows || (o.hair.style === 'hijab' || o.hair.style === 'cap' || o.hair.style === 'bald' ? mix(o.skin.core, '#1a0c08', .55) : mix(o.hair.colour, '#20100c', .55));
  o.shoeM = ramp((O.shoes && O.shoes.colour) || '#fff8ee', {tag: 'sh'});
  o.soleM = ramp((O.shoes && O.shoes.sole) || '#fffaf2', {tag: 'so'});
  o.shoeStripe = O.shoes && O.shoes.stripe;
  o.sockM = ramp(O.socks || '#fff2e0', {tag: 'sk'});
  o.bandM = ramp(O.band || '#ffc95c', {tag: 'band', hi: .3});
  o.phonesM = ramp('#7ef0c4', {tag: 'ph'});
  o.acc = O.acc || [];
  return o;
}

/* ---------- mirror: pose data, not pictures ---------- */
const POSK = new Set(['pelvis', 'neck', 'w', 'a', 'at', 'chair']), DIRK = new Set(['pole', 'dir', 'palm', 'foot']), NEGK = new Set(['yaw', 'roll', 'dx', 'chairYaw', 'deskYaw']);
function mirror(p, W = 200) {
  function walk(v, key) {
    if (Array.isArray(v)) {
      if (v.length && v.every(n => typeof n === 'number')) {
        if (DIRK.has(key)) return [-v[0], ...v.slice(1)];
        if (POSK.has(key)) return [W - v[0], ...v.slice(1)];
        if (key === 'look') return [-v[0], v[1]];
        return v.slice();
      }
      if (key === 'marks') return v.map(m => { const o = m.slice(); o[1] = W - o[1]; if (m[0] === 'sweat' || m[0] === 'lines' || m[0] === 'arc') { const ri = m[0] === 'sweat' ? 4 : 3; if (typeof o[ri] === 'number') o[ri] = -o[ri]; } if (m[0] === 'arc') o[4] = o[4]; return o; });
      return v.map(x => walk(x, key));
    }
    if (v && typeof v === 'object') {
      const o = {};
      for (const k in v) {
        let kk = k;
        if ((key === 'arms' || key === 'legs') && (k === 'L' || k === 'R')) kk = k === 'L' ? 'R' : 'L';
        o[kk] = walk(v[k], k);
      }
      return o;
    }
    if (typeof v === 'number' && NEGK.has(key)) return -v;
    if (key === 'vb' && typeof v === 'string') { const [x, y, w, h] = v.split(' ').map(Number); return `${W - x - w} ${y} ${w} ${h}`; }
    if (key === 'window' && typeof v === 'number') return W - v - 54;
    return v;
  }
  const o = walk(p, '');
  o.mirrored = !p.mirrored;
  return o;
}

/* ---------- render ---------- */
const POSES = {};
function render(pose, outfit, opts = {}) {
  let p = typeof pose === 'string' ? POSES[pose] : pose;
  if (!p) throw new Error('no pose ' + pose);
  if (opts.side === 'R') p = mirror(p);
  if (opts.face) p = Object.assign({}, p, {face: Object.assign({}, p.face, opts.face)});
  const O = resolveOutfit(outfit);
  const ctx = new Ctx(opts);
  const list = [];
  const sk = skeleton(p, O);
  const top = TOPS[O.top.style] || TOPS.tee;
  // body depth anchors
  const zT = (sk.P[2] + sk.N[2]) / 2;
  // legs first (they are referenced by the skirt)
  const legs = {};
  const tz0 = Math.max(zT, sk.P[2] + 1) + (p.torsoZ || 0);
  for (const k of ['L', 'R']) legs[k] = legParts(ctx, list, sk, k, p.legs[k], O, tz0);
  pelvisPiece(ctx, list, sk, O, legs, sk.P[2] + .4 + (p.pelvisZ || 0));
  const tz = Math.max(zT, sk.P[2] + 1) + (p.torsoZ || 0);
  torsoParts(ctx, list, sk, O, tz);
  collarBack(ctx, list, sk, O, tz - 1.2);
  // neck
  const hdInfo = headParts(ctx, list, sk, p, O, tz + 12 + (p.headZ || 0));
  const Hf = hdInfo.Hf;
  const jaw = Hf.w(Hf.pl([0, 13, 1]));
  const nb = proj(add(sk.N, mul(sk.down, 5)));
  const rN = 6.6 * ps(sk.N[2]) * (O.build.limb > 1 ? 1.05 : 1);
  const nt = tube(nb, jaw, rN, rN * .94);
  solid(ctx, list, {d: nt.d, pts: nt.pts, z: tz - .6, fill: cylFill(ctx, O.skin, nb, jaw, rN, 'skin'), line: O.skin.line, m: O.skin, grp: 'neck', recvOp: .7});
  if (O.hair.style === 'hijab') hijabDrape(ctx, list, sk, Hf, O, tz + 6);
  // arms
  const bandArm = p.mirrored ? 'R' : 'L';
  for (const k of ['L', 'R']) armParts(ctx, list, sk, k, p.arms[k], O, {band: k === bandArm && O.band !== 'none'});
  // props
  if (p.chair) chairProp(ctx, list, p.chair, p.chairYaw ?? sk.yawDeg, p.chairZ ?? -30);
  if (p.desk) deskProp(ctx, list, Object.assign({yaw: p.deskYaw ?? 0}, p.desk));
  let ground = '';
  const gy = p.ground ?? 252;
  if (!p.noGround) {
    const fx = [legs.L.heel[0], legs.L.toe[0], legs.R.heel[0], legs.R.toe[0]];
    const mn = Math.min(...fx), mx = Math.max(...fx);
    const cx = p.chair ? (mn + mx) / 2 * .6 + p.chair[0] * .4 : (mn + mx) / 2, rx = (mx - mn) / 2 + (p.chair ? 34 : 22);
    const gid = ctx.raw(`<radialGradient id="ID"><stop offset="0" stop-color="#0d0510" stop-opacity=".42"/><stop offset=".6" stop-color="#0d0510" stop-opacity=".16"/><stop offset="1" stop-color="#0d0510" stop-opacity="0"/></radialGradient>`);
    ground = `<ellipse cx="${r1(cx)}" cy="${gy}" rx="${r1(rx)}" ry="${r1(rx * .16)}" fill="url(#${gid})"/>`;
    for (const k of ['L', 'R']) { const g = legs[k]; if (Math.max(g.heel[1], g.toe[1]) > gy - 7) { const c = lerp(g.heel, g.toe, .5); ground += `<ellipse cx="${r1(c[0])}" cy="${r1(gy - .6)}" rx="${r1(Math.max(8, len2(sub(g.toe, g.heel)) / 2 + 4))}" ry="2.2" fill="#0d0510" opacity=".35"/>`; } }
  }
  let body = emit(ctx, list.filter(i => !i.zBack));
  const backs = list.filter(i => i.zBack).map(i => i.svg).join('');
  // back hair goes behind everything of the body
  let pre = '';
  if (p.window != null) pre += windowProp(ctx, p.window, p.windowY ?? 40);
  let marks = '';
  for (const m of (p.marks || [])) marks += MARKS[m[0]](...m.slice(1));
  const vb = opts.viewBox || p.vb || '0 0 200 260';
  const [, , vw, vh] = vb.split(' ').map(Number);
  const sz = opts.size ? ` width="${r1(opts.size * vw / vh)}" height="${opts.size}"` : ` width="${vw}" height="${vh}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}"${sz}><defs>${ctx.defs.join('')}</defs>${pre}${ground}${backs}${body}${marks}</svg>`;
}

/* ---------- the tray icon: its own simplified drawing in a 32 box ---------- */
const MINI = {
  upright: {head: {roll: 0, yaw: 8}, face: {eyes: 'open', lid: .3, brows: 'flat', mouth: 'smile'}},
  slump:   {head: {roll: 16, yaw: 10, pitch: 12}, face: {eyes: 'tired', lid: .62, brows: 'low', mouth: 'flat'}, drop: 3.5},
  due:     {head: {roll: -6, yaw: 0}, face: {eyes: 'wide', brows: 'up', mouth: 'o'}, mark: 'bang'},
  late:    {head: {roll: 0, yaw: 0}, face: {eyes: 'wide', brows: 'worried', mouth: 'grit', mess: true}, mark: 'sweat'},
  held:    {head: {roll: 6, yaw: 6}, face: {eyes: 'shut', brows: 'soft', mouth: 'calm', blush: .6}, phones: true},
  brk:     {head: {roll: -4, yaw: 0}, face: {eyes: 'happy', brows: 'up', mouth: 'grin'}},
};
function renderMini(state, outfit, opts = {}) {
  const O = resolveOutfit(outfit);
  const M = MINI[state] || MINI.upright;
  const ctx = new Ctx(opts);
  const tiny = !!opts.tiny;
  const drop = M.drop || 0;
  const list = [];
  // a fake skeleton: just enough for the head frame
  const s = tiny ? .5 : .43;
  const sk = {neckTop: [16, (tiny ? 23 : 23.5) + drop, 0], F: [0, 0, 1], yawDeg: 0};
  const p = {head: Object.assign({scale: s}, M.head), face: Object.assign({mini: true, tiny}, M.face), headphones: M.phones};
  const Ox = Object.assign({}, O, {acc: tiny ? [] : O.acc});
  const hd = headParts(ctx, list, sk, p, Ox, 10);
  const tm = O.top.m;
  const yb = 24 + drop;
  const bust = `M1 34 C1 ${yb + 4} 6 ${yb} 16 ${yb} C26 ${yb} 31 ${yb + 4} 31 34 Z`;
  const rim = tiny ? 2.2 : 1.8, cream = '#fff2e0';
  const backs = list.filter(i => i.zBack).map(i => i.svg).join('');
  const headSvg = list.filter(i => !i.zBack).map(i => i.svg).join('');
  const hb = list.find(i => i.grp === 'head');
  // sticker rim: the silhouette of bust and head stroked thick in cream, then the figure
  const rimSvg = `<g fill="${cream}" stroke="${cream}" stroke-width="${rim * 2}" stroke-linejoin="round"><path d="${bust}"/><use xlink:href="#${hb.sid}"/>${hd.hijabOuter ? `<path d="${crClosed(hd.hijabOuter)}"/>` : ''}</g>`;
  let neckline = '';
  const top = TOPS[O.top.style] || TOPS.tee;
  if (!tiny) {
    if (top.neck === 'hood') neckline = `<path d="M9.5 ${yb + .5} Q16 ${yb + 6} 22.5 ${yb + .5}" fill="none" stroke="${tm.line}" stroke-width="1.4"/>`;
    else if (top.neck === 'collar') neckline = `<path d="M12 ${yb} L16 ${yb + 4.5} L20 ${yb}" fill="none" stroke="${tm.line}" stroke-width="1.2" stroke-linejoin="round"/>`;
    else neckline = `<path d="M12 ${yb} Q16 ${yb + 3} 20 ${yb}" fill="none" stroke="${tm.line}" stroke-width="1.1"/>`;
  }
  const bustSvg = `<path d="${bust}" fill="${ctx.lin(tm, [4, yb], [28, 34], 'cloth')}" stroke="${tm.line}" stroke-width="1.1"/>${neckline}`;
  const neck = `<path d="M13.4 ${yb - 3} L13.4 ${yb + 1.4} Q16 ${yb + 3} 18.6 ${yb + 1.4} L18.6 ${yb - 3}Z" fill="${O.skin.shade}"/>`;
  let mark = '';
  if (!tiny && M.mark === 'sweat') mark = MARKS.sweat(27.5, 6, .62, 18);
  if (!tiny && M.mark === 'bang') mark = MARKS.bang(28, 9).replace(/stroke-width="1.2"/, 'stroke-width="1"');
  const vb = '0 0 32 32';
  const sz = opts.size ? ` width="${opts.size}" height="${opts.size}"` : ' width="32" height="32"';
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}"${sz}><defs>${ctx.defs.join('')}</defs>${rimSvg}${backs}${bustSvg}${O.hair.style === 'hijab' ? '' : neck}${headSvg}${mark}</svg>`;
}

const API = {render, renderMini, mirror, POSES, SKIN, HAIR, TOPS, BOTTOMS, BUILDS, HANDS, ramp, mix, MINI, version: 'b-2.5d-1'};
if (typeof module !== 'undefined' && module.exports) module.exports = API;
root.DeskMate = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
