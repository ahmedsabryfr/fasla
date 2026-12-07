/* Noodle, round 2: a 2.5D vector rig, with the hands of hands.js.
   render(pose, outfit, opts) -> one static SVG string with every colour baked in.
   No script, no CSS, no filters, no external references: gradients, clip paths and masks only, all by local id.
   Runs in the browser (window.NoodleRig) and in Node / gjs (module.exports). */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./hands.js') : root.NoodleHands);
  if (node) {
    // Node: load the pose files that a page loads with <script> tags after this one. poses/_test.js is opt-in.
    module.exports = api;
    for (const n of ['states', 'stretch', 'grips', 'extras']) require('./poses/' + n + '.js')(api);
  } else root.NoodleRig = api;
})(typeof self !== 'undefined' ? self : this, function (Hands) {
'use strict';

// ============================================================ constants
const OUT = '#40150f';                       // the line
const EYE = '#2b1010', MOUTH = '#8a2a22', TONGUE = '#ff8f7e';
const LIGHT = (() => { const l = Math.hypot(-.6, -.8); return [-.6 / l, -.8 / l]; })(); // towards the key light: top left
const CAST = [5.5, 7];                       // cast shadow offset, away from the light
const SHADOW_INK = '#22063a', SHADOW_OP = .24;
const W = 200, H = 250, GROUND = 240, VB = '0 -12 200 262';

// ============================================================ numbers and vectors
const f = v => { const r = Math.round(v * 10) / 10; return String(r === 0 ? 0 : r); };
const pt = p => f(p[0]) + ' ' + f(p[1]);
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = a => Math.hypot(a[0], a[1]);
const nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const rotv = (v, deg) => { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ============================================================ colour
const hexRgb = h => { const c = parseInt(h.slice(1), 16); return [c >> 16, (c >> 8) & 255, c & 255]; };
const rgbHex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return rgbHex(...A.map((v, i) => v + (B[i] - v) * t)); };
function toHsl(hex) {
  let [r, g, b] = hexRgb(hex).map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return rgbHex(l * 255, l * 255, l * 255);
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const c = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return rgbHex(c(h + 1 / 3) * 255, c(h) * 255, c(h - 1 / 3) * 255);
}
// A five-step light ramp with hue shift: shadows lean warm-plum (the stage bounces plum light), lights lean butter.
function ramp(hex, o = {}) {
  const [h, s, l] = toHsl(hex);
  const toward = (target, amt) => { const d = ((target - h + 540) % 360) - 180; return Math.sign(d) * Math.min(Math.abs(d), amt) * (s < .08 ? 0 : 1); };
  const sh = (dh, ds, dl) => fromHsl(h + dh, clamp(s + ds), clamp(l + dl));
  const k = o.depth || 1;
  const r = {
    spec: mix(sh(toward(55, 10), -.05, .2), '#ffffff', .62),
    light: sh(toward(55, 6), -.03, .075 * k),
    base: hex,
    mid: sh(toward(300, 4), -.04, -.05 * k),
    core: sh(toward(300, 10), -.1, -.15 * k),
    rim: sh(toward(300, 14), -.14, -.095 * k),
  };
  return Object.assign(r, o.over || {});
}
const GLOVE = {spec: '#ffffff', light: '#ffffff', base: '#f8f3ef', mid: '#e8dde0', core: '#d3c2cf', rim: '#dfcdd8'};

// ============================================================ curves
// Catmull-Rom through the joints, as cubic Béziers, with an arc-length table for t lookups (t outside 0..1 extrapolates)
function curve(pts) {
  const P = pts.length === 2 ? [pts[0], lerp(pts[0], pts[1], .5), pts[1]] : pts;
  const n = P.length, segs = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = i > 0 ? P[i - 1] : sub(mul(P[0], 2), P[1]), p1 = P[i], p2 = P[i + 1], p3 = i + 2 < n ? P[i + 2] : sub(mul(P[n - 1], 2), P[n - 2]);
    segs.push([p1, add(p1, mul(sub(p2, p0), 1 / 6)), sub(p2, mul(sub(p3, p1), 1 / 6)), p2]);
  }
  const bez = (s, u) => { const v = 1 - u; return [0, 1].map(k => v * v * v * s[0][k] + 3 * v * v * u * s[1][k] + 3 * v * u * u * s[2][k] + u * u * u * s[3][k]); };
  const S = [segs[0][0]], acc = [0];
  for (const s of segs) for (let j = 1; j <= 16; j++) { const q = bez(s, j / 16); acc.push(acc[acc.length - 1] + len(sub(q, S[S.length - 1]))); S.push(q); }
  const total = acc[acc.length - 1];
  const find = t => { const target = t * total; let lo = 0, hi = acc.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] < target) lo = m; else hi = m; } return [lo, hi, (target - acc[lo]) / ((acc[hi] - acc[lo]) || 1)]; };
  const tan = t => {
    if (t <= 0) return nrm(sub(S[1], S[0]));
    if (t >= 1) return nrm(sub(S[S.length - 1], S[S.length - 2]));
    const [lo, hi] = find(t); return nrm(sub(S[Math.min(hi + 1, S.length - 1)], S[Math.max(lo - 1, 0)]));
  };
  const at = t => {
    if (t < 0) return add(S[0], mul(tan(0), t * total));
    if (t > 1) return add(S[S.length - 1], mul(tan(1), (t - 1) * total));
    const [lo, hi, u] = find(t); return lerp(S[lo], S[hi], u);
  };
  const d = 'M' + pt(segs[0][0]) + segs.map(s => 'C' + pt(s[1]) + ' ' + pt(s[2]) + ' ' + pt(s[3])).join('');
  const part = (t0, t1, k = 10) => smooth(Array.from({length: k + 1}, (_, i) => at(t0 + (t1 - t0) * i / k)));
  return {d, at, tan, part, total, pts: P};
}
// a smooth open path through sampled points (quadratic through midpoints)
function smoothTail(Q) {
  let s = '';
  for (let i = 1; i < Q.length - 1; i++) s += 'Q' + pt(Q[i]) + ' ' + pt(lerp(Q[i], Q[i + 1], .5));
  return s + 'L' + pt(Q[Q.length - 1]);
}
const smooth = Q => 'M' + pt(Q[0]) + smoothTail(Q);
const rrect = (x, y, w, h, r) => `M${f(x + r)} ${f(y)}H${f(x + w - r)}Q${f(x + w)} ${f(y)} ${f(x + w)} ${f(y + r)}V${f(y + h - r)}Q${f(x + w)} ${f(y + h)} ${f(x + w - r)} ${f(y + h)}H${f(x + r)}Q${f(x)} ${f(y + h)} ${f(x)} ${f(y + h - r)}V${f(y + r)}Q${f(x)} ${f(y)} ${f(x + r)} ${f(y)}Z`;
const prof = tbl => t => {
  if (typeof tbl === 'number') return tbl;
  if (t <= tbl[0][0]) return tbl[0][1];
  for (let i = 1; i < tbl.length; i++) if (t <= tbl[i][0]) { const [a, va] = tbl[i - 1], [b, vb] = tbl[i]; return va + (vb - va) * (t - a) / ((b - a) || 1); }
  return tbl[tbl.length - 1][1];
};
// segment intersection (proper crossing only), for cutting the loops an offset curve makes on the inside of a tight bend
function segX(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const q = sub(c, a), u = (q[0] * s[1] - q[1] * s[0]) / den, v = (q[0] * r[1] - q[1] * r[0]) / den;
  return u > 1e-6 && u < 1 - 1e-6 && v > 1e-6 && v < 1 - 1e-6 ? add(a, mul(r, u)) : null;
}
function untangle(P) {
  const Q = P.slice();
  for (let i = 0; i < Q.length - 3; i++) {
    for (let j = Q.length - 2; j > i + 1; j--) {
      const x = segX(Q[i], Q[i + 1], Q[j], Q[j + 1]);
      if (x) { Q.splice(i + 1, j - i, x); break; }
    }
  }
  return Q;
}
// the angle (deg) of the line across a curve at t, measured like an SVG rotation (0 = level, + = clockwise on screen)
const acrossAng = (C, t) => { const tg = C.tan(t); return Math.atan2(-tg[0], tg[1]) * 180 / Math.PI; };
const angDiff = (a, b) => ((a - b + 540) % 360) - 180;
// a closed shape along a curve from t0 to t1 with a half-width profile. Ends: 'flat', 'arc' (bulges like the near rim of a cylinder), 'round'.
// startAng / endAng (deg, absolute on screen): skew that end so its edge runs at this angle (a tilted pelvis, a tilted hem).
function ribbon(C, t0, t1, hw, o = {}) {
  const k = o.steps || 12;
  let Lp = [], Rp = [];
  const hl = o.left || hw, hr = o.right || hw;
  // per edge end parameters: a skewed end moves one edge along the curve and the other back
  const skew = (t, ang) => {
    if (ang === undefined || ang === null) return [0, 0];
    const d = clamp(angDiff(ang, acrossAng(C, t)), -40, 40) * Math.PI / 180, tn = Math.tan(d);
    return [-hl(t) * tn / C.total, hr(t) * tn / C.total];
  };
  const [s0L, s0R] = skew(t0, o.startAng), [s1L, s1R] = skew(t1, o.endAng);
  for (let i = 0; i <= k; i++) {
    const u = i / k;
    const tL = t0 + s0L + (t1 + s1L - t0 - s0L) * u, tR = t0 + s0R + (t1 + s1R - t0 - s0R) * u;
    const pL = C.at(tL), gL = C.tan(tL), pR = C.at(tR), gR = C.tan(tR);
    Lp.push(add(pL, mul([-gL[1], gL[0]], hl(tL)))); Rp.push(sub(pR, mul([-gR[1], gR[0]], hr(tR))));
  }
  if (o.untangle !== false) { Lp = untangle(Lp); Rp = untangle(Rp); }
  const bulge = (t, amt) => { const tg = C.tan(t); const dir = tg[1] >= -.3 ? tg : mul(tg, -1); return mul(dir, amt); };
  const cap = (a, b, t, kind, amt, sign) => {
    if (kind === 'flat') return 'L' + pt(b);
    const m = lerp(a, b, .5), w = len(sub(a, b));
    const bl = kind === 'round' ? mul(C.tan(t), sign * w * .66) : bulge(t, (amt === undefined ? w * .22 : amt) * 2);
    return 'Q' + pt(add(m, bl)) + ' ' + pt(b);
  };
  const Rr = Rp.slice().reverse();
  return 'M' + pt(Lp[0]) + smoothTail(Lp) + cap(Lp[Lp.length - 1], Rp[Rp.length - 1], t1, o.end || 'arc', o.endBulge, 1) + smoothTail(Rr) + cap(Rp[0], Lp[0], t0, o.start || 'flat', o.startBulge, -1) + 'Z';
}
// perpendicular light for a ribbon on a curve, so stripes and hems are not edged on their ends
function sideLight(C, t, min = .55) {
  const tg = C.tan(t), nn = [-tg[1], tg[0]], d = dot(LIGHT, nn);
  return mul(nn, Math.sign(d || 1) * Math.max(Math.abs(d), min));
}

// ============================================================ the drawing context: defs with local ids
function Ctx(prefix, ow) {
  let k = 0; const defs = [];
  const id = () => prefix + (k++).toString(36);
  return {
    ow, defs,
    def(d) { const i = id(); defs.push(`<path id="${i}" d="${d}"/>`); return i; },
    clip(pathId) { const i = id(); defs.push(`<clipPath id="${i}"><use xlink:href="#${pathId}"/></clipPath>`); return i; },
    raw(make) { const i = id(); defs.push(make(i)); return i; },
  };
}
const use = (i, a) => `<use xlink:href="#${i}" ${a}/>`;

// ---------- primitive A: a shaded tube. Nested strokes, each narrower and slid towards the light, so it never leaves the tube.
const TUBE_BANDS = [[.5, 'rim'], [.4, 'core'], [.26, 'mid'], [.1, 'base'], [-.2, 'light']];
function tubeLine(ctx, i, w, o = {}) {
  const L = o.L || LIGHT, ow = o.ow === undefined ? ctx.ow : o.ow;
  return use(i, `transform="translate(${pt(mul(L, -ow * .45))})" stroke="${o.line || OUT}" stroke-width="${f(w + 2 * ow)}"`);
}
function tubeFill(ctx, i, w, R, o = {}) {
  const L = o.L || LIGHT;
  return TUBE_BANDS.map(([b, k]) => { const sh = w * (.5 - b) / 2; return use(i, `${sh ? `transform="translate(${pt(mul(L, sh))})" ` : ''}stroke="${R[k]}" stroke-width="${f(w * (.5 + b))}"`); }).join('');
}
const G = s => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
function tube(ctx, d, w, R, o = {}) {
  const i = ctx.def(d);
  let s = (o.noLine ? '' : tubeLine(ctx, i, w, o)) + tubeFill(ctx, i, w, R, o);
  if (o.spec) s += `<path d="${o.spec}" transform="translate(${pt(mul(o.L || LIGHT, w * .27))})" stroke="${R.spec}" stroke-width="${f(w * .11)}"/>`;
  return G(s);
}
// ---------- primitive B: a shaded fill shape. Copies slid towards the light, clipped to the shape, leave crescents of shade.
const BLOB_BANDS = [[.1, 'core'], [.24, 'mid'], [.4, 'base'], [.7, 'light']];
function blob(ctx, d, R, wc, o = {}) {
  const L = o.L || LIGHT, Ls = o.dir || L, ow = o.ow === undefined ? ctx.ow : o.ow;
  const i = ctx.def(d), c = ctx.clip(i);
  let s = o.noLine ? '' : use(i, `fill="none" stroke="${o.line || OUT}" stroke-width="${f(2 * ow)}" stroke-linejoin="round" transform="translate(${pt(mul(L, -ow * .45))})"`);
  s += use(i, `fill="${R.rim}"`);
  s += `<g clip-path="url(#${c})">` + BLOB_BANDS.map(([k, key]) => use(i, `fill="${R[key]}" transform="translate(${pt(mul(Ls, k * wc))})"`)).join('') + (o.inner || '') + '</g>';
  return {svg: s, id: i, clip: c};
}
// ---------- a shaded sphere: circles tangent on the lit side
function sphere(c, r, R, ow, o = {}) {
  const L = o.L || LIGHT;
  let s = `<circle cx="${f(c[0] - L[0] * ow * .45)}" cy="${f(c[1] - L[1] * ow * .45)}" r="${f(r + ow)}" fill="${o.line || OUT}"/>`;
  for (const [k, key] of [[1, 'rim'], [.93, 'core'], [.85, 'mid'], [.73, 'base'], [.42, 'light']]) {
    const q = add(c, mul(L, r * (1 - k))); s += `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(r * k)}" fill="${R[key]}"/>`;
  }
  return s;
}

// ============================================================ hands: see hands.js (an articulated rig of its own).
// Hand space: wrist 0,0, fingers +x, thumb -y. The rig places a hand with translate / rotate / scale(flip) and hands it the light.
const HANDS = Hands.SHAPES;
const HAND_LINE = .84;   // a hand's forms are small: its outline is a little lighter than the body's

// ============================================================ shoes, in foot space: ankle at 0,0, toe towards +x
const SHOES = {
  sneaker: {parts: [{p: [[-5, -1], [2, -2], [9, 0]], w: 12}], sole: true},
  boot: {parts: [{p: [[-4, -14], [-4, -2]], w: 13}, {p: [[-5, 0], [2, -1], [9.5, 1]], w: 12.5}], sole: true},
};
function shoe(ctx, kind, col, ow, L) {
  const S = SHOES[kind] || SHOES.sneaker, R = ramp(col);
  let s = '';
  const ids = S.parts.map(q => ({i: ctx.def(smooth([q.p[0], ...(q.p.length > 2 ? q.p.slice(1, -1) : [lerp(q.p[0], q.p[1], .5)]), q.p[q.p.length - 1]])), w: q.w}));
  if (S.sole) { const i = ctx.def('M-9.5 5.6 L12.5 5.6'); s += tubeLine(ctx, i, 3.6, {L, ow}) + tubeFill(ctx, i, 3.6, ramp('#fff2e6'), {L}); }
  s += ids.map(q => tubeLine(ctx, q.i, q.w, {L, ow})).join('') + ids.map(q => tubeFill(ctx, q.i, q.w, R, {L})).join('');
  if (kind !== 'boot') s += `<path d="M-1 -5.4 Q2.5 -3.2 4.6 -6.4" stroke="${R.core}" stroke-width="1.4"/>`;
  else s += `<path d="M-10.6 -15 L2.6 -15" stroke="${R.core}" stroke-width="1.6"/>`;
  return G(s);
}

// ============================================================ the face: expressions are data ("dots that act")
// The eyes are solid dark beans with a highlight: no white, no iris, no pupil. Every bit of range comes from the shape of
// the dark eye (bean, dot, squash, arcs ^ u, chevrons > <, pin dots, glossy beans, lids cut at an angle and a curve),
// from gaze (the face slides across the sphere, the highlight slides the other way, the far eye narrows), from thick
// brows, a blendable mouth, cheeks and blush, the head's squash and the curl, and a few comic marks.
//
// EXPRESSION PARAMETERS (all numeric, so any two expressions blend). Units: face units (head radius 14).
// Per-side params are [screen-left, screen-right] as drawn facing right (turn >= 0, not mirrored); a single number means
// both sides. "u" is the eye's own axis: -1 inner corner (towards the nose), +1 outer corner, so angles mirror cleanly.
//  eyes   ew, eh       [l,r] eye half width / half height scale (1 = 2.5 x 3.45 + the line). Two sizes = two values.
//         arch         [l,r] bend of the eye's midline: + = happy ^, - = shut u. With open 0 the eye is an arc.
//         open         [l,r] thickness 0..1 of the bean round its midline (0 = a line: an arc, a slit, a chevron)
//         sharp        [l,r] 0 = round arc, 1 = pointed (chevrons > <, with erot)
//         erot         [l,r] deg, + = outer end up. 90 with arch and sharp = a chevron pointing at the nose
//         ex, ey       [l,r] eye offset: + = outwards / down
//         lidT, lidB   [l,r] skin lids, 0..1 of the eye's height, top lid down / bottom lid up (they cut the dark shape)
//         lidTA, lidBA [l,r] deg: top lid + = outer end lower (droop); bottom lid + = outer end higher
//         lidTC, lidBC [l,r] curve: top + = sags in the middle (heavy, sleepy), - = arched; bottom + = pushed up (cheek)
//         shine        0 = one highlight and a glint, 1 = big glossy beans with extra highlights, -1 = no highlight (dead)
//  brows  by           [l,r] height of the brow above the eye centre (negative = above)
//         ba           [l,r] deg, + = inner end up (worry, pleading), - = inner end down (anger, effort)
//         bc           [l,r] arch, + = curved up in the middle
//         bw, bl       [l,r] thickness and length (0 thickness = no brow); bx [l,r] slide outwards; bt taper 0..1
//  mouth  mw           half width.  mx, my  offset (+ = screen right / down): smirks and suspicion slide sideways
//         smile        curve depth, + = corners up, - = frown.   tilt  + = screen-right corner up (smirk)
//         mo           open height (0 = a line).  round 0 = D-shaped grin opening downwards, 1 = an o
//         wob          wobble amplitude.  cat  the :3 w-shape.  teeth 0..1 (1 = gritted teeth).  tongue 0..1.  lip  pout
//  face   cheek        0..1 cheeks push up into the eyes (bottom lid + cheek line).  blush 0..1.5 size and strength.
//         blushY       blush drops away (+ = lower, and it shrinks).  gaze  [x, y] built-in gaze (see look)
//  head   squash       + = squashed wide, - = stretched tall (the sphere, shading and all, about the chin)
//         curl         -1 wilted flat .. 0 .. 1 perky.  spring 0..1 sprung straight in a fright
//  marks  list of: sweat sweat2 bead tear tears sparkle vein steam puff zzz shock wisp pale  (switch at .5 in a blend)
// look (pose face or opts): a gaze target in face units from the head centre ([30, 0] = far screen right), saturating at
// ~10 units. It adds to the expression's own gaze.
const EYE_W = 2.5, EYE_H = 3.45, EYE_K = 8;
// leading zeros off: the face is many short numbers
const lz = s => s.replace(/(^|[^\d.])0\.(\d)/g, '$1.$2');
const SIDE = ['ew', 'eh', 'arch', 'open', 'sharp', 'erot', 'ex', 'ey', 'lidT', 'lidB', 'lidTA', 'lidBA', 'lidTC', 'lidBC', 'by', 'ba', 'bc', 'bw', 'bl', 'bx'];
const BASE = {
  ew: 1, eh: 1, arch: 0, open: 1, sharp: 0, erot: 0, ex: 0, ey: 0, lidT: 0, lidB: 0, lidTA: 0, lidBA: 0, lidTC: 0, lidBC: 0, shine: 0,
  by: -6.4, ba: 0, bc: .4, bw: 2.4, bl: 4.4, bx: 0, bt: .5,
  mw: 2.6, mx: 0, my: 0, smile: 1.4, tilt: 0, mo: 0, round: 0, wob: 0, cat: 0, teeth: 0, tongue: 0, lip: 0,
  cheek: 0, blush: .8, blushY: 0, gaze: [0, 0], squash: 0, curl: 0, spring: 0, marks: [],
};
const EXPRESSIONS = {
  neutral:   {},
  fresh:     {eh: 1.06, by: -7.4, ba: 3, bc: .9, smile: 2, mo: 2.8, mw: 3.1, teeth: .3, tongue: .6, cheek: .35, blush: 1, squash: -.04, curl: .7, marks: ['sparkle']},
  bored:     {ew: 1.12, lidT: .46, lidTC: -.05, by: -5.2, ba: -2, bc: 0, bl: 4.8, smile: -.1, mw: 2.2, tilt: .35, mx: 1, blush: .5, gaze: [-6, 2], curl: -.3},
  slump:     {ew: 1.1, lidT: [.6, .64], lidTA: -12, lidTC: .5, by: -5.2, ba: 14, bc: -.2, smile: -1.3, mw: 2.6, my: .6, mo: .5, round: .2, blush: .3, blushY: 1.4, gaze: [0, 6], squash: .1, curl: -1},
  nudge:     {ew: 1.08, eh: 1.12, shine: .5, by: [-7.2, -8.6], ba: [8, 12], bc: .7, smile: 1.5, mo: .9, round: .5, mw: 1.7, mx: .5, tilt: .3, cheek: .25, blush: 1.2, curl: .5, gaze: [4, -5]},
  plead:     {ew: 1.3, eh: 1.32, shine: 1, by: -7.6, ba: 22, bc: .1, bw: 2.2, smile: -1, wob: .22, mw: 1.7, my: .4, blush: 1.3, squash: .04, curl: -.3, marks: ['tear']},
  sulk:      {ew: 1.1, lidT: .36, lidTA: -8, by: -5.2, ba: -9, bc: -.2, smile: -.8, mw: 1.3, lip: 1, mx: -1, blush: 1.2, gaze: [-7, 4], curl: -.4, marks: ['puff']},
  panic:     {ew: [.82, .98], eh: [.6, .72], ex: .7, ey: -.6, by: [-7.4, -8.4], ba: 26, bc: -.4, bw: 2.6, mw: 4.3, my: -.2, mo: 5.6, round: .42, teeth: .22, tongue: .5, smile: -1.7, blush: .2, blushY: 2.6, squash: -.13, spring: 1, marks: ['sweat', 'sweat2', 'shock']},
  shush:     {arch: [1.7, 0], open: [0, 1], ew: [1.1, 1.05], by: [-5.4, -8.2], ba: [-6, 10], bc: [.1, .8], smile: .3, mo: 1, round: 1, mw: .95, mx: .9, blush: 1, gaze: [-5, 0], curl: .3},
  strain:    {arch: 2.6, open: 0, sharp: 1, erot: 90, ew: .95, by: -5, ba: -20, bc: .3, bw: 2.5, mw: 3.8, mo: 2.4, teeth: 1, smile: -.6, blush: 1.4, squash: .1, curl: .8, marks: ['bead']},
  relief:    {arch: -1.6, open: 0, ew: 1.05, by: -6.8, ba: 8, bc: .6, mw: 2.1, mo: 2.2, round: .3, smile: 1, tongue: .4, blush: 1.1, squash: -.04, curl: -.3, marks: ['puff']},
  proud:     {arch: 1.8, open: 0, by: -7.2, ba: 12, bc: .3, smile: 1.5, wob: .16, mw: 2.6, blush: 1.3, cheek: .5, curl: .5, marks: ['tear']},
  sleepy:    {lidT: .72, lidTC: .7, lidTA: 6, ey: .4, by: -6, ba: 6, bc: .4, smile: .3, mo: .8, round: 1, mw: .8, blush: .8, squash: .03, curl: -.7, marks: ['zzz']},
  celebrate: {arch: 2.4, open: 0, by: -8.2, bc: 1, smile: 2.4, mo: 3.6, tongue: 1, teeth: .25, mw: 3.6, cheek: 1, blush: 1.4, squash: -.08, curl: 1, marks: ['sparkle']},
  surprised: {ew: .8, eh: .8, by: -8.6, bc: 1.2, smile: 0, mo: 2, round: 1, mw: 1.2, blush: .7, squash: -.07, spring: .5, marks: ['shock']},
  smug:      {ew: 1.1, lidT: [.5, .44], lidTA: [-6, -10], lidTC: -.15, lidB: .1, by: [-7.8, -5.6], ba: [4, -10], smile: 1, tilt: 1.2, mx: .8, mw: 2.4, cheek: .3, blush: .9, curl: .7},
  ouch:      {arch: -1, open: .15, ew: .9, by: -6.6, ba: 18, smile: -.9, wob: .5, mw: 2.6, blush: .6, blushY: 1, squash: .14, curl: -1, marks: ['wisp', 'tear']},
  deadpan:   {ew: .85, eh: .85, shine: -1, by: -5.6, ba: 0, bc: 0, smile: 0, mw: 2.4, blush: .4, curl: -.2},
  suspicious:{ew: 1.12, lidT: [.38, .42], lidB: .2, lidTA: [-4, 4], by: [-5, -7.8], ba: [-12, 2], bc: [0, .6], smile: -.3, tilt: -.5, mx: 2.4, mw: 1.6, blush: .5, gaze: [16, 0]},
  lookfar:   {lidT: .15, lidTC: .3, shine: .4, by: -7, ba: 6, smile: .7, mw: 1.4, mo: .4, round: .6, blush: .9, curl: .3, gaze: [8, -6], marks: ['sparkle']},
};
// a full parameter object: per-side params as [l, r], everything copied
function exprFull(x) {
  const r = {};
  for (const k in BASE) {
    const v = x && x[k] !== undefined ? x[k] : BASE[k];
    r[k] = SIDE.includes(k) ? (Array.isArray(v) ? v.slice() : [v, v]) : Array.isArray(v) ? v.slice() : v;
  }
  r.flip = x && x.flip ? 1 : 0;
  return r;
}
function exprOf(spec) {
  if (spec === undefined || spec === null) return exprFull(EXPRESSIONS.neutral);
  if (typeof spec === 'string') { if (!EXPRESSIONS[spec]) throw new Error('no expression ' + spec); return exprFull(EXPRESSIONS[spec]); }
  if (spec.mix) {
    const [a, b, t] = spec.mix, e = blendExpr(a, b, t), o = {...spec}; delete o.mix; delete o.look;
    return Object.assign(e, exprFull({...e, ...o}));
  }
  if (spec.ew !== undefined && spec.marks !== undefined && Array.isArray(spec.ew)) return exprFull(spec);    // already full
  const base = spec.expr ? EXPRESSIONS[spec.expr] : EXPRESSIONS.neutral;
  if (!base) throw new Error('no expression ' + spec.expr);
  const o = {...spec}; delete o.expr; delete o.look;
  return exprFull({...base, ...o});
}
function blendExpr(a, b, t) {
  const A = exprOf(a), B = exprOf(b), r = {};
  for (const k in A) {
    if (k === 'marks') r[k] = (t < .5 ? A : B)[k].slice();
    else if (Array.isArray(A[k])) r[k] = A[k].map((v, i) => v + (B[k][i] - v) * t);
    else r[k] = A[k] + (B[k] - A[k]) * t;
  }
  return r;
}
// mirror: swap the sides, flip what points sideways (mouth offset and tilt, gaze, marks)
function flipExpr(E) {
  const r = {...E};
  for (const k of SIDE) r[k] = [E[k][1], E[k][0]];
  r.mx = -E.mx; r.tilt = -E.tilt; r.gaze = [-E.gaze[0], E.gaze[1]]; r.flip = E.flip ? 0 : 1;
  return r;
}
// the expression a pose / opts asks for, mirrored with the pose, with the look added to its gaze
function faceOf(spec, mirrored, look) {
  let E = exprOf(spec);
  const lk = look || (spec && typeof spec === 'object' && spec.look) || null;
  if (lk) E.gaze = [E.gaze[0] + lk[0], E.gaze[1] + lk[1]];
  if (mirrored) E = flipExpr(E);
  return E;
}

// ---------- one dark eye in its own frame (x: screen, y: down, centre 0,0). Returns path + the cut outline for highlights.
const ucos = K => Array.from({length: K + 1}, (_, k) => -Math.cos(Math.PI * k / K));
function eyeGeom(E, i, os, blink) {
  const W = EYE_W * E.ew[i], H = EYE_H * E.eh[i], s = clamp(E.sharp[i]);
  const open = Math.max(0, E.open[i]) * (1 - .58 * blink);
  const mid = u => -E.arch[i] * ((1 - s) * (1 - u * u) + s * (1 - Math.abs(u)));
  const env = u => Math.sqrt(Math.max(0, 1 - u * u));
  const top = u => mid(u) - open * H * env(u), bot = u => mid(u) + open * H * env(u);
  const t0 = top(0), b0 = bot(0), span = Math.max(b0 - t0, .01);
  const cheek = E.cheek || 0;
  const lT = clamp(E.lidT[i] + (1.04 - E.lidT[i]) * blink, 0, 1.04), lB = clamp(E.lidB[i] + .2 * cheek, 0, 1);
  const tT = Math.tan(E.lidTA[i] * Math.PI / 180), tB = Math.tan(E.lidBA[i] * Math.PI / 180);
  const lidTop = u => t0 + lT * span + tT * W * u + E.lidTC[i] * (1 - blink) * span * .5 * (1 - u * u) - (lT > 0 ? 0 : 99);
  const lidBot = u => b0 - lB * span - tB * W * u - (E.lidBC[i] + .7 * cheek) * span * .5 * (1 - u * u) + (lB > 0 || cheek > 0 ? 0 : 99);
  const T = [], B = [];
  for (const u of ucos(EYE_K)) {
    let a = Math.max(top(u), lidTop(u)), b = Math.min(bot(u), lidBot(u));
    if (a > b) { const l1 = lidTop(u) > bot(u), l2 = lidBot(u) < top(u); a = b = l1 && !l2 ? bot(u) : l2 && !l1 ? top(u) : (Math.min(lidTop(u), bot(u)) + Math.max(lidBot(u), top(u))) / 2; }
    T.push([u, a]); B.push([u, b]);
  }
  const thick = Math.max(...T.map((q, k) => B[k][1] - q[1]));
  return {W, H, T, B, thick, plain: open > .99 && !E.arch[i] && !lT && !lB && !E.lidB[i] && !cheek, at: u => { let k = 0; while (k < EYE_K - 1 && T[k + 1][0] < u) k++; const w = (u - T[k][0]) / ((T[k + 1][0] - T[k][0]) || 1); return [T[k][1] + (T[k + 1][1] - T[k][1]) * w, B[k][1] + (B[k + 1][1] - B[k][1]) * w]; }};
}
function eyeSvg(E, i, os, g, blink, lod) {
  const G0 = eyeGeom(E, i, os, blink), {W, T, B, thick} = G0;
  const X = u => os * u * W;
  const pts = [...T.map(q => [X(q[0]), q[1]]), ...B.slice(1, -1).reverse().map(q => [X(q[0]), q[1]])];
  const small = lod === 'small' || lod === 'tray';
  const lw = (small ? (lod === 'tray' ? 2.6 : 2.4) : 1.75) - (small ? .9 : .85) * clamp(thick / 2.4);
  // close the outline smoothly: quadratic through midpoints all the way round
  const n = pts.length, m = k => lerp(pts[k % n], pts[(k + 1) % n], .5);
  let d = 'M' + pt(m(0));
  for (let k = 1; k <= n; k++) d += 'Q' + pt(pts[k % n]) + ' ' + pt(m(k));
  // an uncut bean is just an ellipse
  let s = G0.plain ? `<ellipse rx="${f(W + lw / 2)}" ry="${f(G0.H * E.open[i] + lw / 2)}" fill="${EYE}"/>` : `<path d="${d}Z" fill="${EYE}" stroke="${EYE}" stroke-width="${f(lw)}" stroke-linejoin="round"/>`;
  // highlights: the main one slides opposite to the gaze; it shrinks to fit a cut eye and goes when there is no room
  const sh = E.shine;
  if (sh > -.5 && thick > 2) {
    let r = (lod === 'tray' ? 1.35 : small ? 1.15 : 1) * (1 + .5 * sh) * Math.min(1, W / 2.5) * clamp(thick / 5, .55, 1.1);
    const hx = clamp(-.34 - .5 * g[0], -.7, .7), u = hx * os;
    let [a, b] = G0.at(u);
    const room = b - a - .5;
    if (room > 1.2) {
      r = Math.min(r, room / 2 - .05);
      const y = a + .25 + r + Math.max(0, -g[1]) * Math.max(0, room - 2 * r) * .55;
      s += `<ellipse cx="${f(hx * W)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 1.12)}" fill="#fff"/>`;
      if (!small || sh > .5) {
        // a small glint low on the other side; glossy eyes get a third
        const u2 = -hx * .7 * os, [a2, b2] = G0.at(u2), r2 = r * (.42 + .1 * sh);
        if (b2 - a2 > 2 * r2 + 1.6) s += `<circle cx="${f(-hx * .7 * W)}" cy="${f(b2 - r2 - .55 - Math.max(0, g[1]) * .8)}" r="${f(r2)}" fill="#fff" opacity=".85"/>`;
        if (sh > .5) s += `<circle cx="${f(hx * W + r * 1.5)}" cy="${f(y + r * 1.35)}" r="${f(r * .34)}" fill="#fff"/>`;
      }
    }
  }
  return {svg: s, geom: G0};
}
// a tapered brow: a filled ribbon round a curved centreline, thick at the inner end
function browSvg(E, i, os, lod, dy) {
  const bw = E.bw[i] * (lod === 'small' ? 1.35 : lod === 'tray' ? 1.3 : 1);
  if (bw < .15) return '';
  const L = E.bl[i], c0 = E.bx[i], ta = Math.tan(E.ba[i] * Math.PI / 180), bc = E.bc[i], bt = E.bt;
  const C = s => { const u = -L / 2 + s * L; return [os * (c0 + u), E.by[i] + dy + ta * u - bc * (1 - (2 * u / L) ** 2)]; };
  const K = 4, P = [], N = [];
  for (let k = 0; k <= K; k++) {
    const s = k / K, p = C(s), q = C(Math.min(1, s + .02)), o = C(Math.max(0, s - .02)), tg = nrm(sub(q, o)), nn = [-tg[1], tg[0]];
    const hw = bw / 2 * (1 - bt * .55 * s);
    P.push(add(p, mul(nn, hw))); N.push(sub(p, mul(nn, hw)));
  }
  const capE = add(C(1), mul(nrm(sub(C(1), C(.9))), bw * (1 - bt * .55) * .62)), capS = add(C(0), mul(nrm(sub(C(0), C(.1))), bw * .62));
  return `<path d="M${pt(P[0])}${smoothTail(P)}Q${pt(capE)} ${pt(N[K])}${smoothTail(N.slice().reverse())}Q${pt(capS)} ${pt(P[0])}Z" fill="${EYE}"/>`;
}
// the mouth: an upper and a lower edge over x in -1..1; a line when shut, a filled shape when open
function mouthSvg(E, lod) {
  const w = E.mw, sm = E.smile, mo = Math.max(0, E.mo), rd = clamp(E.round);
  const flat = 1 - .65 * clamp(mo / 3);
  const yc = (x, k) => sm * k * (1 - x * x) - sm * k * .5 - E.tilt * x + E.wob * Math.sin((x + 1) * Math.PI * 1.5) + E.cat * (1 - (2 * Math.abs(x) - 1) ** 2);
  const env = x => Math.sqrt(Math.max(0, 1 - x * x));
  const up = x => yc(x, flat) - mo * rd * .5 * env(x), lo = x => yc(x, 1) + mo * (1 - .5 * rd) * env(x);
  const xs = ucos(8);
  const U = xs.map(x => [x * w, up(x)]), Lo = xs.map(x => [x * w, lo(x)]);
  const small = lod === 'small' || lod === 'tray';
  const lw = (lod === 'tray' ? 2.5 : small ? 2.4 : 1.65) - .45 * clamp(mo / 1.5);
  let s = '';
  const closed = 'M' + pt(U[0]) + smoothTail(U) + smoothTail(Lo.slice().reverse()) + 'Z';
  if (mo < .05) {
    // a line; without wobble or cat it is a parabola: one quadratic
    const d = Math.abs(E.wob) < .01 && Math.abs(E.cat) < .01 ? `M${pt([-w, up(-1)])}Q0 ${f(2 * up(0) - (up(-1) + up(1)) / 2)} ${pt([w, up(1)])}` : 'M' + pt(U[0]) + smoothTail(U);
    return `<path d="${d}" fill="none" stroke="${EYE}" stroke-width="${f(lw)}" stroke-linecap="round"/>` + lipSvg(E, lo, lw);
  }
  if (!(E.teeth > .02 && mo > .6) && !(E.tongue > .05 && mo > .8)) return `<path d="${closed}" fill="${MOUTH}" stroke="${EYE}" stroke-width="${f(lw)}" stroke-linejoin="round"/>` + lipSvg(E, lo, lw);
  s += `<path d="${closed}" fill="${MOUTH}"/>`;
  if (E.teeth > .02 && mo > .6) {
    const th = x => Math.min(lo(x), up(x) + E.teeth * (lo(x) - up(x)) + (E.teeth > .9 ? 1 : 0));
    const TT = xs.map(x => [x * w, th(x)]);
    s += `<path d="M${pt(U[0])}${smoothTail(U)}${smoothTail(TT.slice().reverse())}Z" fill="#fff"/>`;
    if (E.teeth > .7) { const ym = x => (up(x) + lo(x)) / 2; const M = xs.slice(1, -1).map(x => [x * w * .92, ym(x)]); s += `<path d="M${pt(M[0])}${smoothTail(M)}" fill="none" stroke="${EYE}" stroke-width=".7"/>`; }
  }
  if (E.tongue > .05 && mo > .8) {
    const xt = ucos(6).map(x => x * .62), tH = E.tongue * .5 * (lo(0) - up(0));
    const TU = xt.map(x => [x * w, Math.max(up(x) + .3, lo(x) - tH * (1 - (x / .62) ** 2))]), TL = xt.map(x => [x * w, lo(x)]);
    s += `<path d="M${pt(TU[0])}${smoothTail(TU)}${smoothTail(TL.slice().reverse())}Z" fill="${TONGUE}"/>`;
  }
  s += `<path d="${closed}" fill="none" stroke="${EYE}" stroke-width="${f(lw)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  return s + lipSvg(E, lo, lw);
}
function lipSvg(E, lo, lw) {
  if (E.lip < .1) return '';
  const y = lo(0) + 1.3, w = E.mw * .55 * E.lip;
  return `<path d="M${f(-w)} ${f(y - .2)}Q0 ${f(y + 1.3 * E.lip)} ${f(w)} ${f(y - .2)}" fill="none" stroke="${EYE}" stroke-width="${f(lw * .8)}" stroke-linecap="round"/>`;
}

// ---------- comic marks, in head units round the head centre; m = 1 or -1 (mirrored)
const TEAR_C = '#8fd6ff', TEAR_L = '#2a5a7a';
const bead = (x, y, s, r = 0) => `<path transform="translate(${f(x)} ${f(y)}) rotate(${f(r)}) scale(${f(s)})" d="M0 -2.6 C1.3 -.8 1.8 .3 1.8 1 A1.8 1.8 0 0 1 -1.8 1 C-1.8 .3 -1.3 -.8 0 -2.6Z" fill="${TEAR_C}" stroke="${TEAR_L}" stroke-width=".6"/>`;
function marksSvg(E, m, eyes, mouthQ, lod) {
  const small = lod === 'small' || lod === 'tray';
  let s = '';
  const X = x => f(x * m);
  for (const k of E.marks) {
    if (k === 'sweat') s += sweat([15 * m, -9], .85, 20 * m);
    else if (k === 'sweat2' && !small) s += sweat([-15.6 * m, -3], .6, -24 * m);
    else if (k === 'bead') s += bead(10.5 * m, -8.5, 1.1, 10 * m) + (small ? '' : bead(-11 * m, -6, .8, -10 * m));
    else if (k === 'tear' || k === 'tears') {
      for (const e of eyes) {
        if (k === 'tear' && e.side !== (m > 0 ? 1 : 0)) continue;
        const q = add(e.c, [e.os * e.w * .75, e.bot + .6]);
        s += bead(q[0], q[1] + 1.6, small ? 1.2 : .9);
        if (k === 'tears' && !small) s += `<path d="M${f(q[0])} ${f(q[1] + 3)} q${f(e.os * .4)} 3 0 6" fill="none" stroke="${TEAR_C}" stroke-width="1.4" stroke-linecap="round" opacity=".9"/>`;
      }
    }
    else if (k === 'sparkle') s += sparkle([17 * m, -12], small ? .5 : .42) + (small ? '' : sparkle([20.5 * m, -5.5], .26, '#7ef0c4'));
    else if (k === 'vein') s += `<g transform="translate(${X(8.5)} -9.5) rotate(${f(m * 12)})" fill="none" stroke="#e5484d" stroke-width="1.3" stroke-linecap="round"><path d="M-2.6 -.8Q-1 -1 -.8 -2.6M.8 -2.6Q1 -1 2.6 -.8M2.6 .8Q1 1 .8 2.6M-.8 2.6Q-1 1 -2.6 .8"/></g>`;
    else if (k === 'steam' || k === 'puff') {
      const pd = E.mx ? Math.sign(E.mx) : m, P = k === 'puff' ? [[mouthQ[0] + 11 * pd, mouthQ[1] + 1.5, .95]] : [[15.5 * m, -14, 1.1], [19 * m, -9, .75]];
      for (const [x, y, sc] of P) s += `<path transform="translate(${f(x)} ${f(y)}) scale(${f(sc * (k === 'puff' ? pd : m))} ${f(sc)})" d="M-2.6 1.4A1.6 1.6 0 0 1 -1.8 -1.4A2 2 0 0 1 1.8 -1.6A1.5 1.5 0 0 1 2.6 1.4Z" fill="#fff6ee" stroke="#c9b3c4" stroke-width=".7"/>`;
    }
    else if (k === 'zzz') s += `<path d="M${X(12)} -16h3l-3 3.4h3M${X(17)} -22.5h4l-4 4.6h4" fill="none" stroke="#c9b3ff" stroke-width="${small ? 1.8 : 1.3}" stroke-linecap="round" stroke-linejoin="round"/>`.replace(/h(-?\d)/g, (mm, v) => 'h' + f(v * m)).replace(/l(-?\d)/g, (mm, v) => 'l' + f(v * m));
    else if (k === 'shock') s += `<path d="M${X(-11)} -20.5l-2.2 -2.6M${X(-4)} -24l-.6 -3.2M${X(12.5)} -19.5l2.2 -2.6" fill="none" stroke="#ff6f61" stroke-width="1.5" stroke-linecap="round"/>`.replace(/l(-?[\d.]+) /g, (mm, v) => 'l' + f(v * m) + ' ');
    else if (k === 'pale') s += `<path d="M${X(-4.5)} -12v2.6M${X(-1.5)} -12.6v3M${X(1.5)} -12.6v3M${X(4.5)} -12v2.6" fill="none" stroke="#7b6fd6" stroke-width="1" stroke-linecap="round" opacity=".55"/>`;
    else if (k === 'wisp') {
      // the soul leaving, a little: a pale ghost of him drifting up out of the mouth
      const o = add(mouthQ, [2.2 * m, -1]);
      s += `<g transform="translate(${f(o[0])} ${f(o[1])}) scale(${f(m)} 1)"><path d="M0 0C3 -1 5 -3 6.4 -6.6C7.6 -9.6 10.6 -11.6 13.4 -10.4C16 -9.2 15.8 -5.6 13 -4.6C11 -3.9 9.6 -3.4 8.6 -1.6" fill="#f3ecff" stroke="#b7a6d8" stroke-width=".7" opacity=".92"/><circle cx="11.4" cy="-7.8" r=".55" fill="#6a5a8a"/><circle cx="13.6" cy="-7.4" r=".55" fill="#6a5a8a"/></g>`;
    }
  }
  return s;
}

// ---------- the face on the sphere. E: full expression. yaw / pitch: head turn. Returns {under, over, marks}:
// under = blush, eyes, mouth (under hair and hats); over = brows (in front of a hat brim); marks last.
const FACE = {eyeLon: .45, eyeLat: -.1, mouthLat: -.47, blushLon: .76, blushLat: -.3};
function faceSvg(E, fl, yaw, pitch, o = {}) {
  const lod = o.lod, SK = o.SK, blink = o.blink || 0;
  const gv = E.gaze, gl = Math.max(10, Math.hypot(gv[0], gv[1])), g = [gv[0] / gl, gv[1] / gl];
  const gs = o.glasses ? .45 : 1;
  const pr = (lon, lat) => { const a = clamp(lon + yaw, -1.35, 1.35), b = lat - pitch; return {x: 14 * Math.sin(a) * Math.cos(b), y: -14 * Math.sin(b), sx: Math.max(.2, Math.cos(a)), vis: Math.cos(a) > .12}; };
  const sc = v => Math.abs(v - 1) < .005 ? '' : ` scale(${Math.round(v * 100) / 100} 1)`;
  const at = (q, s, sx) => `<g transform="translate(${f(q.x)} ${f(q.y)})${sc(sx || q.sx)}">${s}</g>`;
  let under = '', over = '';
  // small sizes: bigger eyes, pin dots kept above a floor, so nothing falls under a pixel
  const big = lod === 'tray' ? 1.18 : lod === 'small' ? 1.16 : 1, floor = lod === 'tray' ? .86 : lod === 'small' ? .82 : 0;
  // blush: grows, shrinks, drops away
  if (E.blush > .05) for (const sx of [-1, 1]) {
    const q = pr(sx * FACE.blushLon + g[0] * .07 * gs, FACE.blushLat - E.blushY / 14 - g[1] * .03); if (!q.vis) continue;
    const k = clamp(E.blush, 0, 1.6), sz = (.6 + .4 * k) * (1 - .3 * clamp(E.blushY / 2.4)), op = clamp(.4 + .38 * k, 0, .95);
    under += at(q, `<ellipse rx="${f(3.9 * sz)}" ry="${f(2.3 * sz)}" fill="${fl.blush}" opacity="${f(op * 100) / 100}"/>` +
      (k > 1.15 && lod !== 'tray' ? `<path d="M-1.6 -.6l-.7 1.3M0 -.7l-.7 1.3M1.6 -.6l-.7 1.3" stroke="${fl.blush}" stroke-width=".6" stroke-linecap="round"/>` : ''));
  }
  const eyes = [];
  for (const i of [0, 1]) {
    const os = i ? 1 : -1;
    const lon = os * FACE.eyeLon + (E.ex[i] * os) / 14 + g[0] * .3 * gs, lat = FACE.eyeLat - E.ey[i] / 14 - g[1] * .25 * gs;
    const q = pr(lon, lat); if (!q.vis) continue;
    // the eye on the side it looks to is the far one as the eyes swing: it narrows a little more than the sphere says
    const sxE = q.sx * (1 - .2 * Math.max(0, g[0] * os) * gs + .08 * Math.max(0, -g[0] * os) * gs);
    // looking down the top lids follow the eyes down; looking up the eyes open a touch
    const dn = Math.max(0, g[1]), upk = Math.max(0, -g[1]);
    const Ei = {...E, ew: E.ew.map(v => Math.max(floor, v) * big), eh: E.eh.map(v => Math.max(floor, v) * big * (1 + .06 * upk - .08 * dn)), lidT: E.lidT.map(v => v + (.62 - v) * .4 * dn * (E.open[i] > .5 ? 1 : 0))};
    const ey = eyeSvg(Ei, i, os, g, blink, lod);
    // the bean leans towards where it looks
    const rot = -os * E.erot[i], sk = -g[0] * 9 * gs * clamp(E.open[i] * 2);
    let s = rot || Math.abs(sk) > .5 ? `<g transform="${rot ? `rotate(${f(rot)})` : ''}${Math.abs(sk) > .5 ? `skewX(${f(sk)})` : ''}">${ey.svg}</g>` : ey.svg;
    // cheek line: the apple of the cheek pushing up under the outer corner
    if (E.cheek > .2 && lod !== 'tray' && SK) {
      const G0 = ey.geom, yb = G0.H * Math.max(.4, Ei.open[i]) * .9 + 1.4;
      s += `<path d="M${f(os * .2 * G0.W)} ${f(yb + 1)}Q${f(os * 1.3 * G0.W)} ${f(yb + .6)} ${f(os * 1.55 * G0.W)} ${f(yb - 1.4)}" fill="none" stroke="${SK.core}" stroke-width="${f(.6 + .5 * E.cheek)}" stroke-linecap="round" opacity="${f(Math.min(1, E.cheek + .2))}"/>`;
    }
    under += `<g transform="translate(${f(q.x)} ${f(q.y)})${sc(sxE)}">${s}</g>`;
    eyes.push({side: i, os, c: [q.x, q.y], w: ey.geom.W * sxE, bot: ey.geom.H * Math.max(.3, E.open[i])});
    // brow: follows the eye, moves a little less than it; lifts when he looks up
    const dy = -Math.max(0, -g[1]) * 1 + Math.max(0, g[1]) * .5;
    const qb = pr(lon - g[0] * .08 * gs, lat), b = browSvg(E, i, os, lod, dy);
    if (b && qb.vis) over += at(qb, b, sxE);
  }
  // mouth: slides less than the eyes
  const mq = pr(g[0] * .13 * gs + E.mx / 14, FACE.mouthLat - E.my / 14 - g[1] * .07);
  if (mq.vis) under += at(mq, mouthSvg(E, lod));
  const marks = marksSvg(E, E.flip ? -1 : 1, eyes, [mq.x + E.mx * 0, mq.y], lod);
  return {under: lz(under), over: lz(over), marks: lz(marks)};
}

// ============================================================ head-space pieces (units: head radius 14)
// the curl's keyframes (x relative to its root, y in head units): wilted, normal, perky, and sprung straight in a fright.
// The expression's curl (-1..1) picks between the first three, spring (0..1) pulls towards the last; all lerp point by point.
const CURL = {
  droop: [[0, -13], [.6, -17.4], [4.8, -19.2], [8.4, -17.6], [11, -16.4], [11.8, -13.2], [11.4, -10.8], [11.2, -9.6], [10.2, -9], [9.6, -9.6]],
  norm:  [[0, -13], [-2.6, -19], [2.4, -23.6], [6.6, -21.4], [10.2, -19.4], [8.4, -14.8], [5, -15.8], [3, -16.4], [3.4, -18.6], [5.2, -18.6]],
  perky: [[0, -13], [-2.2, -20.6], [1.4, -26.4], [5.8, -25], [9.6, -23.6], [9, -18.8], [5.6, -19.6], [3.4, -20.2], [3.8, -22.4], [5.8, -22.4]],
  sprung:[[0, -13], [-.2, -17.6], [.4, -21.8], [.4, -25.6], [.4, -28.4], [1.2, -30.6], [2.8, -31.2], [3.8, -30.8], [4, -29.8], [3.4, -29.2]],
};
function curlPath(x, E) {
  const c = clamp(E ? E.curl : 0, -1, 1), sp = clamp(E ? E.spring : 0);
  const A = c < 0 ? CURL.droop : CURL.perky, k = Math.abs(c);
  const P = CURL.norm.map((q, i) => lerp(lerp(q, A[i], k), CURL.sprung[i], sp)).map(q => [q[0] + x, q[1]]);
  return `M${pt(P[0])} C${pt(P[1])} ${pt(P[2])} ${pt(P[3])} C${pt(P[4])} ${pt(P[5])} ${pt(P[6])} C${pt(P[7])} ${pt(P[8])} ${pt(P[9])}`;
}
// What sits on top of the head: ../tops/ (one module shared with b-eyes/rig.js; each option is a `hair` style there).
// The expression drives it through topMood(): curl -1..1 wilted .. perky, spring 0..1 sprung in a fright.
let TOPS_ = null;
const Tops = () => TOPS_ || (TOPS_ = require('../tops/index.js')({f, pt, add, sub, mul, len, nrm, lerp, dot, rotv, clamp, mix, ramp, curve, smooth, tube, blob, sphere, G, use, OUT, LIGHT, GLOVE, skinRamp}));
const topMood = E => ({perk: clamp(E ? E.curl : 0, -1, 1), fright: clamp(E ? E.spring : 0), tight: 0});
function headPieces(ctx, o, fl, yaw, L, lw, E) {
  const back = [], front = [];
  const h = o.hair || {style: 'none'};
  const tq = extra => ({fl, SK: skinRamp(fl), yaw, pitch: o.pitch || 0, L, lw, mood: topMood(E), lod: o.lod, mir: !!o.mir, hood: !!o.hood, ...extra});
  const under = (kind, hatTop) => { const t = Tops().withHat(ctx, h, tq({hatTop}), kind); back.push(t.back); return t.front; };
  if (Tops().has(h.style)) {
    const t = Tops().draw(ctx, h, tq());
    back.push(t.back); front.push(t.front);
  } else if (h.style === 'beanie') {
    // worn a little higher than before, so the brows show under the brim
    const R = ramp(h.colour), RB = ramp(mix(h.colour, '#000000', .1));
    front.push(blob(ctx, 'M-14 -7.6 C-14.8 -23.6 14.8 -23.6 14 -7.6Z', R, 30, {L, ow: lw}).svg);
    front.push(blob(ctx, 'M-15 -13 Q0 -15.6 15 -13 L15.4 -7.4 Q0 -10.2 -15.4 -7.4Z', RB, 22, {L, ow: lw, inner: [-10, -5, 0, 5, 10].map(x => `<path d="M${f(x + Math.sin(yaw) * 3)} -13 L${f(x + Math.sin(yaw) * 3)} -8.6" stroke="${RB.core}" stroke-width="1"/>`).join('')}).svg);
    front.push(sphere([Math.sin(yaw) * 3, -22.4], 3.8, ramp('#fff2e0'), lw, {L}));
    if (h.under) front.push(under('beanie', -19.6));
  } else if (h.style === 'chef') {
    const R = ramp('#fbf7f2', {over: GLOVE});
    front.push(`<g transform="rotate(10 0 -14)">` + blob(ctx, 'M-7 -18.6 L7 -18.6 L7.4 -12.4 L-7.4 -12.4Z', R, 14, {L: rotv(L, -10), ow: lw}).svg +
      blob(ctx, 'M-7 -18.4 C-12 -18.6 -12.2 -25.4 -7.2 -25.2 C-6.6 -30.4 .2 -31.4 1.6 -27.4 C4.8 -30.4 10.6 -27.2 8.2 -22.8 C11.8 -21.4 10.2 -17.4 7 -18.4Z', R, 18, {L: rotv(L, -10), ow: lw}).svg + '</g>');
    if (h.under) front.push(under('chef', -29));
  }
  if (o.hood) {
    const R = ramp(o.hood);
    back.push(blob(ctx, 'M-18.4 7 C-20.6 -12 -10.6 -21.4 0 -21.4 C10.6 -21.4 20.6 -12 18.4 7 C17.6 13 12.4 16.6 0 16.6 C-12.4 16.6 -17.6 13 -18.4 7Z', R, 36, {L, ow: lw}).svg);
  }
  if (o.acc === 'glasses') {
    let g = '';
    for (const sx of [-1, 1]) { const a = sx * FACE.eyeLon + yaw, x = 14 * Math.sin(a), s = Math.max(.25, Math.cos(a)); if (Math.cos(a) > .15) g += `<ellipse cx="${f(x)}" cy=".7" rx="${f(5 * s)}" ry="4.9" fill="#ffffff" fill-opacity=".22" stroke="${OUT}" stroke-width="${f(lw * .8)}"/><path d="M${f(x - 2.4 * s)} -2 L${f(x - .6 * s)} -3" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".8"/>`; }
    const xb = 14 * Math.sin(yaw);
    g += `<path d="M${f(xb - 1.2)} -.6 Q${f(xb)} -1.8 ${f(xb + 1.2)} -.6" fill="none" stroke="${OUT}" stroke-width="${f(lw * .8)}" stroke-linecap="round"/>`;
    front.push(g);
  }
  if (o.acc === 'headphones') {
    const R = ramp('#7ef0c4'), RB = ramp('#5c4152');
    const band = `M-16.4 2 C-17 -24 17 -24 16.4 2`;
    front.push(tube(ctx, band, 3, RB, {L, ow: lw * .8}));
    for (const sx of [-1, 1]) {
      const a = sx * Math.PI / 2 + yaw, x = 15.6 * Math.sin(a), near = Math.cos(a) > -.05;
      const cw = 4 + 4 * Math.abs(Math.cos(a));
      const cup = blob(ctx, rrect(x - cw / 2, -5.5, cw, 12, Math.min(3, cw / 2)), R, 9, {L, ow: lw}).svg;
      (near ? front : back).push(cup);
    }
  }
  return {back: back.join(''), front: front.join('')};
}

// ============================================================ flavours and wardrobe (data)
const FLAV = {
  egg:     {name: 'Classic egg', body: '#ffc95c', blush: '#ff7d6b', over: {mid: '#f7ae4a', core: '#ea8a3a', rim: '#f39a52', light: '#ffdd8a', spec: '#fff7dc'}},
  spinach: {name: 'Spinach',     body: '#9fd872', blush: '#ff7d6b', over: {mid: '#82c25c', core: '#5f9e48', rim: '#77a85a', light: '#c4ec95'}},
  ink:     {name: 'Squid ink',   body: '#77707f', blush: '#ff8fa3', over: {mid: '#635c6d', core: '#4b4456', rim: '#5e5068', light: '#958ea0', spec: '#d9d3e2'}},
  tomato:  {name: 'Tomato',      body: '#ff8d6e', blush: '#d93a3a', over: {mid: '#f2724f', core: '#d9523d', rim: '#e5604c', light: '#ffb196'}},
  wheat:   {name: 'Whole wheat', body: '#ddab74', blush: '#ff7d6b', over: {mid: '#cb945f', core: '#ad7347', rim: '#bd8155', light: '#eecb9a'}},
};
const skinRamp = fl => ramp(fl.body, {over: fl.over});

// tops: a body ribbon on the spine (half-width added to the torso's), a sleeve ribbon on each arm, optional extras.
const TOPS = {
  tee:    {t0: -.02, t1: .8, body: [[0, 2.4], [.8, 3.6]], neck: 'crew', sleeve: {t1: .3, hw: [[0, 3.4], [.3, 2.8]], hem: 3}, hem: 'arc'},  // the sleeve hugs the arm, soft hem band
  hoodie: {t0: -.04, t1: .93, body: [[0, 5.4], [.45, 7.2], [.84, 7], [.93, 4.6]], neck: 'hood', rib: .08, sleeve: {t1: .9, hw: [[0, 5], [.55, 5.6], [.8, 5], [.9, 3.8]], rib: .1}, pocket: true, strings: true, hood: true},
  knit:   {t0: -.16, t1: .86, body: [[-.16, 1.4], [0, 2.8], [.86, 3]], neck: 'roll', rib: .07, sleeve: {t1: .86, hw: [[0, 3], [.86, 3]], rib: .09}, stripes: [.22, .37, .52, .67]},
  rain:   {t0: -.06, t1: 1.22, body: [[0, 3.6], [.35, 5], [1.22, 17]], neck: 'collar', sleeve: {t1: .84, hw: [[0, 5.4], [.84, 7.4]]}, buttons: [.2, .45, .7, .95], hem: 'arc'},
};
const BOTTOMS = {
  shorts:   {seat: [.74, 1.04], leg: {t1: .44, hw: [[0, 4.6], [.44, 7]]}},
  trousers: {seat: [.74, 1.04], leg: {t1: .88, hw: [[0, 4], [.88, 4.6]]}, turnup: true},
  overalls: {seat: [.74, 1.04], leg: {t1: .88, hw: [[0, 4.4], [.88, 5.2]]}, turnup: true, bib: true},
};
const OUTFITS = {
  plain:  {name: 'Plain', skin: 'egg', hair: {style: 'none'}, top: null, bottom: null, shoes: {kind: 'sneaker', colour: '#ff6f61'}},
  desk:   {name: 'Desk default', skin: 'egg', hair: {style: 'curl'}, top: {style: 'tee', colour: '#7ef0c4', print: '#fff2e0'}, bottom: {style: 'trousers', colour: '#4d6ea8'}, shoes: {kind: 'sneaker', colour: '#ff6f61'}},
  hoodie: {name: 'Hoodie season', skin: 'spinach', hair: {style: 'beanie', colour: '#ff6f61'}, top: {style: 'hoodie', colour: '#c792ea'}, bottom: {style: 'shorts', colour: '#4a3a52'}, shoes: {kind: 'sneaker', colour: '#fff2e0'}},
  knit:   {name: "Chef's special", skin: 'ink', hair: {style: 'chef'}, acc: 'glasses', top: {style: 'knit', colour: '#fff2e0', stripe: '#ff6f61'}, bottom: {style: 'trousers', colour: '#9a6440'}, shoes: {kind: 'sneaker', colour: '#ffc95c'}},
  rain:   {name: 'Puddle weather', skin: 'tomato', hair: {style: 'none'}, top: {style: 'rain', colour: '#ffd54a'}, bottom: null, shoes: {kind: 'boot', colour: '#3d6b8f'}},
  dungas: {name: 'Weekend', skin: 'wheat', hair: {style: 'curl', colour: '#ddab74'}, top: {style: 'tee', colour: '#ff6f61'}, bottom: {style: 'overalls', colour: '#4d6ea8'}, shoes: {kind: 'sneaker', colour: '#fff2e0'}},
};

// ============================================================ poses (data). Canvas 200 x 250, ground at y = 240, light top left.
// The poses live in poses/*.js and register with addPoses(). POSE DATA SCHEMA (every field optional unless marked):
//  spine*   [[x,y], ...] 3-5 joints, neck first, pelvis last. Catmull-Rom through them; C and S curves are fine.
//  head*    [x,y] head centre (radius 25).        tilt  deg, head roll (+ = clockwise on screen).
//  turn     -1..1 body/face yaw (+ = faces screen right).  pitch  nod, + = looks down (~ -.3..+.5).
//  bodyW    torso width factor (1 = normal; .9 stretched, 1.1 squashed). Scales torso, garments, hip and shoulder spacing.
//  pelvis   {tilt: deg (absolute on screen, + = the screen-right hip drops), w: half hip spacing px (7.5), drop: px from
//           the last spine point down to the hip line (6)}. Hips, the seat of the bottoms and long hems follow it.
//           Omitted = old behaviour: pelvis square to the spine's end.
//  shoulders {tilt: deg (absolute, + = screen-right shoulder lower; omitted = square to the spine), t: where on the
//           spine 0..1 (.2), w: half shoulder spacing px (13.5)}. Used by arms that omit s.
//  arms*    [arm(...)], each {side 'L'|'R' (screen side as authored), s shoulder [x,y] (omit = from shoulders),
//           e elbow, h wrist, z depth (<30 behind the torso, 30-40 in front of it, >40 in front of the head),
//           drop px (+ = this shoulder lower, - = shrugged; works with or without s),
//           hand: a shape name from hands.js (relax open jazz flat stop wave fist point thumbsUp two pinch hook grip cup
//           claw limp tap shush rest visor pull stretch) or {shape, c, s, t} to override its curls / spread / thumb,
//           view 'back'|'palm' (which side of the hand faces us), turn deg (rolls the hand about its fingers, 90 = edge-on;
//           - brings the thumb edge towards us), pitch deg (+ = fingers towards the viewer),
//           rot deg (hand direction, 0 = fingers to screen right), flip ±1 (thumb side), size,
//           handZ (depth of the hand alone: an arm behind the body with its hand in front of it),
//           watch (true or 0..1 along the arm), cast (false = no cast shadow), cap (true/false: draw the sleeve's shoulder
//           cap over the torso; default true for 10 <= z < 30), squash (0..1, older: squeezes the hand's width; prefer turn),
//           cuff (0..1: how far the cuff bends with the forearm instead of the hand; .75, grips .3),
//           pocket (true or deg: no glove, the forearm ends in a pocket mouth through h, turned by deg (18)),
//           grip: the wrist is solved from the target and h is ignored:
//             {arm: 'L'|'R', t: 0..1 along that arm (.4), slide px along it, reach hand-space x of the limb's centreline (14),
//              lean deg, thumb 1 = towards the held arm's hand (default towards its shoulder), split depth}: the hand lies
//              over the front of the limb, back of the hand to us; its fingers end on the far edge and go behind, the
//              thumb goes behind on the near side, and the limb gets two squeeze creases either side.
//             {hand: 'L'|'R', at: px along the target's fingers (21), ang deg tilt towards its fingertips (12), k [x,y]:
//              hand-space point laid on that spot ([12.5, 0]), thumb, split}: the hand lies across the other glove's
//              fingers from the near side; fingertips and thumb go behind them.
//             {tap: 'L'|'R', t: 0..1 along that arm (.86), off [x,y]}: the index fingertip is laid on that point (rot,
//              flip and hand come from the data).
//           Helper: arm(side, s|null, e, h, {...}).
//  legs*    [leg(...)], each {side 'L'|'R', hip [x,y] (omit = from pelvis), knee [x,y], foot [x,y] = ANKLE,
//           dir ±1 (toe points screen right +1 / left -1), z depth (20/21 default; >30 = in front of the torso),
//           ang deg foot pitch (+ = heel up / on the toes, - = toe up / heel down; pivots at the ankle),
//           snap true = move the ankle vertically so the lowest point of the sole sits exactly on the ground,
//           ground true/false = force the contact shadow on/off (default: on when the sole touches y = 240)}.
//           A flat planted foot has its ankle at y = 233. Helpers: leg(side, knee, foot, {...}); legs(dx) = the old pair.
//  face     an expression name ('panic'), or {expr: 'panic', look: [x, y], ...param overrides}, or {mix: [a, b, t], look}
//           (see EXPRESSIONS above; look is a gaze target in face units).   acc  'headphones' | 'glasses' (overrides the outfit).
//  cast     true: every arm casts a shadow.   recv  extra shadow receivers: 'L'|'R' (arms), 'legL'|'legR'.
//  chair    [x,y] seat top centre.  window [x,y].  props [{t: spark|sweat|lines|arc|q, p, pts, s, r, c, arrow, back}].
const SPINE0 = [[100, 64], [99, 104], [101, 160]];
const arm = (side, s, e, h, o = {}) => ({side, ...(s ? {s} : {}), e, h, z: side === 'L' ? 12 : 13, ...o});
const leg = (side, knee, foot, o = {}) => ({side, knee, foot, dir: side === 'L' ? -1 : 1, z: side === 'L' ? 20 : 21, ...o});
const legs = (dx = 0, o = {}) => [
  {side: 'L', hip: [93 + dx, 166], knee: [91 + dx, 200], foot: [88 + dx, 233], dir: -1, z: 20},
  {side: 'R', hip: [108 + dx, 166], knee: [110 + dx, 200], foot: [113 + dx, 233], dir: 1, z: 21}];
const P = {};
function addPoses(o) { Object.assign(P, o); return P; }

// the bust for 48 px and the 24 / 16 tray icon use their own simplified drawings below

// ============================================================ mirroring: flip the joints, keep the light
function mirror(p) {
  const mx = q => [W - q[0], q[1]];
  const r = JSON.parse(JSON.stringify(p));
  r.spine = p.spine.map(mx); r.head = mx(p.head); r.tilt = -(p.tilt || 0); r.turn = -(p.turn || 0);
  if (p.chair) r.chair = mx(p.chair); if (p.window) r.window = [W - p.window[0] - 54, p.window[1]];
  r.mirrored = !p.mirrored;
  const sw = s => s === 'L' ? 'R' : 'L';
  // tilts are absolute screen rotations: a mirror negates them. Foot pitch (ang) is relative to the toe, so it stays.
  if (p.pelvis) r.pelvis = {...p.pelvis, tilt: p.pelvis.tilt === undefined ? undefined : -p.pelvis.tilt};
  if (p.shoulders) r.shoulders = {...p.shoulders, tilt: p.shoulders.tilt === undefined ? undefined : -p.shoulders.tilt};
  r.arms = p.arms.map(a => ({...a, side: sw(a.side), s: a.s ? mx(a.s) : undefined, e: mx(a.e), h: mx(a.h),
    rot: a.rot === undefined ? undefined : 180 - a.rot, flip: a.flip === undefined ? undefined : -a.flip,
    grip: a.grip ? {...a.grip, ...(a.grip.arm ? {arm: sw(a.grip.arm)} : {}), ...(a.grip.hand ? {hand: sw(a.grip.hand)} : {}), ...(a.grip.tap ? {tap: sw(a.grip.tap)} : {}), ...(a.grip.off ? {off: [-a.grip.off[0], a.grip.off[1]]} : {})} : undefined}));
  r.legs = (p.legs || []).map(l => ({...l, side: sw(l.side), hip: l.hip ? mx(l.hip) : undefined, knee: mx(l.knee), foot: mx(l.foot), dir: -(l.dir || (l.side === 'L' ? -1 : 1))}));
  if (p.recv) r.recv = p.recv.map(s => s.replace(/[LR]$/, sw));
  // the face is mirrored when it is drawn (flipExpr): sides, gaze, mouth offset and marks
  r.props = (p.props || []).map(q => ({...q, p: q.p ? mx(q.p) : undefined, pts: q.pts ? q.pts.map(mx) : undefined, r: q.r ? -q.r : q.r}));
  return r;
}

// ============================================================ props
function sweat(p, s, r) {
  return `<g transform="translate(${pt(p)}) rotate(${f(r || 0)}) scale(${f(s || 1)})"><path d="M0 -5 C2.5 -1.5 3.4 .6 3.4 2 A3.4 3.4 0 0 1 -3.4 2 C-3.4 .6 -2.5 -1.5 0 -5Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width=".9"/><path d="M1.6 .4 A2 2 0 0 1 .8 3.6" fill="none" stroke="#4f9fd0" stroke-width="1" stroke-linecap="round"/><ellipse cx="-1.1" cy="1.4" rx=".8" ry="1.2" fill="#fff"/></g>`;
}
const sparkle = (p, s = 1, c = '#fff4cf') => `<path transform="translate(${pt(p)}) scale(${f(s)})" d="M0 -6 Q.8 -.8 6 0 Q.8 .8 0 6 Q-.8 .8 -6 0 Q-.8 -.8 0 -6Z" fill="${c}"/>`;
function prop(ctx, q) {
  switch (q.t) {
    case 'sweat': return sweat(q.p, q.s, q.r);
    case 'spark': return sparkle(q.p, q.s, q.c);
    case 'lines': return `<path d="${smooth(q.pts.length === 2 ? [q.pts[0], lerp(q.pts[0], q.pts[1], .5), q.pts[1]] : q.pts)}" fill="none" stroke="${q.c || '#d4b3bf'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`;
    case 'arc': {
      const d = smooth(q.pts), e = q.pts[q.pts.length - 1], dir = nrm(sub(e, q.pts[q.pts.length - 2])), nn = [-dir[1], dir[0]];
      const a1 = add(sub(e, mul(dir, 6)), mul(nn, 4.4)), a2 = sub(sub(e, mul(dir, 6)), mul(nn, 4.4));
      return `<g fill="none" stroke="${q.c || '#7ef0c4'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${q.arrow ? `<path d="M${pt(a1)} L${pt(e)} L${pt(a2)}"/>` : ''}</g>`;
    }
    case 'q': {
      const x = q.p[0], y = q.p[1], d = `M${x - 9} ${y} C${x - 9} ${y - 14} ${x + 11} ${y - 14} ${x + 10} ${y} C${x + 9} ${y + 8} ${x} ${y + 7} ${x} ${y + 16}`;
      return tube(ctx, d, 6, ramp('#ffc95c', {over: FLAV.egg.over}), {ow: 2.2}) + sphere([x, y + 26], 3.6, ramp('#ffc95c', {over: FLAV.egg.over}), 2.2);
    }
  }
  return '';
}
function chair(ctx, c, mirrored) {
  // a wooden chair seen three-quarters: seat, back, legs. c = middle of the seat's top
  const R = ramp('#c98a5a'), RD = ramp('#9a5f3a'), s = mirrored ? -1 : 1, x = c[0], y = c[1];
  const L = mirrored ? [-LIGHT[0], LIGHT[1]] : LIGHT;
  const X = v => x + s * v;
  let back = '', front = '';
  const leg = (a, b) => tube(ctx, `M${f(X(a))} ${y + 6} L${f(X(b))} ${GROUND - 2}`, 6, RD, {ow: 2.6});
  back += leg(-30, -32) + leg(16, 18);
  back += tube(ctx, `M${f(X(-30))} ${y + 2} L${f(X(-33))} ${y - 78}`, 6.5, RD, {ow: 2.6});
  back += blob(ctx, `M${f(X(-38))} ${y - 82} Q${f(X(-30))} ${y - 86} ${f(X(-24))} ${y - 82} L${f(X(-26))} ${y - 44} Q${f(X(-32))} ${y - 41} ${f(X(-38))} ${y - 44}Z`, R, 14, {ow: 2.6}).svg;
  front += leg(-22, -24) + leg(26, 28);
  front += blob(ctx, `M${f(X(-36))} ${y} L${f(X(32))} ${y} Q${f(X(36))} ${y} ${f(X(36))} ${y + 4} L${f(X(36))} ${y + 8} L${f(X(-36))} ${y + 8} Q${f(X(-40))} ${y + 8} ${f(X(-40))} ${y + 4} Q${f(X(-40))} ${y} ${f(X(-36))} ${y}Z`, R, 10, {ow: 2.6, dir: [0, -1]}).svg;
  return {back, front};
}
function windowProp(ctx, p) {
  const x = p[0], y = p[1], w = 54, h = 62, frame = ramp('#fff2e0');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#8fd6ff" stroke="${OUT}" stroke-width="2.8"/>` +
    `<path d="M${x} ${y + h * .62} Q${x + 20} ${y + h * .5} ${x + w} ${y + h * .58} L${x + w} ${y + h} L${x} ${y + h}Z" fill="#b8e6c8"/>` +
    `<circle cx="${x + w - 15}" cy="${y + 16}" r="7" fill="#ffc95c"/>` +
    `<path d="M${x + 8} ${y + 34} q3 -3 6 0 q3 -3 6 0" fill="none" stroke="#2a3a52" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M${x + w / 2} ${y} L${x + w / 2} ${y + h} M${x} ${y + h / 2} L${x + w} ${y + h / 2}" stroke="${frame.base}" stroke-width="3.4"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="none" stroke="${OUT}" stroke-width="2.8"/>` +
    `<rect x="${x - 5}" y="${y + h}" width="${w + 10}" height="6" rx="3" fill="${frame.base}" stroke="${OUT}" stroke-width="2.6"/>`;
}

// ============================================================ render
const DIM = {R: 25, W: 36, armW: 10.5, legW: 13, ow: 2.7, glove: 1.16};
let SERIAL = 0;
// sole of the shoe in foot space: a line from heel to toe with round ends of this radius; a flat planted sole bottoms out at y = 240.8
const SOLE = [[-9.5, 5.6], [12.5, 5.6]], SOLE_R = 1.8, SOLE_FLOOR = GROUND + .8;
function soleLow(foot, dir, fs, ang) {
  const q = SOLE.map(c => { const r = rotv(c, ang); return [foot[0] + r[0] * dir * fs, foot[1] + r[1] * fs + SOLE_R * fs]; });
  return q[0][1] >= q[1][1] ? q[0] : q[1];
}
// the darker version of a colour for a cast shadow on it: the material's own shade, pushed toward the plum bounce
const SHADE = {};
// mixing toward a muted plum grey darkens and desaturates at once: cream goes warm grey-cream, egg skin goes toward its core
const SHADE_INK = '#5a4858', SHADE_K = .24;
function shadeOf(hex) {
  if (SHADE[hex]) return SHADE[hex];
  return (SHADE[hex] = mix(hex, SHADE_INK, SHADE_K));
}
const shadeSvg = svg => svg.replace(/(fill|stroke|stop-color)="#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})"/g, (m, k, c) => {
  const hex = '#' + (c.length === 3 ? c.split('').map(x => x + x).join('') : c).toLowerCase();
  return hex === OUT ? m : `${k}="${shadeOf(hex)}"`;
});
// a mask that fades a part out inside a circle (a limb's root growing out of the body)
function rootFade(ctx, c, r) {
  const fade = ctx.raw(i => `<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}"><stop offset=".55" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>`);
  return ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}" fill="url(#${fade})"/></mask>`);
}
// the opposite: keep a part only near a point (a sleeve's shoulder cap laid over the torso)
function nearFade(ctx, c, r0, r1) {
  const g = ctx.raw(i => `<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r1)}"><stop offset="${f(r0 / r1 * 100) / 100}" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>`);
  return ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r1)}" fill="url(#${g})"/></mask>`);
}
function render(poseIn, outfitIn, opts = {}) {
  let p = typeof poseIn === 'string' ? P[poseIn] : poseIn;
  if (!p) throw new Error('no pose ' + poseIn);
  if (opts.side === 'R') p = mirror(p);
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn;
  const fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  fl.lid = fl.body;
  const ctx = Ctx(opts.idp || ('n' + (SERIAL++).toString(36) + '_'), DIM.ow);
  const D = DIM, ow = ctx.ow;
  const top = o.top && TOPS[o.top.style] ? {...TOPS[o.top.style], ...o.top} : null;
  const bot = o.bottom && BOTTOMS[o.bottom.style] ? {...BOTTOMS[o.bottom.style], ...o.bottom} : null;
  const E = faceOf(opts.expr !== undefined ? opts.expr : p.face, !!p.mirrored, opts.look);
  const blink = opts.blink === true ? 1 : +opts.blink || 0;
  const acc = p.acc || o.acc;
  const parts = [];   // {z, svg, sil?, cast?, recv?, key}
  const spine = curve(p.spine);
  const yaw = (p.turn || 0) * .75, pitch = p.pitch || 0;
  const TR = top ? ramp(top.colour) : null;
  const bw = p.bodyW || 1, TW = D.W * bw;
  const across = t => { const g = spine.tan(t); return [g[1], -g[0]]; };   // unit vector across the torso, towards screen right
  const recvList = p.recv || [];

  // ---------- the pelvis: hips on a line through the spine's end, tilted by the pose (or square to the spine)
  const pv = p.pelvis || {}, tilted = pv.tilt !== undefined && pv.tilt !== null;
  const pEnd = spine.at(1), pAng = tilted ? pv.tilt : acrossAng(spine, 1);
  const pa = rotv([1, 0], pAng), pd = [-pa[1], pa[0]];
  const hipAt = side => add(add(pEnd, mul(pa, (side === 'L' ? -1 : 1) * (pv.w || 7.5) * bw)), mul(pd, pv.drop === undefined ? 6 : pv.drop));
  // a garment edge at spine t takes this much of the pelvis tilt (seat and long hems all of it, a tee hem some)
  const hemAng = (t, k) => tilted ? acrossAng(spine, t) + angDiff(pAng, acrossAng(spine, t)) * k : undefined;

  // ---------- the shoulders: a line across the spine at t, square to it unless the pose tilts it
  const sh = p.shoulders || {}, sT = sh.t === undefined ? .2 : sh.t;
  const sAng = sh.tilt !== undefined && sh.tilt !== null ? sh.tilt : acrossAng(spine, sT);
  const sa = rotv([1, 0], sAng), sd = [-sa[1], sa[0]], sW = (sh.w || 13.5) * bw;
  const shoulderAt = a => { const b = a.s || add(spine.at(sT), mul(sa, (a.side === 'L' ? -1 : 1) * sW)); return a.drop ? add(b, mul(sd, a.drop)) : b; };

  const capOf = a => a.cap !== undefined ? a.cap : (a.z >= 10 && a.z < 30);
  // arm geometry first: the torso needs it for the sleeves' shoulder caps
  // a glove's frame: hand rotation, thumb side, size and how far the cuff bends with the forearm
  const deg = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
  const gloveFrame = (a, C) => {
    const fa = deg(C.tan(1)), rot = a.rot !== undefined ? a.rot : fa;
    return {rot, flip: a.flip !== undefined ? a.flip : (a.side === 'L' ? 1 : -1), sc: D.glove * (a.size || 1) * (opts.lod === 'small' ? 1.16 : 1), dlt: clamp(angDiff(fa, rot), -80, 80) * (a.cuff !== undefined ? a.cuff : a.grip ? .3 : .75)};
  };
  // outer radius of a limb at t, sleeve included (no outline)
  const limbR = t => D.armW / 2 + (top && top.sleeve && t <= top.sleeve.t1 + .01 ? prof(top.sleeve.hw)(t) : 0);
  const ARMS = p.arms.map(a => ({a: {...a}, s: shoulderAt(a)}));
  for (const A of ARMS) if (!A.a.grip) A.C = curve([A.s, A.a.e, A.a.h]);
  // grip arms are solved after the arm or hand they hold: the wrist is placed from the target, not from the data
  for (const A of ARMS) {
    const a = A.a, g = a.grip, T = g && ARMS.find(x => x !== A && x.C && x.a.side === (g.arm || g.hand || g.tap));
    if (!T) { A.C = curve([A.s, a.e, a.h]); continue; }
    const sc = D.glove * (a.size || 1) * (opts.lod === 'small' ? 1.16 : 1);
    if (g.tap) {
      // a fingertip laid on a point of the other arm (its watch): rot / flip / hand come from the data, the wrist is solved
      const P0 = add(T.C.at(g.t === undefined ? .86 : g.t), g.off || [0, 0]), K = Hands.skeleton(Hands.resolve(a)).fingers[0].J[3].p;
      const fl = a.flip !== undefined ? a.flip : 1;
      a.h = sub(P0, rotv([(K[0] + 2.2) * sc, K[1] * sc * fl], a.rot || 0));
      A.C = curve([A.s, a.e, a.h]);
      continue;
    }
    if (g.arm) {
      // wrap round a limb: the hand comes in square to the limb from the elbow's side and lies over the front of it, back
      // of the hand to us. The limb runs under the knuckles; the fingers bend over its far edge and go behind it, the
      // thumb goes behind on the near side. Forms deeper than the split are drawn behind the limb.
      const t = g.t === undefined ? .4 : g.t, c = T.C.at(t), u = T.C.tan(t), rs = limbR(t);
      let n = [-u[1], u[0]]; if (dot(sub(a.e, c), n) < 0) n = mul(n, -1);
      const lean = g.lean || 0, fd = rotv(mul(n, -1), lean);              // finger direction across the limb
      const reach = g.reach === undefined ? 14 : g.reach;                // hand-space x of the limb's centreline
      const Wp = add(add(c, mul(fd, -reach * sc)), mul(u, g.slide || 0));
      const thumb = mul(u, g.thumb === 1 ? 1 : -1);                        // default: thumb towards the held arm's shoulder
      const rot = deg(fd), tv = rotv([0, -1], rot);
      Object.assign(a, {h: Wp, rot, flip: dot(tv, thumb) >= 0 ? 1 : -1, hand: a.hand || 'grip', cuff: a.cuff === undefined ? .8 : a.cuff});
      if (a.z >= T.a.z) a.z = T.a.z - .5;
      A.g = {kind: 'arm', T, split: g.split === undefined ? -4.4 : g.split, c, u, n, rs, sc};
    } else {
      // hold the other glove's fingers: the hand lies across them from the near side, back of the hand to us, knuckles
      // over the held fingers; its fingers bend round their palm side and its thumb round their back, both behind them.
      const tf = gloveFrame(T.a, T.C), fd = rotv([1, 0], tf.rot), Tp = add(T.a.h, mul(fd, (g.at === undefined ? 21 : g.at) * tf.sc));
      let ps = [-fd[1], fd[0]]; if (dot(ps, T.C.tan(1)) < 0) ps = mul(ps, -1); if (g.from === -1) ps = mul(ps, -1);
      const ang = (g.ang === undefined ? 12 : g.ang) * Math.PI / 180, dir = add(mul(ps, Math.cos(ang)), mul(fd, Math.sin(ang)));
      const rot = deg(dir), flip = dot(rotv([0, -1], rot), mul(fd, g.thumb === 1 ? 1 : -1)) >= 0 ? 1 : -1;
      const K = g.k || [12.5, 0], MK = rotv([K[0] * sc, K[1] * sc * flip], rot);
      Object.assign(a, {h: sub(Tp, MK), rot, flip, hand: a.hand || 'grip'});
      if (a.z <= T.a.z) a.z = T.a.z + 1;
      A.g = {kind: 'hand', T, split: g.split === undefined ? -4.4 : g.split};
    }
    A.C = curve([A.s, a.e, a.h]);
    T.held = A;
  }
  // a flared sleeve (wider at the cuff, the raincoat) on a raised arm falls back towards the shoulder: the flare closes and
  // the cuff slides down the arm, so an overhead arm doesn't carry a wide wedge of coat up past the head
  const sleeveFall = C => {
    const hwt = top.sleeve.hw, flare = hwt[hwt.length - 1][1] - hwt[0][1];
    return flare > 1 ? clamp((C.at(0)[1] - C.at(1)[1] - 8) / 30) : 0;
  };
  const sleeveT1 = C => top.sleeve.t1 - .16 * sleeveFall(C);
  const sleeveHW = C => { const hw = prof(top.sleeve.hw), k = sleeveFall(C), h0 = top.sleeve.hw[0][1]; return t => D.armW / 2 + hw(t) + (h0 - hw(t)) * k * .8; };
  const sleeveShape = (C, start) => ribbon(C, -.02, sleeveT1(C), sleeveHW(C), {end: 'arc', endBulge: 2.2, start: start || 'flat', steps: 14});
  const sleeveSvg = (C, start) => {
    const sv = {...top.sleeve, t1: sleeveT1(C)}, lw = sleeveHW(C), dirL = sideLight(C, .3);
    let inner = '';
    if (top.stripes) for (const t of [.3, .55]) inner += blob(ctx, ribbon(C, t, t + .1, lw, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 1.6}), ramp(top.stripe), D.armW + 9, {dir: dirL, noLine: true}).svg;
    if (sv.hem) { const th = sv.hem / C.total; inner += blob(ctx, ribbon(C, sv.t1 - th, sv.t1 + .002, t => lw(t) + 1, {start: 'arc', startBulge: 1.2, end: 'arc', endBulge: 2.2}), ramp(mix(top.colour, '#3a1530', .1)), D.armW + 9, {dir: dirL, noLine: true}).svg; }
    const b = blob(ctx, sleeveShape(C, start), TR, D.armW + 9, {dir: dirL, inner});
    let s = b.svg;
    if (sv.rib) s += blob(ctx, ribbon(C, sv.t1 - sv.rib, sv.t1, t => lw(t) - .4, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 2}), ramp(mix(top.colour, '#3a1530', .12)), D.armW + 8, {dir: dirL}).svg;
    return {svg: s, clip: b.clip};
  };

  // ---------- torso: skin tube, then the bottom's seat, then the top
  // with a bottom on, the skin tube stops early so its round end cap stays inside the seat instead of poking out between the legs
  const torsoD = bot ? spine.part(0, 1 + 3 / spine.total - (TW / 2 + ow) / spine.total, 14) : spine.d;
  let tsvg = tube(ctx, torsoD, TW, SK, {spec: spine.part(.1, .22, 5)});
  let tsil = `<use xlink:href="#${ctx.def(torsoD)}" fill="none" stroke-width="${f(TW + 2 * ow)}" stroke-linecap="round"/>`;
  const sideL = sideLight(spine, .5);
  if (bot) {
    const hw = prof(TW / 2 + 2.2);
    const d = ribbon(spine, bot.seat[0], bot.seat[1], hw, {start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 5, startAng: hemAng(bot.seat[0], 1), endAng: hemAng(1, 1), steps: 16});
    const R = ramp(bot.colour);
    tsvg += blob(ctx, d, R, TW + 4, {dir: sideL}).svg;
    tsil += `<path d="${d}" stroke-width="${f(2 * ow)}"/>`;
  }
  if (top) {
    const hw = t => TW / 2 + prof(top.body)(t) * bw;
    const hk = clamp((top.t1 - .6) / .4), eAng = hemAng(Math.min(top.t1, 1), hk);
    // the neckline is anchored to the head, not to the spine's first segment: its edge runs square to the line from the
    // head's centre, so a tilted neck does not lift one corner of the garment up beside the chin
    const hv = nrm(sub(spine.at(top.t0), p.head)), nAng = Math.atan2(-hv[0], hv[1]) * 180 / Math.PI;
    let d = ribbon(spine, top.t0, top.t1, hw, {start: top.neck === 'crew' || top.neck === 'collar' ? 'arc' : 'flat', startBulge: top.neck === 'crew' ? 4 : 2, end: 'arc', endBulge: top.style === 'rain' ? 5 : 3.2, startAng: nAng, endAng: eAng, steps: 18});
    // sloped shoulders: for each capped arm, a rounded fill from the torso side below the neck out to the sleeve's cap,
    // added to the top's own path (a union), so the outline runs neck -> shoulder -> sleeve with no square corner
    if (top.sleeve) for (const {a, s} of ARMS) {
      if (!capOf(a)) continue;
      const g = spine.tan(sT), out = mul(sa, a.side === 'L' ? -1 : 1), sw = D.armW / 2 + prof(top.sleeve.hw)(0);
      const sx = a.side === 'L' ? -1 : 1, edge = t => add(spine.at(t), mul(across(t), sx * hw(t)));
      const tA = Math.max(top.t0 + .03, sT - 19 / spine.total), P1 = sub(edge(tA), mul(across(tA), sx * 1.5));
      // the shoulder tip: a little outside the torso at shoulder height (inside the cap when the arm is out)
      const P2 = add(add(edge(sT), mul(out, top.shoulder || 5.5)), mul(g, -1)), c = add(edge((tA + sT) / 2), add(mul(out, 4), mul(g, -2)));
      void sw;
      // wind it the same way as the ribbon (negative shoelace area on screen), or the union becomes a hole
      let poly = [P1, c, P2, s, spine.at(sT), spine.at(tA)];
      const area = poly.reduce((acc, q, i) => { const r = poly[(i + 1) % poly.length]; return acc + q[0] * r[1] - r[0] * q[1]; }, 0);
      if (area > 0) poly = [poly[5], poly[4], poly[3], poly[2], poly[1], poly[0]];
      const [p0, p1, p2, p3, p4, p5] = poly;
      d += area > 0 ? `M${pt(p0)} L${pt(p1)} L${pt(p2)} L${pt(p3)} Q${pt(p4)} ${pt(p5)}Z` : `M${pt(p0)} Q${pt(p1)} ${pt(p2)} L${pt(p3)} L${pt(p4)} L${pt(p5)}Z`;
    }
    let inner = '';
    if (top.stripes) {
      const SR = ramp(top.stripe), sl = sideLight(spine, .45);
      // each stripe is a ribbon on the same spine and is shaded with the same slide, so the shade lines up across stripes
      for (const t of top.stripes) inner += blob(ctx, ribbon(spine, t, t + .07, hw, {start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 2.6}), SR, TW + 6, {dir: sl, noLine: true}).svg;
    }
    if (top.print) { const c = add(spine.at(.3), mul(across(.3), yaw * 12)); inner += `<g transform="translate(${pt(c)}) rotate(${f(acrossAng(spine, .3))}) scale(${f(Math.cos(yaw))} 1)"><circle r="5.2" fill="${top.print}"/><circle r="2.2" fill="${top.colour}"/><path d="M-3 -3.6 A5.2 5.2 0 0 1 3.2 -3.4" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/></g>`; }
    // nothing of the garment's body goes past the neck towards or around the head: keep the half-plane on the chest side
    // of a line square to the head-to-chest direction through the head-neck junction (just inside the head's rim), and ink
    // the cut. Upright poses start their tops about there anyway; a bent spine no longer carries a shoulder up the head.
    const nv = nrm(sub(spine.at(Math.max(top.t0, 0) + .08), p.head)), N = add(p.head, mul(nv, D.R - 1.5)), nx = [-nv[1], nv[0]], B = 200;
    const nclip = ctx.clip(ctx.def('M' + [add(N, mul(nx, B)), add(add(N, mul(nx, B)), mul(nv, B)), add(sub(N, mul(nx, B)), mul(nv, B)), sub(N, mul(nx, B))].map(pt).join('L') + 'Z'));
    const tb = blob(ctx, d, TR, TW + 8, {dir: sideL, inner});
    tsvg += `<g clip-path="url(#${nclip})">${tb.svg}<path d="M${pt(sub(N, mul(nx, 40)))} L${pt(add(N, mul(nx, 40)))}" clip-path="url(#${tb.clip})" stroke="${OUT}" stroke-width="${f(2 * ow)}"/></g>`;
    tsil += `<g clip-path="url(#${nclip})"><path d="${d}" stroke-width="${f(2 * ow)}"/></g>`;
    if (top.rib) { // ribbed hem
      const R2 = ramp(mix(top.colour, '#3a1530', .12)), t1 = top.t1, tm = t1 - top.rib / 2;
      const rd = ribbon(spine, t1 - top.rib, t1, t => hw(t) - .6, {start: 'arc', startBulge: 3, end: 'arc', endBulge: 3.2, startAng: hemAng(t1 - top.rib, hk), endAng: eAng});
      const ga = spine.tan(tm), ac = across(tm), tk = eAng === undefined ? 0 : Math.tan(angDiff(eAng, acrossAng(spine, tm)) * Math.PI / 180);
      const ribs = Array.from({length: 7}, (_, i) => { const u = (i - 3) * 4.6 * bw + yaw * 6, q = add(add(spine.at(tm), mul(ac, u)), mul(ga, u * tk)); return `<path d="M${pt(sub(q, mul(ga, 3)))} L${pt(add(q, mul(ga, 4)))}" stroke="${R2.core}" stroke-width=".9" opacity=".6"/>`; }).join('');
      tsvg += blob(ctx, rd, R2, TW + 8, {dir: sideL, inner: ribs}).svg;
    }
    // collars sit square to the top of the spine
    if (top.neck === 'roll') {
      // just under the chin, so it shows: the first spine point that clears the head by a few px
      let tq = top.t0 + .05;
      for (let t = top.t0; t < .3; t += .01) if (len(sub(spine.at(t), p.head)) > D.R + ow + 1) { tq = t; break; }
      const q = spine.at(tq), an = acrossAng(spine, tq), R2 = ramp(top.colour), X = v => f(v * bw);
      tsvg += `<g transform="translate(${pt(q)}) rotate(${f(an)})">` + blob(ctx, `M${X(-15)} -5 Q0 -10 ${X(15)} -5 Q${X(18)} 3 ${X(14)} 7 Q0 11 ${X(-14)} 7 Q${X(-18)} 3 ${X(-15)} -5Z`, R2, 34, {L: rotv(LIGHT, -an)}).svg + '</g>';
    }
    if (top.neck === 'collar') {
      // placed by the head, not the spine: just under the chin, square to the head-to-chest direction
      const cv = nrm(sub(spine.at(Math.max(top.t0, 0) + .1), p.head)), q = add(p.head, mul(cv, D.R - 6)), an = Math.atan2(-cv[0], cv[1]) * 180 / Math.PI;
      const R2 = ramp(mix(top.colour, '#ffffff', .1)), X = v => f(v * bw);
      let c = '';
      for (const sx of [-1, 1]) c += blob(ctx, `M${f(yaw * 6)} 2 L${X(sx * 17)} -3 Q${X(sx * 18)} 8 ${X(sx * 9)} 13Z`, R2, 14, {L: rotv(LIGHT, -an)}).svg;
      tsvg += `<g transform="translate(${pt(q)}) rotate(${f(an)})">${c}</g>`;
    }
    if (top.pocket) {
      const c = add(spine.at(.68), mul(across(.68), yaw * 9)), tg = spine.tan(.68), ang = Math.atan2(tg[1], tg[0]) * 180 / Math.PI - 90, R2 = ramp(mix(top.colour, '#3a1530', .08));
      tsvg += `<g transform="translate(${pt(c)}) rotate(${f(ang)}) scale(${f(Math.max(.6, Math.cos(yaw)) * bw)} 1)">` + blob(ctx, 'M-12 -7 L12 -7 L15.5 8 Q0 10.4 -15.5 8Z', R2, 18, {L: rotv(LIGHT, -ang), ow: ow * .8}).svg + '</g>';
    }
    if (top.strings) {
      const q = spine.at(.04), ac = across(.04);
      // anchored across the neck, hanging straight down
      for (const sx of [-1, 1]) { const b = add(q, mul(ac, sx * 5 + yaw * 7)), P = (u, v) => pt(add(b, [u, v])); tsvg += tube(ctx, `M${P(0, 0)} Q${P(sx * .8, 12)} ${P(sx * .2, 22)}`, 2.4, ramp('#fff2e0'), {ow: 1.2}); }
    }
    if (top.buttons) for (const t of top.buttons) tsvg += sphere(add(spine.at(t), mul(across(t), yaw * 10)), 2.6, ramp('#3d6b8f'), 1.3);
    // sleeves: the shoulder of each side arm is covered by its sleeve's cap, laid over the torso and faded out
    // a little way down the arm (beyond that the sleeve drawn with the arm is identical), so the arm comes out of a sleeve
    // The cap is cut by an armhole seam: a line along the torso just inside its edge, so the chest stays the body's.
    if (top.sleeve) for (const {a, s, C} of ARMS) {
      if (!capOf(a)) continue;
      const g = spine.tan(sT), sx = a.side === 'L' ? -1 : 1, out = mul(sa, sx);
      // the seam passes this far in from the torso's edge, measured at the shoulder's own height
      const base = add(spine.at(sT), mul(out, TW / 2 - 4.5 + (top.body ? prof(top.body)(sT) * bw * .5 : 0)));
      const sp = add(base, mul(g, dot(sub(s, base), g)));
      const A = sub(sp, mul(g, 26)), B = add(sp, mul(g, 16)), bow = mul(out, -2.2);
      const clipD = `M${pt(A)} Q${pt(add(lerp(A, B, .5), mul(bow, 2)))} ${pt(B)} L${pt(add(B, mul(out, 40)))} L${pt(add(A, mul(out, 40)))}Z`;
      const cl = ctx.clip(ctx.def(clipD));
      const sb = sleeveSvg(C, 'round');
      const seam = `<path d="M${pt(A)} Q${pt(add(lerp(A, B, .5), mul(bow, 2)))} ${pt(B)}" fill="none" stroke="${TR.core}" stroke-width="1.1" stroke-linecap="round" clip-path="url(#${sb.clip})"/>`;
      // a long sleeve may run back behind the body (hands on hips): fade the cap out a little way down the arm
      const inner = `<g clip-path="url(#${cl})">${sb.svg}</g>`;
      // the cap is part of the torso layer: it obeys the neckline too
      tsvg += `<g clip-path="url(#${nclip})">` + (top.sleeve.t1 > .45 ? `<g mask="url(#${nearFade(ctx, s, D.armW + 11, D.armW + 17)})">${inner}</g>` : inner) + seam + '</g>';
    }
  }
  if (bot && bot.bib) {
    const R = ramp(bot.colour), x = yaw * 6, ac0 = across(.36), q0 = add(spine.at(.36), mul(ac0, x));
    const bib = ribbon(spine, .36, .78, t => (12 + 3 * (t - .36) / .42) * bw, {start: 'flat', end: 'flat', steps: 12});
    const an = acrossAng(spine, .36);
    tsvg += `<g transform="translate(${f(x * ac0[0])} ${f(x * ac0[1])})">` + blob(ctx, bib, R, 26, {dir: sideL, inner: `<path transform="translate(${pt(spine.at(.36))}) rotate(${f(an)})" d="M-6 8 h12 v7 q-6 3 -12 0Z" fill="none" stroke="${R.core}" stroke-width="1.1"/>`}).svg + '</g>';
    const top0 = spine.at(.02), ac2 = across(.02), g2 = spine.tan(.02);
    for (const sx of [-1, 1]) {
      const a0 = add(q0, mul(ac0, sx * 9 * bw)), a2 = sub(add(top0, mul(ac2, sx * 12 * bw + x * .5)), mul(g2, 2)), a1 = add(lerp(a0, a2, .5), mul(across(.2), sx * 3 * bw));
      tsvg += tube(ctx, `M${pt(add(a0, mul(spine.tan(.36), 1)))} Q${pt(a1)} ${pt(a2)}`, 4.4, R, {ow: ow * .8}) + sphere(add(a0, mul(spine.tan(.36), 2)), 2, ramp('#ffd54a'), 1);
    }
  }
  parts.push({z: 30, svg: tsvg, sil: tsil, recv: true, key: 'torso'});

  // ---------- legs: hip (from the pelvis unless given), knee, ankle; the shoe pitches about the ankle
  const contacts = [];
  for (const l of p.legs || []) {
    const dir = l.dir || (l.side === 'L' ? -1 : 1), fs = 1.05 + (l.z > 20 ? .04 : 0), ang = l.ang || 0;
    const hip = l.hip || hipAt(l.side);
    let foot = l.foot;
    if (l.snap) { const lo = soleLow(foot, dir, fs, ang); foot = [foot[0], foot[1] + SOLE_FLOOR - lo[1]]; }
    const lo = soleLow(foot, dir, fs, ang), touch = l.ground !== undefined ? l.ground : Math.abs(lo[1] - SOLE_FLOOR) < 2.5;
    if (touch) contacts.push(Math.abs(ang) < 5 ? {x: foot[0] + 2, rx: 12, foot} : {x: lo[0] + (lo[0] > foot[0] ? -2 : 2), rx: 7, foot});
    const C = curve([hip, l.knee, foot]);
    const v1 = nrm(sub(l.knee, hip)), v2 = nrm(sub(foot, l.knee)), bend = Math.acos(clamp(dot(v1, v2), -1, 1)) * 180 / Math.PI;
    // a straight leg is lit square to it; a bent one by the key light itself, so thigh and shin both get their shade side
    const dirL = bend > 35 ? mul(LIGHT, .85) : sideLight(C, .5), steps = bend > 25 ? 22 : 12;
    let s = tube(ctx, C.d, D.legW, SK, {});
    let sil = `<use xlink:href="#${ctx.def(C.d)}" fill="none" stroke-width="${f(D.legW + 2 * ow)}" stroke-linecap="round"/>`;
    if (bot) {
      const R = ramp(bot.colour), hw = prof(bot.leg.hw), lw = t => D.legW / 2 + hw(t);
      const ld = ribbon(C, -.06, bot.leg.t1, lw, {end: 'arc', endBulge: 2.4, steps});
      s += blob(ctx, ld, R, D.legW + 9, {dir: dirL}).svg;
      sil += `<path d="${ld}" stroke-width="${f(2 * ow)}"/>`;
      if (bot.turnup) s += blob(ctx, ribbon(C, bot.leg.t1 - .1, bot.leg.t1 + .005, t => lw(t) + .9, {start: 'arc', startBulge: 2, end: 'arc', endBulge: 2.4}), ramp(mix(bot.colour, '#ffffff', .12)), D.legW + 9, {dir: dirL}).svg;
    }
    // a leg in front of the torso grows out of the seat: fade its root
    if (l.z > 30) { const fm = rootFade(ctx, hip, D.legW + 4); s = `<g mask="url(#${fm})">${s}</g>`; sil = `<g mask="url(#${fm})">${sil}</g>`; }
    const sk = (o.shoes && o.shoes.kind) || 'sneaker', sc = (o.shoes && o.shoes.colour) || '#ff6f61';
    const footL = rotv([LIGHT[0] * dir, LIGHT[1]], -ang);
    s += `<g transform="translate(${pt(foot)}) scale(${f(dir * fs * 100) / 100} ${f(fs * 100) / 100})${ang ? ` rotate(${f(ang)})` : ''}">${shoe(ctx, sk, sc, ow / fs, footL)}</g>`;
    const key = 'leg' + l.side;
    parts.push({z: l.z, svg: s, key, sil: l.cast ? sil : null, cast: !!l.cast, recv: recvList.includes(key)});
  }

  // ---------- arms and gloves
  for (const A of ARMS) {
    const {a, C} = A;
    const front = a.z > 30;
    let s = tube(ctx, C.d, D.armW, SK, {spec: C.total > 50 ? C.part(.12, .3, 4) : null});
    let sil = `<use xlink:href="#${ctx.def(C.d)}" fill="none" stroke-width="${f(D.armW + 2 * ow)}" stroke-linecap="round"/>`;
    // a sleeved front arm starts in a rounded shoulder cap instead of fading into the chest
    const sleevedFront = front && top && top.sleeve && a.fade !== true;
    if (top && top.sleeve) {
      s += sleeveSvg(C, sleevedFront ? 'round' : 'flat').svg;
      sil += `<path d="${sleeveShape(C, sleevedFront ? 'round' : 'flat')}" stroke-width="${f(2 * ow)}"/>`;
    }
    if (a.watch) { const q = C.at(typeof a.watch === 'number' ? a.watch : .86); s += sphere(q, 5, ramp('#7ef0c4'), 2) + `<path d="M${f(q[0])} ${f(q[1] - 2.6)} L${f(q[0])} ${f(q[1])} L${f(q[0] + 2)} ${f(q[1] + 1)}" stroke="${OUT}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`; }
    // a front arm grows out of the body: fade its root inside the torso so there is no blob at the shoulder
    // (its shadow silhouette fades the same way, or the shadow would show through the faded root)
    if (front && !sleevedFront) { const fm = rootFade(ctx, C.at(0), D.armW + 6); s = `<g mask="url(#${fm})">${s}</g>`; sil = `<g mask="url(#${fm})">${sil}</g>`; }
    // a hand in a pocket: no glove; the forearm is cut at the pocket mouth (a line through h, across the forearm, turned by
    // pocket deg when pocket is a number) and the mouth is drawn over the cut
    if (a.pocket) {
      const tg = C.tan(1), ang = typeof a.pocket === 'number' ? a.pocket : 18, m = rotv([-tg[1], tg[0]], ang), BIG = 60;
      const q = [add(a.h, mul(m, BIG)), sub(a.h, mul(m, BIG))], back = mul(tg, -BIG);
      const clip = ctx.clip(ctx.def('M' + [q[0], q[1], add(q[1], back), add(q[0], back)].map(pt).join('L') + 'Z'));
      const r = (top && top.sleeve && top.sleeve.t1 > .9 ? limbR(1) : D.armW / 2) + ow + 1.6;
      const lip = (bot && bot.colour) || (top && top.colour) || null;
      const mouth = `<path d="M${pt(add(a.h, mul(m, r)))} Q${pt(add(a.h, mul(tg, 1.4)))} ${pt(sub(a.h, mul(m, r)))}" fill="none" stroke="${OUT}" stroke-width="${f(ow * .9)}" stroke-linecap="round"/>` +
        (lip ? `<path d="M${pt(add(add(a.h, mul(m, r - 1.5)), mul(tg, 1.6)))} Q${pt(add(a.h, mul(tg, 3)))} ${pt(add(sub(a.h, mul(m, r - 1.5)), mul(tg, 1.6)))}" fill="none" stroke="${ramp(lip).core}" stroke-width="1.2" stroke-linecap="round"/>` : '');
      parts.push({z: a.z, svg: `<g clip-path="url(#${clip})">${s}</g>` + mouth, sil: `<g clip-path="url(#${clip})">${sil}</g>`, cast: a.cast === false ? false : (front || p.cast), recv: !!A.held || recvList.includes(a.side) || recvList.includes('arm' + a.side), key: 'arm' + a.side});
      continue;
    }
    if (opts.noHands) { parts.push({z: a.z, svg: s, sil, cast: a.cast === false ? false : (front || p.cast), recv: recvList.includes(a.side), key: 'arm' + a.side}); continue; }
    // glove: rotation from the forearm unless the pose says otherwise
    const {rot, flip, sc, dlt} = gloveFrame(a, C);
    let Lh = rotv(LIGHT, -rot); Lh = [Lh[0], Lh[1] * flip];
    const gl = Hands.draw(ctx, a, {L: Lh, ow: ow * HAND_LINE / sc, cuffRel: dlt * flip, split: A.g ? A.g.split : undefined, lod: opts.lod});
    const tr = `translate(${pt(a.h)}) rotate(${f(rot)}) scale(${f(sc * 100) / 100} ${f(sc * flip * (a.squash || 1) * 100) / 100})`;
    const inHand = x => `<g transform="${tr}">${x}</g>`;
    const recv = !!A.held || recvList.includes(a.side) || recvList.includes('arm' + a.side);
    const cast = a.cast === false ? false : (front || p.cast || !!A.g);
    if (A.g) {
      // a gripping hand: the arm stays behind what it holds, the hand lies in front of it, and the forms that went round
      // the back (thumb, fingertips) are drawn behind it
      const tz = A.g.T.a.z;
      if (gl.under) parts.push({z: tz - .3, svg: inHand(gl.under), key: 'under' + a.side});
      // what a wrap grip does to the limb: two short squeeze creases on it, either side of the hand
      let pinch = '';
      if (A.g.kind === 'arm') {
        const {c, u, n, rs} = A.g, hw = 11.6 * A.g.sc;
        for (const sgn of [-1, 1]) for (const [d, k] of [[2.2, .62], [5, .34]]) {
          const q = add(c, mul(u, sgn * (hw + d)));
          pinch += `<path d="M${pt(add(q, mul(n, rs * k)))}Q${pt(add(q, mul(u, sgn * 1.6)))} ${pt(sub(q, mul(n, rs * k)))}" fill="none" stroke="${OUT}" stroke-width="1.1" stroke-linecap="round" opacity=".42"/>`;
        }
      }
      parts.push({z: A.g.kind === 'arm' ? a.z : a.z - .2, svg: s, sil, cast, recv, key: 'arm' + a.side});
      parts.push({z: Math.max(a.z, tz + .5), svg: pinch + inHand(gl.svg), sil: inHand(gl.sil), cast: true, castOn: ['arm' + A.g.T.a.side, 'hand' + A.g.T.a.side], castOff: [1.8, 2.6], key: 'hand' + a.side});
    } else if (A.held && A.held.g.kind === 'hand') {
      // a held hand is its own part, so the holding hand's under layer can go between it and nothing else
      parts.push({z: a.z, svg: s, sil, cast, recv, key: 'arm' + a.side});
      parts.push({z: a.z + .1, svg: inHand(gl.svg), sil: inHand(gl.sil), cast, recv: true, key: 'hand' + a.side});
    } else if (a.handZ !== undefined) {
      // the hand on its own depth: an arm that passes behind the head with its hand laid on the front of it
      parts.push({z: a.z, svg: s, sil, cast, recv, key: 'arm' + a.side});
      parts.push({z: a.handZ, svg: inHand(gl.svg), sil: inHand(gl.sil), cast: a.cast !== false, castOff: [2.4, 3.2], key: 'hand' + a.side});
    } else {
      parts.push({z: a.z, svg: s + inHand(gl.svg), sil: sil + inHand(gl.sil), cast, recv, key: 'arm' + a.side});
    }
  }

  // ---------- head
  {
    const s = D.R / 14, lw = ow / s, Lh = rotv(LIGHT, -(p.tilt || 0));
    const hd = headSvg(ctx, E, o, fl, {yaw, pitch, L: Lh, lw, acc, hood: top && top.hood ? top.colour : null, lod: opts.lod, blink, SK, mir: !!p.mirrored});
    const T = `translate(${pt(p.head)}) rotate(${f(p.tilt || 0)}) scale(${f(s * 1000) / 1000})`;
    if (hd.back) parts.push({z: 29, svg: `<g transform="${T}">${hd.back}</g>`, key: 'headBack'});
    const hc = add(p.head, [-1, 2]);
    parts.push({z: 40, svg: `<g transform="${T}">${hd.front}</g>`, sil: `<circle cx="${f(hc[0])}" cy="${f(hc[1])}" r="${f(D.R - 2)}"/>`, cast: true, key: 'head'});
  }

  // ---------- props and the chair
  let behind = '', infront = '';
  if (p.chair) { const c = chair(ctx, p.chair, !!p.mirrored ^ (p.chair[0] > 100 && false)); behind += c.back; parts.push({z: 25, svg: c.front, key: 'seat'}); }
  if (p.window) behind += windowProp(ctx, p.window);
  for (const q of p.props || []) { if (q.back) behind += prop(ctx, q); else infront += prop(ctx, q); }

  // ---------- assemble: sort by depth, then lay cast shadows from nearer parts onto each receiver
  parts.sort((a, b) => a.z - b.z);
  for (const q of parts) if (q.sil) q.silId = ctx.raw(i => `<g id="${i}">${q.sil}</g>`);
  let body = '';
  for (const q of parts) {
    body += q.svg;
    if (!q.recv || opts.flat) continue;
    // a caster may name its only receivers (a gripping hand's fingers shadow only the limb they hold)
    const casters = parts.filter(c => c.cast && c.z > q.z && c.silId && c !== q && (!c.castOn || c.castOn.includes(q.key)));
    if (!casters.length) continue;
    // the shadow is the receiver itself redrawn in its own darker colours (skin on skin, mint on mint, stripes on
    // stripes), shown only where the nearer parts' silhouettes, slid away from the light, fall on it: a crisp mask
    const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}">${casters.map(c => `<g transform="translate(${pt(c.castOff || CAST)})">${use(c.silId, 'fill="#fff" stroke="#fff"')}</g>`).join('')}</mask>`);
    body += `<g mask="url(#${m})">${shadeSvg(q.svg)}</g>`;
  }
  // the ground: one soft shadow under the figure and a darker contact under each shoe that touches it
  let ground = '';
  if (!opts.noGround) {
    const xs = contacts.length ? contacts.map(c => c.foot[0]) : (p.legs || []).map(l => l.foot[0]);
    const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : spine.at(1)[0];
    const g = ctx.raw(i => `<radialGradient id="${i}"><stop offset="0" stop-color="${SHADOW_INK}" stop-opacity=".42"/><stop offset=".6" stop-color="${SHADOW_INK}" stop-opacity=".2"/><stop offset="1" stop-color="${SHADOW_INK}" stop-opacity="0"/></radialGradient>`);
    ground += `<ellipse cx="${f(cx + 6)}" cy="${GROUND + 1}" rx="52" ry="8" fill="url(#${g})"/>`;
    for (const c of contacts) ground += `<ellipse cx="${f(c.x)}" cy="${GROUND}" rx="${c.rx}" ry="${c.rx > 10 ? 2.6 : 2.2}" fill="${SHADOW_INK}" opacity=".35"/>`;
  }
  const vb = opts.viewBox || VB;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}"><defs>${ctx.defs.join('')}</defs>${ground}${behind}${body}${infront}</svg>`;
}

// ============================================================ the head: sphere, face, hair / hat / accessory, marks
// Shared by render() (in pose space) and renderHead() (head units). Squash scales the sphere and the face about the chin.
function headSvg(ctx, E, o, fl, h) {
  const SK = h.SK || skinRamp(fl), L = h.L || LIGHT, lw = h.lw;
  const hp = headPieces(ctx, {hair: o.hair, hood: h.hood || null, acc: h.acc, pitch: h.pitch || 0, lod: h.lod, mir: h.mir}, fl, h.yaw, L, lw, E);
  // forehead marks would land on a hat brim
  if (o.hair && /beanie|chef/.test(o.hair.style)) E = {...E, marks: E.marks.filter(k => k !== 'pale')};
  const F = faceSvg(E, fl, h.yaw, h.pitch || 0, {lod: h.lod, blink: h.blink || 0, SK, glasses: h.acc === 'glasses'});
  let s = sphere([0, 0], 14, SK, lw, {L});
  s += `<ellipse cx="${f(-5 + L[0] * 2)}" cy="${f(-7.6 + L[1] * 1.5)}" rx="3.6" ry="1.8" transform="rotate(-32 -5 -7.6)" fill="${SK.spec}" opacity=".9"/>`;
  s += F.under + hp.front + F.over;
  const sq = clamp(E.squash, -.25, .25), ky = 1 - sq;
  if (Math.abs(sq) > .004) s = `<g transform="matrix(${f((1 + sq) * 1000) / 1000} 0 0 ${f(ky * 1000) / 1000} 0 ${f(12 * (1 - ky))})">${s}</g>`;
  return {back: hp.back, front: s + F.marks};
}
// head only, for the sheet and for review: viewBox -28 -34 56 60, head centre 0,0, radius 14
function renderHead(expr, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn || OUTFITS.desk;
  const fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  const ctx = Ctx(opts.idp || ('h' + (SERIAL++).toString(36) + '_'), DIM.ow);
  const E = faceOf(expr, !!(opts.mirrored || opts.mirror), opts.look);
  const tilt = opts.tilt || 0, Lh = rotv(LIGHT, -tilt), lw = DIM.ow / (DIM.R / 14);
  const top = o.top && TOPS[o.top.style] ? {...TOPS[o.top.style], ...o.top} : null;
  const hd = headSvg(ctx, E, o, fl, {yaw: (opts.turn || 0) * .75, pitch: opts.pitch || 0, L: Lh, lw, acc: opts.acc || o.acc, hood: top && top.hood ? top.colour : null, lod: opts.lod, blink: opts.blink === true ? 1 : +opts.blink || 0, SK, mir: !!(opts.mirrored || opts.mirror)});
  const g = tilt ? `<g transform="rotate(${f(tilt)})">${hd.back}${hd.front}</g>` : hd.back + hd.front;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-28 -34 56 60"><defs>${ctx.defs.join('')}</defs>${g}</svg>`;
}

// ============================================================ the tray icon: its own drawing, 24 x 24
// One big head, flat two-tone skin, a thick line, a fat curl or the headphones. The face uses lod 'tray': bigger eyes,
// lines of 2.2 units or more (1.5 px at 24), one highlight. The expression is the whole message.
// Keys are the states of quip in core/copy.js.
const NB = {bw: 0};   // no brows: at 16 px they only add noise where they carry no meaning
const TRAY = {
  fresh:   {expr: {expr: 'fresh', ...NB, marks: []}},
  lean:    {expr: {expr: 'bored', ...NB, gaze: [-8, 0], mw: 2.6, tilt: .8}, tilt: 14},
  slump:   {expr: {expr: 'slump', ...NB, lidT: .8, lidTC: .2, lidTA: -8, smile: -1.4, wob: 0, mw: 2.6, gaze: [0, 0]}, tilt: 26, dx: .4, dy: -.6},
  headsUp: {expr: {expr: 'nudge', ba: [2, 16], by: [-6.4, -8.2], gaze: [12, -3], smile: .4, mo: 0, mw: 1.8, tilt: .6}},
  due:     {expr: {expr: 'surprised', marks: []}},
  late:    {expr: {expr: 'panic', marks: [], wob: 0}, mark: 'sweat'},
  held:    {expr: {expr: 'shush', ...NB}, phones: true},
  snoozed: {expr: {expr: 'sulk', marks: [], ba: -20, by: -5.4, bw: 2.6, lidT: .3, gaze: [-6, 3]}},
  brk:     {expr: {expr: 'celebrate', ...NB, marks: []}},
  away:    {expr: {expr: 'proud', ...NB, arch: -1.7, wob: 0, smile: 1.6}},
  paused:  {expr: {expr: 'sleepy', ...NB, lidT: 1, marks: [], mo: 0, smile: .6, mw: 1.4}, phones: true, tilt: -10, mark: 'z'},
};
function renderTray(state, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn, fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  const S = TRAY[state];
  if (!S) throw new Error('no tray state ' + state);
  const E = exprOf(S.expr), s = 9 / 14, lw = 1.4 / s;
  // head: line, shade, body, one light
  let h = `<circle r="${f(14 + lw)}" fill="${OUT}"/><circle r="14" fill="${SK.core}"/><circle cx="-1.8" cy="-2.2" r="11.8" fill="${SK.base}"/><ellipse cx="-5.6" cy="-7.8" rx="3.4" ry="2" transform="rotate(-32 -5.6 -7.8)" fill="${SK.spec}"/>`;
  const F = faceSvg(E, fl, 0, 0, {lod: 'tray', SK});
  h += F.under + F.over;
  const sq = clamp(E.squash, -.2, .2) * .6;
  if (Math.abs(sq) > .004) h = `<g transform="matrix(${f((1 + sq) * 1000) / 1000} 0 0 ${f((1 - sq) * 1000) / 1000} 0 ${f(12 * sq)})">${h}</g>`;
  if (S.phones) h += `<path d="M-15.6 2 C-16 -23 16 -23 15.6 2" fill="none" stroke="${OUT}" stroke-width="5"/><path d="M-15.6 2 C-16 -23 16 -23 15.6 2" fill="none" stroke="#7a5a6c" stroke-width="2"/><rect x="-20.6" y="-5" width="7.6" height="11" rx="3.4" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.2"/><rect x="13" y="-5" width="7.6" height="11" rx="3.4" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.2"/>`;
  else if (o.hair && Tops().has(o.hair.style)) {
    // the head top's own flat tray drawing (../tops/)
    const t = Tops().tray(o.hair, {fl, SK, yaw: 0, pitch: 0, L: LIGHT, lw, mood: topMood(E), mir: !!opts.mirror});
    h = t.back + h + t.front;
  }
  h += F.marks;
  // marks in icon space, where there is room for them
  const mk = S.mark === 'sweat' ? `<path d="M20.4 2.6C21.8 4.6 22.4 5.8 22.4 6.6A2 2 0 0 1 18.4 6.6C18.4 5.8 19 4.6 20.4 2.6Z" fill="${TEAR_C}" stroke="${TEAR_L}" stroke-width=".8"/>`
    : S.mark === 'z' ? `<path d="M17.6 1.6h4.2l-4.2 4.4h4.2" fill="none" stroke="#c9b3ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` : '';
  const dy = S.phones ? 13.4 : 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g transform="translate(${f(12 + (S.dx || 0))} ${f(dy + (S.dy || 0))}) rotate(${S.tilt || 0}) scale(${f(s * 1000) / 1000})">${h}</g>${mk}</svg>`;
}

// the 48 px bust: the same rig, cropped to head and chest
function renderBust(pose, outfit, opts = {}) {
  let p = typeof pose === 'string' ? P[pose] : pose;
  const cx = p.head[0], cy = p.head[1];
  return render(p, outfit, {...opts, noGround: true, viewBox: `${f(cx - 44)} ${f(cy - 34)} 88 88`});
}

// the sheet's build-up diagram: one bent tube with the first k shading passes (0 = flat fill and line)
function demoTube(k, opts = {}) {
  const ctx = Ctx(opts.idp || ('d' + (SERIAL++).toString(36) + '_'), 3), R = skinRamp(FLAV.egg);
  const C = curve([[22, 20], [34, 62], [70, 80]]), i = ctx.def(C.d), w = 22;
  let s = tubeLine(ctx, i, w);
  const bands = k === 0 ? [[.5, 'base']] : TUBE_BANDS.slice(0, k);
  s += bands.map(([b, key]) => { const sh = w * (.5 - b) / 2; return use(i, `${sh ? `transform="translate(${pt(mul(LIGHT, sh))})" ` : ''}stroke="${R[key]}" stroke-width="${f(w * (.5 + b))}"`); }).join('');
  if (k >= 6) s += `<path d="${C.part(.1, .3, 4)}" transform="translate(${pt(mul(LIGHT, w * .27))})" stroke="${R.spec}" stroke-width="${f(w * .11)}"/>`;
  let extra = '';
  if (k >= 7) { // a second tube in front casts onto the first
    const C2 = curve([[60, 22], [44, 50], [20, 72]]), j = ctx.def(C2.d);
    const m = ctx.raw(x => `<mask id="${x}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><use xlink:href="#${i}" fill="none" stroke="#fff" stroke-width="${w + 6}" stroke-linecap="round"/></mask>`);
    extra = `<g mask="url(#${m})"><g opacity="${SHADOW_OP}" transform="translate(${pt(CAST)})">${use(j, `fill="none" stroke="${SHADOW_INK}" stroke-width="${w * .7 + 6}" stroke-linecap="round"`)}</g></g>` +
      G(tubeLine(ctx, j, w * .7) + tubeFill(ctx, j, w * .7, ramp('#7ef0c4')));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 92 100"><defs>${ctx.defs.join('')}</defs>${G(s)}${extra}</svg>`;
}

// one hand on a stub of forearm, for the hand library and the construction diagram.
// hand: a shape name or an arm-like {hand, view, turn, pitch}. opts: rot (deg, -90 = fingers up), flip, arm (deg the
// forearm points; default rot), skin, sc, vb, lod, mode: 'bones' | 'flat' | 'plain' (shaded, no detail) | undefined (full),
// noArm, extra (svg drawn last, in hand space).
function renderHand(hand, opts = {}) {
  const ctx = Ctx(opts.idp || ('h' + (SERIAL++).toString(36) + '_'), opts.ow || DIM.ow);
  const a = typeof hand === 'string' ? {hand} : hand, sc = opts.sc || 1, rot = opts.rot === undefined ? -90 : opts.rot, flip = opts.flip || 1;
  const fa = opts.arm === undefined ? rot : opts.arm, SK = skinRamp(FLAV[opts.skin || 'egg']);
  let Lh = rotv(LIGHT, -rot); Lh = [Lh[0], Lh[1] * flip];
  const d = rotv([1, 0], fa), pitch = Hands.resolve(a).pitch, stub = 30 * Math.max(.12, Math.cos(pitch * Math.PI / 180));
  const mode = opts.mode;
  const gl = Hands.draw(ctx, a, {L: Lh, ow: ctx.ow * HAND_LINE / sc, cuffRel: clamp(angDiff(fa, rot), -70, 70) * .75 * flip, lod: opts.lod, flat: mode === 'flat' || mode === 'bones', noDetail: mode === 'plain', split: opts.split});
  const tr = `transform="rotate(${f(rot)}) scale(${f(sc)} ${f(sc * flip)})"`;
  let body = opts.noArm ? '' : tube(ctx, `M${pt(mul(d, -stub))}L0 0`, DIM.armW, SK, {});
  if (mode === 'bones') body += `<g ${tr} opacity=".45">${gl.under}${gl.svg}</g><g ${tr}>${Hands.bones(a)}</g>`;
  else body += `<g ${tr}>${gl.under}${gl.svg}${opts.extra || ''}</g>`;
  const c = mul(rotv([1, 0], rot), 11 * sc), vb = opts.vb || `${f(c[0] - 30)} ${f(c[1] - 30)} 60 60`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}"><defs>${ctx.defs.join('')}</defs>${body}</svg>`;
}

return {Tops, render, renderHead, skinRamp, EXPRESSIONS, blendExpr, exprOf, faceOf, flipExpr, faceSvg, TRAY, renderHand, Hands, renderTray, demoTube, renderBust, mirror, ramp, curve, POSES: P, OUTFITS, FLAV, TOPS, BOTTOMS, HANDS, DIM, LIGHT, W, H, GROUND,
  addPoses, arm, leg, legs, SPINE0, _prims: {tube, blob, sphere, Ctx, ribbon, smooth}};
});
