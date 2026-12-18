/* Noodle, round 2: a 2.5D vector rig.
   render(pose, outfit, opts) -> one static SVG string with every colour baked in.
   No script, no CSS, no filters, no external references: gradients, clip paths and masks only, all by local id.
   Runs in the browser (window.NoodleRig) and in Node / gjs (module.exports). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NoodleRig = api;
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
// a closed shape along a curve from t0 to t1 with a half-width profile. Ends: 'flat', 'arc' (bulges like the near rim of a cylinder), 'round'.
function ribbon(C, t0, t1, hw, o = {}) {
  const k = o.steps || 12, Lp = [], Rp = [];
  const hl = o.left || hw, hr = o.right || hw;
  for (let i = 0; i <= k; i++) {
    const t = t0 + (t1 - t0) * i / k, p = C.at(t), tg = C.tan(t), nn = [-tg[1], tg[0]];
    Lp.push(add(p, mul(nn, hl(t)))); Rp.push(sub(p, mul(nn, hr(t))));
  }
  const bulge = (t, amt) => { const tg = C.tan(t); const dir = tg[1] >= -.3 ? tg : mul(tg, -1); return mul(dir, amt); };
  const cap = (a, b, t, kind, amt, sign) => {
    if (kind === 'flat') return 'L' + pt(b);
    const m = lerp(a, b, .5), w = len(sub(a, b));
    const bl = kind === 'round' ? mul(C.tan(t), sign * w * .66) : bulge(t, (amt === undefined ? w * .22 : amt) * 2);
    return 'Q' + pt(add(m, bl)) + ' ' + pt(b);
  };
  const Rr = Rp.slice().reverse();
  return 'M' + pt(Lp[0]) + smoothTail(Lp) + cap(Lp[k], Rp[k], t1, o.end || 'arc', o.endBulge, 1) + smoothTail(Rr) + cap(Rp[0], Lp[0], t0, o.start || 'flat', o.startBulge, -1) + 'Z';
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
  const cr = a.cuffRel || 0, Lc = rotv(L, -cr);
  let s = `<g transform="rotate(${f(cr)})">` + blob(ctx, CUFF, GLOVE, 12, {L: Lc, ow}).svg + `<path d="M-5.4 -6.6 Q-6 0 -5.4 6.6" stroke="${GLOVE.core}" stroke-width="1.2"/></g>`;
  s += tubeLine(ctx, pp.i, pp.w, {L, ow});
  // fingers merge into one mitten: all their lines, then all their fills, then thin creases between them
  s += unders.map(q => tubeLine(ctx, q.i, q.w, {L, ow})).join('') + unders.map(q => tubeFill(ctx, q.i, q.w, GLOVE, {L})).join('');
  if (shape.creases) s += crease(shape.creases, OUT, f(ow * .55));
  s += tubeFill(ctx, pp.i, pp.w, GLOVE, {L});
  if (shape.back === 'stitch' && !a.palmSide) s += `<path d="M8.4 -3.8 L13 -3.4 M8.8 0 L13.6 0 M8.4 3.8 L13 3.4" stroke="${GLOVE.core}" stroke-width="1.3"/>`;
  if (shape.back === 'crease' || a.palmSide) s += `<path d="M5 5.6 Q11 4.4 12.6 -4.6" stroke="${GLOVE.core}" stroke-width="1.5"/>`;
  let ov = overs.map(q => tubeLine(ctx, q.i, q.w, {L, ow}) + tubeFill(ctx, q.i, q.w, GLOVE, {L})).join('');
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
  return `<path d="${CUFF}" transform="rotate(${f(a.cuffRel || 0)})" stroke-width="${f(2 * o)}" stroke-linejoin="round"/>` + ps.map(q => `<path d="${smooth(q.p.length === 2 ? [q.p[0], lerp(q.p[0], q.p[1], .5), q.p[1]] : q.p)}" fill="none" stroke-width="${f(q.w + 2 * o)}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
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
  tee:    {t0: -.02, t1: .8, body: [[0, 2.4], [.8, 3.6]], neck: 'crew', sleeve: {t1: .3, hw: [[0, 3.6], [.3, 5.6]]}, hem: 'arc'},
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

// ============================================================ poses (data). Canvas 200 x 250, ground at 240.
// spine: neck..pelvis joints. arms: s shoulder, e elbow, h wrist; z < 30 behind the body, > 40 in front of the face.
// turn: -1..1, the body's yaw (+ = facing screen right). Hands: shape, rot (deg), flip (thumb side), size, wrap.
const SPINE0 = [[100, 64], [99, 104], [101, 160]];
const arm = (side, s, e, h, o = {}) => ({side, s, e, h, z: side === 'L' ? 12 : 13, ...o});
const legs = (dx = 0, o = {}) => [
  {side: 'L', hip: [93 + dx, 166], knee: [91 + dx, 200], foot: [88 + dx, 233], dir: -1, z: 20},
  {side: 'R', hip: [108 + dx, 166], knee: [110 + dx, 200], foot: [113 + dx, 233], dir: 1, z: 21}];
const P = {};
P.neutral = {spine: [[104, 66], [96, 106], [102, 160]], head: [106, 43], tilt: 7, turn: .28,
  arms: [arm('L', [86, 86], [68, 120], [74, 150], {hand: 'relax', rot: 80, flip: -1}), arm('R', [113, 84], [130, 118], [124, 150], {hand: 'relax', rot: 100, flip: 1})],
  legs: legs(), face: {eyes: 'open', mouth: 'smile', look: [1, 0]}};
P.fresh = {spine: [[100, 62], [101, 102], [99, 160]], head: [100, 39], tilt: -4, turn: .12,
  arms: [arm('L', [87, 84], [54, 110], [76, 134], {hand: 'fist', rot: 24, flip: -1, z: 12}), arm('R', [113, 84], [146, 110], [124, 134], {hand: 'fist', rot: 156, flip: 1, z: 13})],
  legs: [{side: 'L', hip: [93, 166], knee: [86, 200], foot: [80, 233], dir: -1, z: 20}, {side: 'R', hip: [108, 166], knee: [115, 200], foot: [121, 233], dir: 1, z: 21}],
  face: {eyes: 'open', mouth: 'big', brows: 'up'}, props: [{t: 'spark', p: [152, 30], s: .9}, {t: 'spark', p: [44, 56], s: .6, c: '#7ef0c4'}]};
P.slump = {spine: [[124, 108], [86, 128], [90, 170]], head: [130, 92], tilt: 34, turn: .2, pitch: .2,
  arms: [arm('L', [96, 120], [82, 150], [92, 176], {hand: 'open', rot: 70, flip: -1, z: 12}), arm('R', [112, 122], [128, 150], [124, 178], {hand: 'open', rot: 100, flip: 1, z: 52})],
  legs: [{side: 'L', hip: [86, 176], knee: [80, 204], foot: [84, 233], dir: -1, z: 20}, {side: 'R', hip: [100, 176], knee: [108, 204], foot: [110, 233], dir: 1, z: 21}],
  face: {eyes: 'droopy', mouth: 'flat'}, props: [{t: 'lines', pts: [[150, 70], [156, 66], [162, 70]]}, {t: 'lines', pts: [[154, 80], [160, 76], [166, 80]]}]};
P.due = {spine: [[98, 66], [103, 106], [99, 160]], head: [95, 43], tilt: -8, turn: -.25, pitch: -.1,
  arms: [arm('L', [87, 88], [64, 112], [80, 132], {hand: 'fist', rot: 30, flip: -1, z: 12}), arm('R', [113, 86], [136, 62], [134, 26], {hand: 'point', rot: -92, flip: 1, z: 13})],
  legs: legs(), face: {eyes: 'wide', mouth: 'o', brows: 'up', look: [1, -2]}, props: [{t: 'q', p: [160, 22]}, {t: 'lines', pts: [[150, 52], [158, 48]], c: '#ffc95c'}, {t: 'lines', pts: [[152, 64], [160, 64]], c: '#ffc95c'}]};
P.late = {spine: [[100, 70], [98, 108], [101, 162]], head: [100, 47], tilt: 0, turn: 0,
  arms: [arm('L', [87, 88], [44, 84], [66, 52], {hand: 'open', rot: -60, flip: 1, z: 42, cast: false}), arm('R', [113, 88], [156, 84], [134, 52], {hand: 'open', rot: -120, flip: -1, z: 43, cast: false})],
  legs: [{side: 'L', hip: [93, 168], knee: [100, 202], foot: [84, 233], dir: -1, z: 20}, {side: 'R', hip: [108, 168], knee: [101, 202], foot: [117, 233], dir: 1, z: 21}],
  face: {eyes: 'worried', mouth: 'wobbly', brows: 'worried'},
  props: [{t: 'sweat', p: [58, 26], s: 1.4, r: -20}, {t: 'sweat', p: [146, 18], s: 1.2, r: 25}, {t: 'sweat', p: [154, 60], s: .9, r: 30},
          {t: 'lines', pts: [[82, 10], [78, 2]], c: '#ff6f61'}, {t: 'lines', pts: [[100, 7], [100, -1]], c: '#ff6f61'}, {t: 'lines', pts: [[118, 10], [122, 2]], c: '#ff6f61'}]};
P.held = {spine: [[100, 64], [98, 104], [101, 160]], head: [101, 41], tilt: -5, turn: .2, acc: 'headphones',
  arms: [arm('L', [87, 84], [77, 122], [81, 154], {hand: 'open', rot: 96, flip: -1}), arm('R', [113, 86], [136, 122], [112, 74], {hand: 'point', rot: -96, flip: -1, z: 52, size: .95})],
  legs: legs(), face: {eyes: 'sleepy', mouth: 'shush'},
  props: [{t: 'lines', pts: [[148, 36], [153, 40], [148, 44]], c: '#7ef0c4'}, {t: 'lines', pts: [[155, 31], [163, 40], [155, 49]], c: '#7ef0c4'}]};
P.brk = {spine: [[100, 70], [103, 108], [100, 162]], head: [99, 46], tilt: -6, turn: -.15,
  arms: [arm('L', [87, 88], [56, 66], [44, 34], {hand: 'palm', rot: -112, flip: 1, palmSide: true}), arm('R', [113, 88], [146, 66], [158, 34], {hand: 'palm', rot: -68, flip: -1, palmSide: true})],
  legs: [{side: 'L', hip: [93, 168], knee: [91, 202], foot: [88, 233], dir: -1, z: 20}, {side: 'R', hip: [108, 168], knee: [130, 186], foot: [140, 210], dir: 1, z: 21}],
  face: {eyes: 'happy', mouth: 'big'}, props: [{t: 'spark', p: [32, 76], s: .8}, {t: 'spark', p: [170, 84], s: .7, c: '#7ef0c4'}, {t: 'spark', p: [100, 10], s: .6}]};

// ---- stretches (authored for the left; {side:'R'} mirrors the joints and keeps the light)
P.neck = {spine: [[94, 70], [99, 106], [101, 160]], head: [80, 52], tilt: -30, turn: .1,
  arms: [arm('R', [113, 86], [160, 52], [100, 22], {hand: 'flat', rot: 196, flip: 1, z: 46, palmSide: true}), arm('L', [87, 86], [74, 124], [79, 156], {hand: 'open', rot: 96, flip: -1})],
  legs: legs(), face: {eyes: 'shut', mouth: 'smile', brows: 'soft'}, cast: true,
  props: [{t: 'arc', pts: [[128, 12], [140, 2], [150, 12]], c: '#7ef0c4', arrow: true}]};
P.neckDown = {spine: [[100, 74], [101, 108], [101, 160]], head: [100, 60], tilt: 0, turn: 0, pitch: .45,
  arms: [arm('L', [87, 90], [74, 126], [80, 158], {hand: 'open', rot: 96, flip: -1}), arm('R', [113, 90], [126, 126], [120, 158], {hand: 'open', rot: 84, flip: 1})],
  legs: legs(), face: {eyes: 'shut', mouth: 'smile', brows: 'soft'}};
// shoulder: the near arm goes straight across the chest, the far forearm hooks it in at the elbow
P.shoulder = {spine: [[99, 66], [101, 106], [100, 160]], head: [95, 43], tilt: -6, turn: -.42,
  arms: [
    arm('R', [112, 88], [80, 92], [40, 92], {hand: 'open', rot: 182, flip: 1, z: 48, size: 1.02}),
    arm('L', [86, 92], [66, 134], [66, 100], {hand: 'hook', rot: -64, flip: 1, z: 50, wrap: true}),
  ],
  legs: legs(), face: {eyes: 'open', mouth: 'flat', brows: 'focus', look: [-2, 1]}, cast: true,
  props: [{t: 'arc', pts: [[28, 112], [42, 120], [58, 116]], c: '#7ef0c4', arrow: true}]};
P.wrist = {spine: [[92, 66], [90, 106], [96, 160]], head: [87, 43], tilt: 6, turn: .6, pitch: .04,
  arms: [
    arm('R', [102, 86], [136, 84], [166, 84], {hand: 'palm', rot: -110, flip: -1, z: 8, size: 1.04, palmSide: true}),
    arm('L', [88, 90], [114, 74], [134, 58], {hand: 'hook', rot: -16, flip: 1, z: 50, size: 1.02, wrap: true}),
  ],
  legs: legs(-6), face: {eyes: 'squeeze', mouth: 'grit', brows: 'focus'}, cast: true, recv: ['R'],
  props: [{t: 'arc', pts: [[180, 30], [190, 44], [186, 60]], c: '#7ef0c4', arrow: true}]};
P.reach = {spine: [[100, 74], [100, 114], [100, 160]], head: [100, 50], tilt: 0, turn: 0,
  arms: [arm('L', [88, 92], [62, 60], [70, 24], {hand: 'open', rot: -96, flip: -1}), arm('R', [112, 92], [138, 60], [130, 24], {hand: 'open', rot: -84, flip: 1})],
  legs: legs(), face: {eyes: 'happy', mouth: 'big'},
  props: [{t: 'spark', p: [40, 40], s: .8}, {t: 'spark', p: [164, 30], s: .65, c: '#7ef0c4'}]};
P.reachMid = {spine: [[100, 68], [100, 108], [100, 160]], head: [100, 45], tilt: 0, turn: 0,
  arms: [arm('L', [88, 88], [58, 90], [28, 76], {hand: 'open', rot: -160, flip: -1}), arm('R', [112, 88], [142, 90], [172, 76], {hand: 'open', rot: -20, flip: 1})],
  legs: legs(), face: {eyes: 'open', mouth: 'smile'}};
// side bend: the whole tube becomes a C. This is the pose only a noodle can do.
P.side = {spine: [[64, 82], [92, 108], [101, 160]], head: [50, 64], tilt: -42, turn: .1,
  arms: [arm('R', [76, 94], [82, 46], [36, 20], {hand: 'open', rot: -150, flip: 1, z: 13}), arm('L', [92, 112], [70, 140], [92, 150], {hand: 'fist', rot: 10, flip: -1, z: 11})],
  legs: [{side: 'L', hip: [93, 166], knee: [88, 200], foot: [82, 233], dir: -1, z: 20}, {side: 'R', hip: [108, 166], knee: [114, 200], foot: [120, 233], dir: 1, z: 21}],
  face: {eyes: 'shut', mouth: 'smile', brows: 'soft'}, props: [{t: 'arc', pts: [[120, 60], [128, 38], [116, 22]], c: '#7ef0c4', arrow: true}]};
P.seated = {spine: [[90, 102], [92, 138], [96, 180]], head: [92, 80], tilt: 4, turn: .45, chair: [96, 184],
  arms: [arm('R', [100, 120], [112, 154], [134, 170], {hand: 'open', rot: 30, flip: 1, z: 8}), arm('L', [86, 122], [98, 158], [124, 174], {hand: 'open', rot: 24, flip: 1, z: 52})],
  legs: [{side: 'R', hip: [102, 184], knee: [142, 182], foot: [144, 233], dir: 1, z: 22}, {side: 'L', hip: [94, 188], knee: [134, 188], foot: [134, 233], dir: 1, z: 36}],
  face: {eyes: 'open', mouth: 'flat', look: [2, 0]}, cast: true};
P.standing = {spine: [[134, 66], [133, 106], [134, 160]], head: [134, 43], tilt: 0, turn: .1, chair: [40, 184],
  arms: [arm('L', [120, 86], [94, 76], [86, 48], {hand: 'palm', rot: -116, flip: 1, palmSide: true}), arm('R', [148, 86], [174, 76], [182, 48], {hand: 'palm', rot: -64, flip: -1, palmSide: true})],
  legs: legs(34), face: {eyes: 'happy', mouth: 'big'}, props: [{t: 'spark', p: [102, 24], s: .7}, {t: 'spark', p: [176, 20], s: .55, c: '#7ef0c4'}]};
P.look = {spine: [[96, 66], [96, 104], [99, 160]], head: [96, 43], tilt: -3, turn: .6, pitch: -.12,
  arms: [arm('R', [106, 86], [138, 70], [104, 30], {hand: 'flat', rot: 18, flip: -1, z: 46, size: 1.02}), arm('L', [88, 88], [72, 124], [80, 150], {hand: 'fist', rot: 20, flip: -1, z: 10})],
  legs: legs(-2), face: {eyes: 'open', mouth: 'smile', look: [3, -1]}, window: [150, 10], cast: true};

// the bust for 48 px and the 24 / 16 tray icon use their own simplified drawings below

// ============================================================ mirroring: flip the joints, keep the light
function mirror(p) {
  const mx = q => [W - q[0], q[1]];
  const r = JSON.parse(JSON.stringify(p));
  r.spine = p.spine.map(mx); r.head = mx(p.head); r.tilt = -(p.tilt || 0); r.turn = -(p.turn || 0);
  if (p.chair) r.chair = mx(p.chair); if (p.window) r.window = [W - p.window[0] - 54, p.window[1]];
  r.mirrored = !p.mirrored;
  r.arms = p.arms.map(a => ({...a, side: a.side === 'L' ? 'R' : 'L', s: mx(a.s), e: mx(a.e), h: mx(a.h),
    rot: a.rot === undefined ? undefined : 180 - a.rot, flip: a.flip === undefined ? undefined : -a.flip}));
  r.legs = p.legs.map(l => ({...l, side: l.side === 'L' ? 'R' : 'L', hip: mx(l.hip), knee: mx(l.knee), foot: mx(l.foot), dir: -l.dir}));
  if (p.recv) r.recv = p.recv.map(s => s === 'L' ? 'R' : 'L');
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

  // ---------- torso: skin tube, then the bottom's seat, then the top
  // with a bottom on, the skin tube stops early so its round end cap stays inside the seat instead of poking out between the legs
  const torsoD = bot ? spine.part(0, 1 + 3 / spine.total - (D.W / 2 + ow) / spine.total, 14) : spine.d;
  let tsvg = tube(ctx, torsoD, D.W, SK, {spec: spine.part(.1, .22, 5)});
  let tsil = `<use xlink:href="#${ctx.def(torsoD)}" fill="none" stroke-width="${f(D.W + 2 * ow)}" stroke-linecap="round"/>`;
  const sideL = sideLight(spine, .5);
  if (bot) {
    const hw = prof(D.W / 2 + 2.2);
    const d = ribbon(spine, bot.seat[0], bot.seat[1], hw, {start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 5});
    const R = ramp(bot.colour);
    tsvg += blob(ctx, d, R, D.W + 4, {dir: sideL}).svg;
    tsil += `<path d="${d}" stroke-width="${f(2 * ow)}"/>`;
    if (bot.bib) { // dungarees: the bib and straps are drawn after the top, below
    }
  }
  if (top) {
    const hw = t => D.W / 2 + prof(top.body)(t);
    const d = ribbon(spine, top.t0, top.t1, hw, {start: top.neck === 'crew' || top.neck === 'collar' ? 'arc' : 'flat', startBulge: top.neck === 'crew' ? 4 : 2, end: 'arc', endBulge: top.style === 'rain' ? 5 : 3.2});
    let inner = '';
    if (top.stripes) {
      const SR = ramp(top.stripe), sl = sideLight(spine, .45);
      // each stripe is a ribbon on the same spine and is shaded with the same slide, so the shade lines up across stripes
      for (const t of top.stripes) inner += blob(ctx, ribbon(spine, t, t + .07, hw, {start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 2.6}), SR, D.W + 6, {dir: sl, noLine: true}).svg;
    }
    if (top.print) { const c = spine.at(.3), x = c[0] + yaw * 12; inner += `<g transform="translate(${f(x)} ${f(c[1])}) scale(${f(Math.cos(yaw))} 1)"><circle r="5.2" fill="${top.print}"/><circle r="2.2" fill="${top.colour}"/><path d="M-3 -3.6 A5.2 5.2 0 0 1 3.2 -3.4" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/></g>`; }
    tsvg += blob(ctx, d, TR, D.W + 8, {dir: sideL, inner}).svg;
    tsil += `<path d="${d}" stroke-width="${f(2 * ow)}"/>`;
    if (top.rib) { // ribbed hem
      const R2 = ramp(mix(top.colour, '#3a1530', .12)), t1 = top.t1;
      const rd = ribbon(spine, t1 - top.rib, t1, t => hw(t) - .6, {start: 'arc', startBulge: 3, end: 'arc', endBulge: 3.2});
      const ribs = Array.from({length: 7}, (_, i) => { const q = spine.at(t1 - top.rib / 2), x = q[0] + (i - 3) * 4.6 + yaw * 6; return `<path d="M${f(x)} ${f(q[1] - 3)} L${f(x)} ${f(q[1] + 4)}" stroke="${R2.core}" stroke-width=".9" opacity=".6"/>`; }).join('');
      tsvg += blob(ctx, rd, R2, D.W + 8, {dir: sideL, inner: ribs}).svg;
    }
    if (top.neck === 'roll') {
      const q = spine.at(top.t0 + .05), R2 = ramp(top.colour);
      tsvg += blob(ctx, `M${f(q[0] - 15)} ${f(q[1] - 5)} Q${f(q[0])} ${f(q[1] - 10)} ${f(q[0] + 15)} ${f(q[1] - 5)} Q${f(q[0] + 18)} ${f(q[1] + 3)} ${f(q[0] + 14)} ${f(q[1] + 7)} Q${f(q[0])} ${f(q[1] + 11)} ${f(q[0] - 14)} ${f(q[1] + 7)} Q${f(q[0] - 18)} ${f(q[1] + 3)} ${f(q[0] - 15)} ${f(q[1] - 5)}Z`, R2, 34, {}).svg;
    }
    if (top.neck === 'collar') {
      const q = spine.at(top.t0 + .04), R2 = ramp(mix(top.colour, '#ffffff', .1));
      for (const sx of [-1, 1]) tsvg += blob(ctx, `M${f(q[0] + yaw * 6)} ${f(q[1] + 2)} L${f(q[0] + sx * 17)} ${f(q[1] - 3)} Q${f(q[0] + sx * 18)} ${f(q[1] + 8)} ${f(q[0] + sx * 9)} ${f(q[1] + 13)}Z`, R2, 14, {}).svg;
    }
    if (top.pocket) {
      const c = spine.at(.68), tg = spine.tan(.68), ang = Math.atan2(tg[1], tg[0]) * 180 / Math.PI - 90, R2 = ramp(mix(top.colour, '#3a1530', .08));
      tsvg += `<g transform="translate(${f(c[0] + yaw * 9)} ${f(c[1])}) rotate(${f(ang)}) scale(${f(Math.max(.6, Math.cos(yaw)))} 1)">` + blob(ctx, 'M-12 -7 L12 -7 L15.5 8 Q0 10.4 -15.5 8Z', R2, 18, {L: rotv(LIGHT, -ang), ow: ow * .8}).svg + '</g>';
    }
    if (top.strings) {
      const q = spine.at(.04);
      for (const sx of [-1, 1]) { const x = q[0] + sx * 5 + yaw * 7; tsvg += tube(ctx, `M${f(x)} ${f(q[1])} Q${f(x + sx * .8)} ${f(q[1] + 12)} ${f(x + sx * .2)} ${f(q[1] + 22)}`, 2.4, ramp('#fff2e0'), {ow: 1.2}); }
    }
    if (top.buttons) for (const t of top.buttons) { const q = spine.at(t), tg = spine.tan(t); tsvg += sphere(add(q, [yaw * 10 + tg[0] * 0, 0]), 2.6, ramp('#3d6b8f'), 1.3); }
  }
  if (bot && bot.bib) {
    const R = ramp(bot.colour), q0 = spine.at(.36), q1 = spine.at(.78), x = yaw * 6;
    tsvg += blob(ctx, `M${f(q0[0] - 12 + x)} ${f(q0[1])} L${f(q0[0] + 12 + x)} ${f(q0[1])} L${f(q1[0] + 15 + x)} ${f(q1[1])} L${f(q1[0] - 15 + x)} ${f(q1[1])}Z`, R, 26, {dir: sideL, inner: `<path d="M${f(q0[0] - 6 + x)} ${f(q0[1] + 8)} h12 v7 q-6 3 -12 0Z" fill="none" stroke="${R.core}" stroke-width="1.1"/>`}).svg;
    const top0 = spine.at(.02);
    for (const sx of [-1, 1]) tsvg += tube(ctx, `M${f(q0[0] + sx * 9 + x)} ${f(q0[1] + 1)} Q${f(q0[0] + sx * 12 + x)} ${f((q0[1] + top0[1]) / 2)} ${f(top0[0] + sx * 12 + x * .5)} ${f(top0[1] - 2)}`, 4.4, R, {ow: ow * .8}) +
      sphere([q0[0] + sx * 9 + x, q0[1] + 2], 2, ramp('#ffd54a'), 1);
  }
  parts.push({z: 30, svg: tsvg, sil: tsil, recv: true, key: 'torso'});

  // ---------- legs
  for (const l of p.legs || []) {
    const C = curve([l.hip, l.knee, l.foot]);
    let s = tube(ctx, C.d, D.legW, SK, {});
    if (bot) {
      const R = ramp(bot.colour), hw = prof(bot.leg.hw), lw = t => D.legW / 2 + hw(t);
      s += blob(ctx, ribbon(C, -.06, bot.leg.t1, lw, {end: 'arc', endBulge: 2.4}), R, D.legW + 9, {dir: sideLight(C, .5)}).svg;
      if (bot.turnup) s += blob(ctx, ribbon(C, bot.leg.t1 - .1, bot.leg.t1 + .005, t => lw(t) + .9, {start: 'arc', startBulge: 2, end: 'arc', endBulge: 2.4}), ramp(mix(bot.colour, '#ffffff', .12)), D.legW + 9, {dir: sideLight(C, .5)}).svg;
    }
    const sk = (o.shoes && o.shoes.kind) || 'sneaker', sc = (o.shoes && o.shoes.colour) || '#ff6f61';
    const fs = 1.05 + (l.z > 20 ? .04 : 0);
    const footL = [LIGHT[0] * l.dir, LIGHT[1]];
    s += `<g transform="translate(${pt(l.foot)}) scale(${f(l.dir * fs * 100) / 100} ${f(fs * 100) / 100})">${shoe(ctx, sk, sc, ow / fs, footL)}</g>`;
    parts.push({z: l.z, svg: s, key: 'leg' + l.side});
  }

  // ---------- arms and gloves
  for (const a of p.arms) {
    const C = curve([a.s, a.e, a.h]);
    const front = a.z > 30;
    let s = tube(ctx, C.d, D.armW, SK, {spec: C.total > 50 ? C.part(.12, .3, 4) : null});
    let sil = `<use xlink:href="#${ctx.def(C.d)}" fill="none" stroke-width="${f(D.armW + 2 * ow)}" stroke-linecap="round"/>`;
    if (top && top.sleeve) {
      const sv = top.sleeve, hw = prof(sv.hw), lw = t => D.armW / 2 + hw(t), dirL = sideLight(C, .3);
      const sd = ribbon(C, -.02, sv.t1, lw, {end: 'arc', endBulge: 2.2});
      let inner = '';
      if (top.stripes) for (const t of [.3, .55]) inner += blob(ctx, ribbon(C, t, t + .1, lw, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 1.6}), ramp(top.stripe), D.armW + 9, {dir: dirL, noLine: true}).svg;
      s += blob(ctx, sd, TR, D.armW + 9, {dir: dirL, inner}).svg;
      if (sv.rib) s += blob(ctx, ribbon(C, sv.t1 - sv.rib, sv.t1, t => lw(t) - .4, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 2}), ramp(mix(top.colour, '#3a1530', .12)), D.armW + 8, {dir: dirL}).svg;
      sil += `<path d="${sd}" stroke-width="${f(2 * ow)}"/>`;
    }
    if (a.watch) { const q = C.at(.86); s += sphere(q, 5, ramp('#7ef0c4'), 2) + `<path d="M${f(q[0])} ${f(q[1] - 2.6)} L${f(q[0])} ${f(q[1])} L${f(q[0] + 2)} ${f(q[1] + 1)}" stroke="${OUT}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`; }
    // a front arm grows out of the body: fade its root inside the torso so there is no blob at the shoulder
    if (front) {
      const fade = ctx.raw(i => `<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${f(a.s[0])}" cy="${f(a.s[1])}" r="${f(D.armW + 6)}"><stop offset=".55" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>`);
      const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><circle cx="${f(a.s[0])}" cy="${f(a.s[1])}" r="${f(D.armW + 6)}" fill="url(#${fade})"/></mask>`);
      s = `<g mask="url(#${m})">${s}</g>`;
    }
    // glove: rotation from the forearm unless the pose says otherwise
    const tg = C.tan(1), rot = a.rot !== undefined ? a.rot : Math.atan2(tg[1], tg[0]) * 180 / Math.PI;
    const flip = a.flip !== undefined ? a.flip : (a.side === 'L' ? 1 : -1), sc = D.glove * (a.size || 1);
    let Lh = rotv(LIGHT, -rot); Lh = [Lh[0], Lh[1] * flip];
    const fa = Math.atan2(tg[1], tg[0]) * 180 / Math.PI;
    let dlt = ((fa - rot + 540) % 360) - 180; dlt = Math.max(-70, Math.min(70, dlt)) * .75;
    const gl = glove(ctx, {...a, cuffRel: dlt * flip}, sc, Lh);
    const tr = `translate(${pt(a.h)}) rotate(${f(rot)}) scale(${f(sc * 100) / 100} ${f(sc * flip * 100) / 100})`;
    const hsil = `<g transform="${tr}">${gloveSil({...a, cuffRel: dlt * flip}, sc, ow)}</g>`;
    parts.push({z: a.z, svg: s + `<g transform="${tr}">${gl.back}</g>`, sil: sil + hsil, cast: a.cast === false ? false : (front || p.cast), recv: (p.recv || []).includes(a.side), key: 'arm' + a.side});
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
    parts.push({z: 40, svg: `<g transform="${T}">${h}${hp.front}</g>`, sil: `<circle cx="${pt(p.head).replace(' ', '" cy="')}" r="${f(D.R + ow)}"/>`, cast: true, key: 'head'});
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
    const casters = parts.filter(c => c.cast && c.z > q.z && c.silId && c !== q && !(q.key === 'torso' && c.key === 'head' && false));
    if (!casters.length) continue;
    const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><use xlink:href="#${q.silId}" fill="#fff" stroke="#fff"/></mask>`);
    body += `<g mask="url(#${m})"><g opacity="${SHADOW_OP}" transform="translate(${pt(CAST)})">${casters.map(c => use(c.silId, `fill="${SHADOW_INK}" stroke="${SHADOW_INK}"`)).join('')}</g></g>`;
  }
  // the ground: one soft shadow under the figure and a darker contact under each shoe
  let ground = '';
  if (!opts.noGround) {
    const feet = (p.legs || []).map(l => l.foot).filter(q => q[1] > 220);
    const cx = feet.length ? (Math.min(...feet.map(q => q[0])) + Math.max(...feet.map(q => q[0]))) / 2 : 100;
    const g = ctx.raw(i => `<radialGradient id="${i}"><stop offset="0" stop-color="${SHADOW_INK}" stop-opacity=".42"/><stop offset=".6" stop-color="${SHADOW_INK}" stop-opacity=".2"/><stop offset="1" stop-color="${SHADOW_INK}" stop-opacity="0"/></radialGradient>`);
    ground += `<ellipse cx="${f(cx + 6)}" cy="${GROUND + 1}" rx="52" ry="8" fill="url(#${g})"/>`;
    for (const q of feet) ground += `<ellipse cx="${f(q[0] + 2)}" cy="${GROUND}" rx="12" ry="2.6" fill="${SHADOW_INK}" opacity=".35"/>`;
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

return {render, renderTray, demoTube, renderBust, mirror, ramp, curve, POSES: P, OUTFITS, FLAV, TOPS, BOTTOMS, HANDS, DIM, LIGHT, W, H,
  _prims: {tube, blob, sphere, Ctx, ribbon, smooth}};
});
