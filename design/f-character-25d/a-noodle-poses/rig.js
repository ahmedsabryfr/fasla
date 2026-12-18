/* Noodle, round 2: a 2.5D vector rig.
   render(pose, outfit, opts) -> one static SVG string with every colour baked in.
   No script, no CSS, no filters, no external references: gradients, clip paths and masks only, all by local id.
   Runs in the browser (window.NoodleRig) and in Node / gjs (module.exports). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    // Node: load the pose files that a page loads with <script> tags after this one. poses/_test.js is opt-in.
    module.exports = api;
    for (const n of ['states', 'stretch', 'grips']) require('./poses/' + n + '.js')(api);
  } else root.NoodleRig = api;
})(typeof self !== 'undefined' ? self : this, function () {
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

// ============================================================ hands: built in hand space (wrist 0,0, fingers +x, thumb -y)
// each part is a little tube. 'under' parts are outlined, then the palm fill covers their roots so fingers grow out of the mitt.
const HANDS = {
  open: {palm: [[5.5, 0], [10, 0]], pw: 17,
    under: [{p: [[5, -6.4], [8.6, -11.6], [10, -16]], w: 6.4}, {p: [[13, 5], [19, 6.8], [23.5, 8.4]], w: 6.4}, {p: [[14, 0], [21, .4], [26.5, .8]], w: 6.6}, {p: [[13, -5], [19, -6.6], [24, -7.8]], w: 6.4}],
    over: [], back: 'stitch'},
  relax: {palm: [[5.5, 0], [10, 0]], pw: 16.5,
    under: [{p: [[13, 4.6], [19.5, 5.4], [23.5, 7.6]], w: 6.4}, {p: [[13.5, 0], [21, .4], [25.6, 2.8]], w: 6.6}, {p: [[13, -4.6], [20, -4.4], [24.6, -2]], w: 6.4}],
    creases: [[[17, 2.4], [22.4, 4.4]], [[17, -2.2], [22.6, -.6]]],
    over: [{p: [[5.6, -7], [11, -9.4], [15.4, -8.4]], w: 6}], back: 'stitch'},
  flat: {palm: [[5.5, 0], [10, 0]], pw: 16.5,
    under: [{p: [[13, 4.6], [25, 4.8]], w: 6.4}, {p: [[13.5, 0], [27.5, 0]], w: 6.6}, {p: [[13, -4.6], [26, -4.8]], w: 6.4}],
    creases: [[[17, 2.3], [25, 2.4]], [[17, -2.3], [25.4, -2.4]]],
    over: [{p: [[5.6, -7], [11.6, -9.2], [15.6, -9.6]], w: 6}], back: 'stitch'},
  palm: {palm: [[5.5, 0], [10, 0]], pw: 17.5,
    under: [{p: [[5, -6.4], [8.6, -13], [9.4, -18]], w: 6.6}, {p: [[13, 5.4], [19.5, 8.2], [24, 10.6]], w: 6.4}, {p: [[14, 0], [21.5, .6], [27.5, 1.2]], w: 6.8}, {p: [[13, -5.4], [20, -7.2], [25, -8.8]], w: 6.4}],
    over: [], back: 'crease'},
  fist: {palm: [[7, 0], [10.5, 0]], pw: 19.5,
    under: [],
    over: [{p: [[15.8, -5.8], [17.6, -5.2]], w: 6.8}, {p: [[16.8, 0], [18.6, .2]], w: 7}, {p: [[15.8, 5.6], [17.4, 5]], w: 6.6}, {p: [[5.6, -8.8], [11.4, -7.6], [15, -3.8]], w: 6.4}],
    back: 'none'},
  point: {palm: [[7, 0], [10.5, 0]], pw: 19.5,
    under: [{p: [[13, -5], [21, -5.6], [29.5, -6.2]], w: 6.6}],
    over: [{p: [[16.8, .2], [18.6, .4]], w: 7}, {p: [[15.8, 5.6], [17.4, 5]], w: 6.6}, {p: [[5.6, -8.8], [11, -7.2], [13.6, -3]], w: 6.4}],
    back: 'none'},
  // the fingers held together and curled into a hook: one mitten block, creased. Used to pull, hug or hold an arm.
  hook: {palm: [[5, 0], [9.5, 0]], pw: 16.5,
    under: [{p: [[5, -6.8], [10, -10.6], [15, -10.6]], w: 6.2}],
    over: [{p: [[11, -.6], [18.6, -1.6], [23, 3.6], [20.6, 9]], w: 11}],
    overCreases: [[[16.6, 2.6], [21.4, 4.2], [20, 8.4]], [[17.8, -2.4], [23.6, -.2]]],
    back: 'none'},
  grip: {palm: [[5, 0], [9.5, 0]], pw: 17,
    under: [{p: [[5, -6.8], [10.6, -10], [16, -8.6]], w: 6.2}],
    over: [{p: [[11.5, 1], [18, 1.2], [20.4, 6.4], [17, 10.4]], w: 11.4}],
    overCreases: [[[15.6, 4.6], [19, 6.6], [17.4, 9.6]]],
    back: 'none'},
};
// the hand side of a wrap grip round a limb: palm and thumb only (the fingers are drawn by the rig, in front of the limb)
HANDS.wrapBack = {cuffScale: .78, palm: [[5.5, 0], [10.5, 0]], pw: 17, under: [{p: [[5, -6.8], [10, -10.4], [14.6, -10.8]], w: 6.2}], over: [], back: 'none'};
// four separate fingers curled into a hook, seen from the side: staggered so each curl shows (index on top)
HANDS.hook4 = {palm: [[5, 0], [9.5, 0]], pw: 16.5,
  under: [{p: [[5, -6.8], [10, -10.6], [15, -10.6]], w: 6.2}],
  over: [3, 2, 1, 0].map(k => { const y = -4.8 + k * 3.1, x = [.2, -1.3, .3, 1.9][k];   // middle longest, little finger shortest
    return {p: [[11, y], [18.6 - x, y - .5], [22.6 - x, y + 2.2], [22 - x, y + 5.4]], w: 5.5 - k * .15}; }),
  sep: true, back: 'none'};
// the hand bent back with the fingers held straight together: the stretched hand of a wrist stretch
HANDS.stop = {palm: [[5.5, 0], [10, 0]], pw: 16.5,
  under: [{p: [[13, 4.8], [25.4, 5.4]], w: 6.2}, {p: [[13.5, 1.6], [28, 1.8]], w: 6.4}, {p: [[13.5, -1.8], [27.6, -2]], w: 6.4}, {p: [[13, -5], [25.6, -5.6]], w: 6.2}],
  creases: [[[16, 3.3], [25, 3.7]], [[16, -.1], [27, -.1]], [[16, -3.5], [25.6, -3.9]]],
  over: [{p: [[5.6, -7], [11, -9.4], [15.6, -9.8]], w: 6}], back: 'stitch'};
const CUFF = 'M-5 -9.2 Q-7 -9.4 -6.9 -7.2 Q-7.6 0 -6.9 7.2 Q-7 9.4 -5 9.2 L1.6 7.8 Q3.6 7.6 3.6 5.6 Q4.2 0 3.6 -5.6 Q3.6 -7.6 1.6 -7.8Z';
function glove(ctx, a, sc, L) {
  // L is the light in hand space; everything else is local
  const shape = HANDS[a.hand || 'open'], ow = ctx.ow / sc;
  const part = (p, w) => ({i: ctx.def(smooth(p.length === 2 ? [p[0], lerp(p[0], p[1], .5), p[1]] : p)), w});
  const pp = part(shape.palm, shape.pw);
  const unders = shape.under.map(u => part(u.p, u.w)), overs = shape.over.map(u => part(u.p, u.w));
  const crease = (c, col, w) => c.map(q => `<path d="${smooth(q.length === 2 ? [q[0], lerp(q[0], q[1], .5), q[1]] : q)}" stroke="${col}" stroke-width="${w}"/>`).join('');
  // the cuff: a flared bell behind the hand
  // the cuff follows the forearm, not the hand, so a bent wrist bends at the cuff
  const cr = a.cuffRel || 0, Lc = rotv(L, -cr), cs = shape.cuffScale ? ` scale(${shape.cuffScale})` : '';
  let s = `<g transform="rotate(${f(cr)})${cs}">` + blob(ctx, CUFF, GLOVE, 12, {L: Lc, ow: ow / (shape.cuffScale || 1)}).svg + `<path d="M-5.4 -6.6 Q-6 0 -5.4 6.6" stroke="${GLOVE.core}" stroke-width="1.2"/></g>`;
  s += tubeLine(ctx, pp.i, pp.w, {L, ow});
  // fingers merge into one mitten: all their lines, then all their fills, then thin creases between them
  s += unders.map(q => tubeLine(ctx, q.i, q.w, {L, ow})).join('') + unders.map(q => tubeFill(ctx, q.i, q.w, GLOVE, {L})).join('');
  if (shape.creases) s += crease(shape.creases, OUT, f(ow * .55));
  s += tubeFill(ctx, pp.i, pp.w, GLOVE, {L});
  if (shape.back === 'stitch' && !a.palmSide) s += `<path d="M8.4 -3.8 L13 -3.4 M8.8 0 L13.6 0 M8.4 3.8 L13 3.4" stroke="${GLOVE.core}" stroke-width="1.3"/>`;
  if (shape.back === 'crease' || a.palmSide) s += `<path d="M5 5.6 Q11 4.4 12.6 -4.6" stroke="${GLOVE.core}" stroke-width="1.5"/>`;
  // sep: separate fingers lying over each other: one outline pass, then each fill with a thin line of its own (so the
  // outlines between fingers stay thin instead of each full outline eating the finger behind it)
  let ov = shape.sep
    ? overs.map(q => tubeLine(ctx, q.i, q.w, {L, ow})).join('') + overs.map(q => tubeLine(ctx, q.i, q.w, {L, ow: ow * .42}) + tubeFill(ctx, q.i, q.w, GLOVE, {L})).join('')
    : overs.map(q => tubeLine(ctx, q.i, q.w, {L, ow}) + tubeFill(ctx, q.i, q.w, GLOVE, {L})).join('');
  if (shape.overCreases) ov += crease(shape.overCreases, OUT, f(ow * .55));
  // grip shapes: the curled fingers go on their own layer so they can wrap in front of what they hold
  let front = '';
  if (a.wrap) front = ov; else s += ov;
  return {back: G(s), front: front ? G(front) : ''};
}
// hand silhouette (for masks and cast shadows), same transform as the glove
function gloveSil(a, sc, ow) {
  const shape = HANDS[a.hand || 'open'], o = ow / sc;
  const ps = [{p: shape.palm, w: shape.pw}, ...shape.under.map(u => ({p: u.p, w: u.w})), ...shape.over.map(u => ({p: u.p, w: u.w}))];
  return `<path d="${CUFF}" transform="rotate(${f(a.cuffRel || 0)})${shape.cuffScale ? ` scale(${shape.cuffScale})` : ''}" stroke-width="${f(2 * o)}" stroke-linejoin="round"/>` + ps.map(q => `<path d="${smooth(q.p.length === 2 ? [q.p[0], lerp(q.p[0], q.p[1], .5), q.p[1]] : q.p)}" fill="none" stroke-width="${f(q.w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
}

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

// ============================================================ the face, drawn on a sphere so it can turn
// face units: head radius 14. yaw turns the face (+ looks to screen right), pitch nods (+ looks down).
function face(F, fl, yaw, pitch) {
  const eyes = F.eyes || 'open', mouth = F.mouth || 'smile', look = F.look || [0, 0];
  const pr = (lon, lat) => { const a = lon + yaw, b = lat - pitch; return {x: 14 * Math.sin(a) * Math.cos(b), y: -14 * Math.sin(b), sx: Math.max(.2, Math.cos(a)), vis: Math.cos(a) > .15}; };
  const at = (q, s, extra = '') => `<g transform="translate(${f(q.x)} ${f(q.y)}) scale(${f(q.sx * 100) / 100} 1)${extra}">${s}</g>`;
  let o = '';
  // blush: soft gradient ovals
  if (F.blush !== false) for (const sx of [-1, 1]) { const q = pr(sx * .74, -.16); if (q.vis) o += at(q, `<ellipse rx="3.2" ry="1.9" fill="${fl.blush}" opacity="${F.blushy ? .95 : .62}"/>`); }
  for (const sx of [-1, 1]) {
    const q = pr(sx * .37 + look[0] * .04, .02 - look[1] * .03); if (!q.vis) continue;
    let e = '';
    if (['open', 'wide', 'droopy', 'sleepy', 'worried', 'smug'].includes(eyes)) {
      const [rx, ry] = eyes === 'wide' ? [3, 4.1] : [2.6, 3.6];
      e += `<ellipse rx="${rx}" ry="${ry}" fill="${EYE}"/><ellipse cx="${f(.9 + look[0] * .2)}" cy="${f(-1.5 + look[1] * .2)}" rx="1.05" ry="1.2" fill="#fff"/><circle cx="-.9" cy="1.6" r=".5" fill="#fff" opacity=".8"/>`;
      if (eyes === 'droopy' || eyes === 'sleepy' || eyes === 'smug') {
        const cut = eyes === 'droopy' ? -.4 : eyes === 'smug' ? -.9 : .8;
        e += `<path d="M-3.6 ${cut} C-3.6 -6 3.6 -6 3.6 ${cut} Z" fill="${fl.lid}"/><path d="M-3.4 ${cut} L3.4 ${f(cut + (eyes === 'smug' ? sx * .5 : 0))}" stroke="${EYE}" stroke-width="1.2" stroke-linecap="round"/>`;
      }
    } else if (eyes === 'happy') e += `<path d="M-2.8 1.2 Q0 -3.2 2.8 1.2" fill="none" stroke="${EYE}" stroke-width="1.8" stroke-linecap="round"/>`;
    else if (eyes === 'shut') e += `<path d="M-2.8 -.2 Q0 2.4 2.8 -.2" fill="none" stroke="${EYE}" stroke-width="1.7" stroke-linecap="round"/>`;
    else if (eyes === 'squeeze') { const a = sx < 0 ? -2.4 : 2.4; e += `<path d="M${a} -2.4 L${-a} 0 L${a} 2.4" fill="none" stroke="${EYE}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`; }
    o += at(q, e);
  }
  // brows
  const B = {
    worried: sx => `M${sx * -3.2} -2.8 L${sx * 2.4} -1`, up: sx => `M-2.6 -1.2 Q0 -3 2.6 -1.2`, focus: sx => `M${sx * -2.8} -.4 L${sx * 2.6} -2.2`,
    soft: sx => `M-2.4 -1.4 Q0 -2.4 2.4 -1.4`,
  }[F.brows];
  if (B) for (const sx of [-1, 1]) { const q = pr(sx * .38, .43); if (q.vis) o += at(q, `<path d="${B(sx)}" fill="none" stroke="${EYE}" stroke-width="1.4" stroke-linecap="round"/>`); }
  const m = pr(look[0] * .03, -.33);
  const M = {
    smile: `<path d="M-2.8 -.6 Q0 2.4 2.8 -.6" fill="none" stroke="${EYE}" stroke-width="1.6" stroke-linecap="round"/>`,
    big: `<path d="M-3.8 -1.2 Q0 -.6 3.8 -1.2 Q3.4 4.6 0 4.6 Q-3.4 4.6 -3.8 -1.2Z" fill="${MOUTH}" stroke="${EYE}" stroke-width="1.2" stroke-linejoin="round"/><path d="M-1.9 3.4 Q0 2 1.9 3.4 Q0 4.5 -1.9 3.4Z" fill="${TONGUE}"/>`,
    flat: `<path d="M-2.2 .6 L2.2 .6" stroke="${EYE}" stroke-width="1.6" stroke-linecap="round"/>`,
    o: `<ellipse cy=".8" rx="1.7" ry="2.1" fill="${MOUTH}" stroke="${EYE}" stroke-width="1.1"/>`,
    'small-o': `<ellipse cy=".6" rx="1" ry="1.2" fill="${EYE}"/>`,
    wobbly: `<path d="M-3.8 1 q.95 -1.3 1.9 0 t1.9 0 t1.9 0 t1.9 0" fill="none" stroke="${EYE}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    frown: `<path d="M-2.4 1.8 Q0 -.6 2.4 1.8" fill="none" stroke="${EYE}" stroke-width="1.6" stroke-linecap="round"/>`,
    cat: `<path d="M-3 -.2 Q-1.5 1.8 0 0 Q1.5 1.8 3 -.2" fill="none" stroke="${EYE}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    grit: `<path d="M-3.4 -.6 L3.4 -.6 Q3 2.6 0 2.6 Q-3 2.6 -3.4 -.6Z" fill="#fff" stroke="${EYE}" stroke-width="1.2" stroke-linejoin="round"/><path d="M-3 1 L3 1" stroke="${EYE}" stroke-width=".7"/>`,
    smirk: `<path d="M-2.6 .6 Q.6 1.8 2.8 -.8" fill="none" stroke="${EYE}" stroke-width="1.6" stroke-linecap="round"/>`,
    shush: `<ellipse cx=".2" cy=".7" rx="1.5" ry="1.1" fill="${MOUTH}" stroke="${EYE}" stroke-width="1"/>`,
    none: '',
  }[mouth];
  if (m.vis) o += at(m, M);
  return o;
}

// ============================================================ head-space pieces (units: head radius 14)
function headPieces(ctx, o, fl, yaw, L, lw, mini) {
  const back = [], front = [];
  const h = o.hair || {style: 'none'};
  if (h.style === 'curl') {
    const c = h.colour || fl.body, x = -1.5 + Math.sin(yaw) * 4;
    const d = `M${f(x)} -13 C${f(x - 2.6)} -19 ${f(x + 2.4)} -23.6 ${f(x + 6.6)} -21.4 C${f(x + 10.2)} -19.4 ${f(x + 8.4)} -14.8 ${f(x + 5)} -15.8 C${f(x + 3)} -16.4 ${f(x + 3.4)} -18.6 ${f(x + 5.2)} -18.6`;
    front.push(tube(ctx, d, 3.6, ramp(c), {L, ow: lw}));
  } else if (h.style === 'beanie') {
    const R = ramp(h.colour), RB = ramp(mix(h.colour, '#000000', .1));
    front.push(blob(ctx, 'M-14.6 -4 C-15.4 -22 15.4 -22 14.6 -4Z', R, 30, {L, ow: lw}).svg);
    front.push(blob(ctx, 'M-15.8 -9.6 Q0 -12.4 15.8 -9.6 L15.8 -3.6 Q0 -6.4 -15.8 -3.6Z', RB, 22, {L, ow: lw, inner: [-10, -5, 0, 5, 10].map(x => `<path d="M${f(x + Math.sin(yaw) * 3)} -9.6 L${f(x + Math.sin(yaw) * 3)} -4.4" stroke="${RB.core}" stroke-width="1"/>`).join('')}).svg);
    front.push(sphere([Math.sin(yaw) * 3, -21], 3.8, ramp('#fff2e0'), lw, {L}));
  } else if (h.style === 'chef') {
    const R = ramp('#fbf7f2', {over: GLOVE});
    front.push(`<g transform="rotate(10 0 -14)">` + blob(ctx, 'M-7 -18.6 L7 -18.6 L7.4 -12.4 L-7.4 -12.4Z', R, 14, {L: rotv(L, -10), ow: lw}).svg +
      blob(ctx, 'M-7 -18.4 C-12 -18.6 -12.2 -25.4 -7.2 -25.2 C-6.6 -30.4 .2 -31.4 1.6 -27.4 C4.8 -30.4 10.6 -27.2 8.2 -22.8 C11.8 -21.4 10.2 -17.4 7 -18.4Z', R, 18, {L: rotv(L, -10), ow: lw}).svg + '</g>');
  }
  if (o.hood) {
    const R = ramp(o.hood);
    back.push(blob(ctx, 'M-18.4 7 C-20.6 -12 -10.6 -21.4 0 -21.4 C10.6 -21.4 20.6 -12 18.4 7 C17.6 13 12.4 16.6 0 16.6 C-12.4 16.6 -17.6 13 -18.4 7Z', R, 36, {L, ow: lw}).svg);
  }
  if (o.acc === 'glasses') {
    let g = '';
    for (const sx of [-1, 1]) { const a = sx * .37 + yaw, x = 14 * Math.sin(a), s = Math.max(.25, Math.cos(a)); if (Math.cos(a) > .15) g += `<ellipse cx="${f(x)}" cy="0" rx="${f(4.6 * s)}" ry="4.6" fill="#ffffff" fill-opacity=".22" stroke="${OUT}" stroke-width="${f(lw * .8)}"/><path d="M${f(x - 2.4 * s)} -2 L${f(x - .6 * s)} -3" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".8"/>`; }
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
//           drop px (+ = this shoulder lower, - = shrugged; works with or without s), hand: open|relax|flat|palm|fist|
//           point|hook|grip|hook4|stop, rot deg (hand direction, 0 = fingers to screen right), flip ±1 (thumb side), size, palmSide,
//           wrap, cast (false = no cast shadow), cap (true/false: draw the sleeve's shoulder cap over the torso;
//           default true for 10 <= z < 30), squash (0..1: the hand's width foreshortened, ~.55 = seen edge-on),
//           cuff (0..1: how far the cuff bends with the forearm instead of the hand; .75, grips .3),
//           pocket (true or deg: no glove, the forearm ends in a pocket mouth through h, turned by deg (18)),
//           grip: the wrist is solved from the target and h / rot / flip / hand are ignored:
//             {arm: 'L'|'R', t: 0..1 along that arm (.4), slide px along it, gap px wrist-to-limb (2.5), thumb ±1
//              (-1 = towards the held arm's shoulder), spread finger spacing (6.2)}: wrap round the limb, palm and thumb
//              behind it (this arm drops just below the held arm's z), four fingers in front with a contact shadow.
//             {hand: 'L'|'R', at: px along the target's fingers (23), ang deg: the pulling fingers' tilt from level
//              towards the target's fingertips (40), from -1 = come from the back of the hand, k [x,y]: hand-space
//              point of the hook laid on that spot ([19.5, 4.5])}: hook four curled fingers over the other glove's
//              fingertips from its palm side (hand 'hook4' unless named; this arm goes just in front of the target).
//           Old data without these fields renders as before.  Helper: arm(side, s|null, e, h, {...}).
//  legs*    [leg(...)], each {side 'L'|'R', hip [x,y] (omit = from pelvis), knee [x,y], foot [x,y] = ANKLE,
//           dir ±1 (toe points screen right +1 / left -1), z depth (20/21 default; >30 = in front of the torso),
//           ang deg foot pitch (+ = heel up / on the toes, - = toe up / heel down; pivots at the ankle),
//           snap true = move the ankle vertically so the lowest point of the sole sits exactly on the ground,
//           ground true/false = force the contact shadow on/off (default: on when the sole touches y = 240)}.
//           A flat planted foot has its ankle at y = 233. Helpers: leg(side, knee, foot, {...}); legs(dx) = the old pair.
//  face     {eyes, mouth, brows, look [x,y], blush, blushy}.   acc  'headphones' | 'glasses' (overrides the outfit).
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
    grip: a.grip ? {...a.grip, ...(a.grip.arm ? {arm: sw(a.grip.arm)} : {}), ...(a.grip.hand ? {hand: sw(a.grip.hand)} : {})} : undefined}));
  r.legs = (p.legs || []).map(l => ({...l, side: sw(l.side), hip: l.hip ? mx(l.hip) : undefined, knee: mx(l.knee), foot: mx(l.foot), dir: -(l.dir || (l.side === 'L' ? -1 : 1))}));
  if (p.recv) r.recv = p.recv.map(s => s.replace(/[LR]$/, sw));
  if (p.face && p.face.look) r.face.look = [-p.face.look[0], p.face.look[1]];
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
const DIM = {R: 25, W: 36, armW: 10.5, legW: 13, ow: 2.7, glove: 1.06};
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
  const F = {...p.face, ...(opts.blink ? {eyes: 'shut'} : {})};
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
    return {rot, flip: a.flip !== undefined ? a.flip : (a.side === 'L' ? 1 : -1), sc: D.glove * (a.size || 1), dlt: clamp(angDiff(fa, rot), -70, 70) * (a.cuff !== undefined ? a.cuff : a.grip ? .3 : .75)};
  };
  // outer radius of a limb at t, sleeve included (no outline)
  const limbR = t => D.armW / 2 + (top && top.sleeve && t <= top.sleeve.t1 + .01 ? prof(top.sleeve.hw)(t) : 0);
  const ARMS = p.arms.map(a => ({a: {...a}, s: shoulderAt(a)}));
  for (const A of ARMS) if (!A.a.grip) A.C = curve([A.s, A.a.e, A.a.h]);
  // grip arms are solved after the arm or hand they hold: the wrist is placed from the target, not from the data
  for (const A of ARMS) {
    const a = A.a, g = a.grip, T = g && ARMS.find(x => x !== A && x.C && x.a.side === (g.arm || g.hand));
    if (!T) { A.C = curve([A.s, a.e, a.h]); continue; }
    const sc = D.glove * (a.size || 1);
    if (g.arm) {
      // wrap round a limb: wrist just outside the limb on the elbow's side, palm and thumb behind it, fingers across the front
      const t = g.t === undefined ? .4 : g.t, c = T.C.at(t), u = T.C.tan(t), rs = limbR(t);
      let n = [-u[1], u[0]]; if (dot(sub(a.e, c), n) < 0) n = mul(n, -1);
      const W = add(add(c, mul(n, rs + ow + (g.gap === undefined ? -1.5 : g.gap) * sc)), mul(u, g.slide || 0));
      const thumb = mul(u, g.thumb === 1 ? 1 : -1);          // default: thumb towards the held arm's shoulder
      const rot = deg(mul(n, -1)), tv = rotv([0, -1], rot);
      Object.assign(a, {h: W, rot, flip: dot(tv, thumb) >= 0 ? 1 : -1, hand: 'wrapBack', wrap: false, cuff: a.cuff === undefined ? 1 : a.cuff});
      if (a.z >= T.a.z) a.z = T.a.z - .5;
      A.g = {kind: 'arm', T, t, c, u, n, rs, sc, thumb, o: g};
    } else {
      // hook over the other glove's fingertips: fingers come from the target's palm side, over the tips, curling back
      const tf = gloveFrame(T.a, T.C), fd = rotv([1, 0], tf.rot), Tp = add(T.a.h, mul(fd, (g.at === undefined ? 23 : g.at) * tf.sc));
      let ps = [-fd[1], fd[0]]; if (dot(ps, T.C.tan(1)) < 0) ps = mul(ps, -1); if (g.from === -1) ps = mul(ps, -1);
      const ang = (g.ang === undefined ? 40 : g.ang) * Math.PI / 180, dir = add(mul(ps, -Math.cos(ang)), mul(fd, Math.sin(ang)));
      const rot = deg(dir), flip = dot(rotv([0, 1], rot), mul(fd, -1)) >= 0 ? 1 : -1;
      const K = g.k || [19.5, 4.5], MK = rotv([K[0] * sc, K[1] * sc * flip], rot);
      Object.assign(a, {h: sub(Tp, MK), rot, flip, hand: a.hand && HANDS[a.hand] ? a.hand : 'hook4', wrap: false});
      if (a.z <= T.a.z) a.z = T.a.z + 1;
      A.g = {kind: 'hand', T};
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

  // ---------- the fingers of a wrap grip: four short curved tubes across the held limb, rooted past its far edge (the knuckles
  // show there), tips cut at the near edge so they tuck behind it. Their silhouette casts a tight shadow on the held limb only.
  function wrapFingers(g, side) {
    // index next to the thumb, little finger last. Each finger rises over the far edge (the knuckle), crosses the limb and
    // ends in a round tip a few px over the near outline, as if curling under it. The tip line staggers with the fan:
    // index highest, little finger lowest. Drawn from the little finger so the index is on top.
    const {c, u, n, rs, sc, thumb, o} = g, nB = mul(n, -1), sp = (o.spread || 6.2) * sc;
    let lines = '', sil = '';
    for (let k = 3; k >= 0; k--) {
      const off = (k - 1.5) * sp, along = v => mul(thumb, -v);          // + away from the thumb
      const w = (6.3 - k * .25) * sc, bow = 2.2 * sc, knuckle = (k === 1 || k === 2 ? 1.1 : 0) * sc;
      const root = add(add(c, along(off * .84)), mul(nB, rs + .2 * sc + knuckle));
      const mid = add(add(c, along(off + bow)), mul(nB, rs * .1));
      const end = rs + ow - w / 2 + (.3 + k * 1.6) * sc;              // the fill's round tip lands this far past the outline
      const tip = add(add(c, along(off * 1.2 + bow * .3)), mul(n, end));
      const curl = add(tip, add(mul(n, .8 * sc), along(-1.2 * sc)));    // the last bit turns towards the thumb, under the limb
      const id = ctx.def(smooth([root, add(lerp(root, mid, .5), mul(nB, rs * .12)), mid, tip, curl]));
      lines += tubeLine(ctx, id, w) + tubeFill(ctx, id, w, GLOVE);
      // the knuckle: a short crease across the finger just past the far edge, and a highlight on its lit top
      const kc = add(lerp(root, mid, .32), mul(nB, rs * .05)), ax = mul(along(1), w * .32);
      lines += `<path d="M${pt(sub(kc, ax))} Q${pt(add(kc, mul(n, 1.1 * sc)))} ${pt(add(kc, ax))}" stroke="${GLOVE.core}" stroke-width="${f(1.1 * sc)}"/>`;
      const hl = add(add(root, mul(n, .6 * sc)), mul(LIGHT, w * .22));
      lines += `<path d="M${pt(add(hl, along(-.9 * sc)))} L${pt(add(hl, along(.9 * sc)))}" stroke="#ffffff" stroke-width="${f(1.6 * sc)}"/>`;
      sil += use(id, `fill="none" stroke-width="${f(w + 2 * ow)}" stroke-linecap="round"`);
    }
    return {z: g.T.a.z + .5, svg: G(lines), sil, cast: true, castOn: ['arm' + g.T.a.side], castOff: [1.3, 1.9], key: 'grip' + side};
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
    if (a.watch) { const q = C.at(.86); s += sphere(q, 5, ramp('#7ef0c4'), 2) + `<path d="M${f(q[0])} ${f(q[1] - 2.6)} L${f(q[0])} ${f(q[1])} L${f(q[0] + 2)} ${f(q[1] + 1)}" stroke="${OUT}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`; }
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
    // glove: rotation from the forearm unless the pose says otherwise
    const {rot, flip, sc, dlt} = gloveFrame(a, C);
    let Lh = rotv(LIGHT, -rot); Lh = [Lh[0], Lh[1] * flip];
    const gl = glove(ctx, {...a, cuffRel: dlt * flip}, sc, Lh);
    const tr = `translate(${pt(a.h)}) rotate(${f(rot)}) scale(${f(sc * 100) / 100} ${f(sc * flip * (a.squash || 1) * 100) / 100})`;
    const hsil = `<g transform="${tr}">${gloveSil({...a, cuffRel: dlt * flip}, sc, ow)}</g>`;
    parts.push({z: a.z, svg: s + `<g transform="${tr}">${gl.back}</g>`, sil: sil + hsil, cast: a.cast === false ? false : (front || p.cast || !!A.g), recv: !!A.held || recvList.includes(a.side) || recvList.includes('arm' + a.side), key: 'arm' + a.side,
      ...(A.g && A.g.kind === 'hand' ? {castOff: [1.6, 2.2]} : {})});
    if (A.g && A.g.kind === 'arm') parts.push(wrapFingers(A.g, a.side));
    if (gl.front) parts.push({z: a.wrapZ || 60, svg: `<g transform="${tr}">${gl.front}</g>`, sil: hsil, cast: true, key: 'wrap' + a.side});
  }

  // ---------- head
  {
    const s = D.R / 14, lw = ow / s, Lh = rotv(LIGHT, -(p.tilt || 0));
    const hp = headPieces(ctx, {hair: o.hair, hood: top && top.hood ? top.colour : null, acc}, fl, yaw, Lh, lw);
    const T = `translate(${pt(p.head)}) rotate(${f(p.tilt || 0)}) scale(${f(s * 1000) / 1000})`;
    let h = sphere([0, 0], 14, SK, lw, {L: Lh});
    h += `<ellipse cx="${f(-5 + Lh[0] * 2)}" cy="${f(-7.6 + Lh[1] * 1.5)}" rx="3.6" ry="1.8" transform="rotate(-32 -5 -7.6)" fill="${SK.spec}" opacity=".9"/>`;
    h += face(F, fl, yaw, pitch);
    if (hp.back) parts.push({z: 29, svg: `<g transform="${T}">${hp.back}</g>`, key: 'headBack'});
    const hc = add(p.head, [-1, 2]);
    parts.push({z: 40, svg: `<g transform="${T}">${h}${hp.front}</g>`, sil: `<circle cx="${f(hc[0])}" cy="${f(hc[1])}" r="${f(D.R - 2)}"/>`, cast: true, key: 'head'});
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

// ============================================================ the tray icon: its own drawing, 24 x 24
// a head and a stub of body in the top colour; one crescent of shade; thick line; one face per state
const TRAY = {
  fresh: {eyes: 'open', mouth: 'big'}, slump: {eyes: 'droopy', mouth: 'flat', tilt: 22, dy: 1.4}, due: {eyes: 'wide', mouth: 'o', brows: 'up', tilt: -8},
  late: {eyes: 'worried', mouth: 'wobbly', brows: 'worried', sweat: true}, held: {eyes: 'sleepy', mouth: 'shush', phones: true}, brk: {eyes: 'happy', mouth: 'big'},
};
function renderTray(state, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn, fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  fl.lid = fl.body;
  const S = TRAY[state], lw = 1.5;
  const band = o.top ? o.top.colour : null, BR = band ? ramp(band) : SK;
  const id = opts.idp || ('t' + (SERIAL++).toString(36) + '_');
  let r = '';
  // the body stub
  r += `<path d="M4.6 25 Q4.6 18.6 12 18.6 Q19.4 18.6 19.4 25" fill="${BR.mid}" stroke="${OUT}" stroke-width="${lw}"/>`;
  r += `<path d="M6.4 25 Q6.6 20.4 11.4 20" fill="none" stroke="${BR.light}" stroke-width="1.6" stroke-linecap="round"/>`;
  // head: line, shade, body, one light
  const s = 9.4 / 14, l = lw / s;
  let h = `<circle r="${f(14 + l)}" fill="${OUT}"/><circle r="14" fill="${SK.core}"/><circle cx="-1.6" cy="-2" r="11.6" fill="${SK.base}"/><ellipse cx="-5.4" cy="-7.6" rx="3.4" ry="2" transform="rotate(-32 -5.4 -7.6)" fill="${SK.spec}"/>`;
  h += face({...S, blush: true, blushy: true}, fl, 0, 0).replace(/stroke-width="1\.[0-9]"/g, 'stroke-width="2.3"');
  if (S.phones) h += `<path d="M-15.6 2 C-16 -22 16 -22 15.6 2" fill="none" stroke="${OUT}" stroke-width="4.6"/><rect x="-20" y="-4" width="7" height="10" rx="3" fill="#7ef0c4" stroke="${OUT}" stroke-width="2"/><rect x="13" y="-4" width="7" height="10" rx="3" fill="#7ef0c4" stroke="${OUT}" stroke-width="2"/>`;
  r += `<g transform="translate(12 ${f(10.2 + (S.dy || 0))}) rotate(${S.tilt || 0}) scale(${f(s * 1000) / 1000})">${h}</g>`;
  if (S.sweat) r += `<path d="M21.2 1.4 C22.4 3.2 22.8 4.2 22.8 4.8 A1.6 1.6 0 0 1 19.6 4.8 C19.6 4.2 20 3.2 21.2 1.4Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width=".6"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${r}</svg>`;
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

return {render, renderTray, demoTube, renderBust, mirror, ramp, curve, POSES: P, OUTFITS, FLAV, TOPS, BOTTOMS, HANDS, DIM, LIGHT, W, H, GROUND,
  addPoses, arm, leg, legs, SPINE0, _prims: {tube, blob, sphere, Ctx, ribbon, smooth}};
});
