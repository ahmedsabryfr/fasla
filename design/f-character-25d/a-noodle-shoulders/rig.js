/* Noodle, round 2: a 2.5D vector rig, with the hands of hands.js.
   render(pose, outfit, opts) -> one static SVG string with every colour baked in.
   No script, no CSS, no filters, no external references: gradients, clip paths and masks only, all by local id.
   Runs in the browser (window.NoodleRig) and in Node / gjs (module.exports).
   This copy is the shoulders round: opts.body picks how far the upper body changes to carry the arms ('tube' | 'soft' |
   'free', see BODY), arms taper, and an arm that leaves the flank is shaded as one form with the torso (see THE UNION). */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./hands.js') : root.NoodleHands);
  if (node) {
    // Node: load the pose files that a page loads with <script> tags after this one. poses/_test.js is opt-in.
    module.exports = api;
    for (const n of ['states', 'stretch', 'grips', 'extras', 'shoulders']) require('./poses/' + n + '.js')(api);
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
    if (kind === 'dome') {   // a half circle, like a stroke's round cap
      const tg = mul(C.tan(t), sign), c = lerp(a, b, .5), r = len(sub(a, b)) / 2, n = nrm(sub(a, c));
      return smoothTail([a, ...[36, 72, 108, 144].map(g => { const q = g * Math.PI / 180; return add(c, add(mul(n, Math.cos(q) * r * 1.05), mul(tg, Math.sin(q) * r * 1.05))); }), b]);
    }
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
// blobParts: the same, in pieces, for shapes that are shaded together with another (a garment's body and its sleeves):
// line, rim (the flat fill), lv (the four slid copies, to be drawn inside the shape's clip), id, clip.
function blobParts(ctx, d, R, wc, o = {}) {
  const L = o.L || LIGHT, Ls = o.dir || L, ow = o.ow === undefined ? ctx.ow : o.ow;
  const i = ctx.def(d), c = ctx.clip(i);
  const line = o.noLine ? '' : use(i, `fill="none" stroke="${o.line || OUT}" stroke-width="${f(2 * ow)}" stroke-linejoin="round" transform="translate(${pt(mul(L, -ow * .45))})"`);
  return {line, rim: use(i, `fill="${R.rim}"`), lv: BLOB_BANDS.map(([k, key]) => use(i, `fill="${R[key]}" transform="translate(${pt(mul(Ls, k * wc))})"`)), id: i, clip: c};
}
function blob(ctx, d, R, wc, o = {}) {
  const b = blobParts(ctx, d, R, wc, o), fill = b.rim + `<g clip-path="url(#${b.clip})">` + b.lv.join('') + (o.inner || '') + '</g>';
  return {svg: b.line + fill, line: b.line, fill, id: b.id, clip: b.clip};
}
// ---------- primitive C: a tube whose width changes along it (a rubber-hose limb, fat at the root and thin at the wrist;
// a torso with shoulders). The same nested bands as primitive A, but each band is a filled ribbon whose width and slide
// follow the tube's own width at that point, so it reads exactly like a stroked tube.
// hl / hr: half width on the left / right of the curve at t. Returns its line, fill and silhouette apart, and the ids of
// its line shape and its fill's edge: a side arm's fill is laid over the torso a second time (the bridge).
const ARC4 = [36, 72, 108, 144].map(a => a * Math.PI / 180), ARC2 = [50, 130].map(a => a * Math.PI / 180);
function profTube(ctx, C, t0, t1, hl, hr, R, o = {}) {
  const L = o.L || LIGHT, ow = o.ow === undefined ? ctx.ow : o.ow;
  const k = o.steps || clamp(Math.round(C.total * (t1 - t0) / 8), 7, 18);
  const F = Array.from({length: k + 1}, (_, i) => { const t = t0 + (t1 - t0) * i / k, g = C.tan(t), n = [-g[1], g[0]], a = hl(t), b = hr(t); return {p: add(C.at(t), mul(n, (a - b) / 2)), g, n, h: (a + b) / 2}; });
  const shape = (hOf, shOf, arc) => {
    const Lp = untangle(F.map(q => add(add(q.p, shOf(q)), mul(q.n, hOf(q))))), Rp = untangle(F.map(q => sub(add(q.p, shOf(q)), mul(q.n, hOf(q)))));
    const cap = (q, sg) => { const r = hOf(q) * (arc === ARC4 ? 1.05 : 1.18), c = add(q.p, shOf(q)); return arc.map(a => add(c, add(mul(q.n, sg * Math.cos(a) * r), mul(q.g, sg * Math.sin(a) * r)))); };
    return closedQ([...Lp, ...cap(F[k], 1), ...Rp.reverse(), ...cap(F[0], -1)]);
  };
  const lineId = ctx.def(shape(q => q.h + ow, () => mul(L, -ow * .45), ARC4));
  // o.inset (a half width): the bands sit a fixed distance in from the edge, as for a tube of that width, so a local swell
  // (a shoulder) keeps bands that run parallel to its outline; without it they scale with the width (a taper)
  const H0 = o.inset, inH = H0 ? (q, b) => Math.max(.6, q.h - H0 * (.5 - b)) : (q, b) => q.h * (.5 + b), slide = H0 ? () => H0 : q => q.h;
  const ids = TUBE_BANDS.map(([b]) => ctx.def(shape(q => inH(q, b), q => mul(L, slide(q) * (.5 - b)), b > .2 ? ARC4 : ARC2)));
  const bands = TUBE_BANDS.map(([b, key], i) => use(ids[i], `fill="${R[key]}"`)), fill = bands.join('');
  const w0 = 2 * F[Math.round(k * .25)].h;
  const spec = o.spec ? `<path d="${o.spec}" transform="translate(${pt(mul(L, w0 * .27))})" fill="none" stroke="${R.spec}" stroke-width="${f(w0 * .11)}" stroke-linecap="round"/>` : '';
  return {line: use(lineId, `fill="${o.line || OUT}"`), fill, bands, spec, sil: `<use xlink:href="#${lineId}"/>`, id: lineId, edgeId: ids[0]};
}
const taperTube = (ctx, C, wOf, R, o) => profTube(ctx, C, 0, 1, t => wOf(t) / 2, t => wOf(t) / 2, R, o);
// a closed smooth path through control points (quadratic through their midpoints), written in relative coordinates
function closedQ(P) {
  const n = P.length, r = v => Math.round(v * 10) / 10;
  const num = v => { const s = String(r(v)); return s.replace(/^(-?)0\./, '$1.'); };
  let x = r((P[n - 1][0] + P[0][0]) / 2), y = r((P[n - 1][1] + P[0][1]) / 2), s = 'M' + num(x) + ' ' + num(y) + 'q', first = true;
  for (let i = 0; i < n; i++) {
    const c = P[i], e = lerp(c, P[(i + 1) % n], .5), ex = r(e[0]), ey = r(e[1]);
    for (const v of [c[0] - x, c[1] - y, ex - x, ey - y]) { const t = num(v); s += (first || t[0] === '-' ? '' : ' ') + t; first = false; }
    x = ex; y = ey;
  }
  return s + 'z';
}
// a circle wound the same way as a ribbon (so the two union under the nonzero rule)
const ring = (c, r) => `M${f(c[0] - r)} ${f(c[1])}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const sm = x => { x = clamp(x); return x * x * (3 - 2 * x); };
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
  tee:    {t0: -.02, t1: .8, body: [[0, 2.4], [.8, 3.6]], neck: 'crew', armhole: 'set', sleeve: {t1: .3, hw: [[0, 2.2], [.3, 3.2]], hem: 3, slant: 12}, hem: 'arc'},  // the sleeve hugs the arm, soft hem band
  hoodie: {t0: -.04, t1: .93, body: [[0, 5.4], [.45, 7.2], [.84, 7], [.93, 4.6]], neck: 'hood', armhole: 'raglan', rib: .08, sleeve: {t1: .9, hw: [[0, 5], [.55, 5.6], [.8, 5], [.9, 3.8]], rib: .1}, pocket: true, strings: true, hood: true},
  knit:   {t0: -.16, t1: .86, body: [[-.16, 1.4], [0, 2.8], [.86, 3]], neck: 'roll', armhole: 'set', rib: .07, sleeve: {t1: .86, hw: [[0, 3], [.86, 3]], rib: .09}, stripes: [.22, .37, .52, .67]},
  rain:   {t0: -.06, t1: 1.22, body: [[0, 3.6], [.35, 5], [1.22, 17]], neck: 'collar', armhole: 'raglan', sleeve: {t1: .84, hw: [[0, 5.4], [.84, 7.4]]}, buttons: [.2, .45, .7, .95], hem: 'arc'},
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
//           join (false = never shade this front arm as one form with the torso), lift (false = the shoulder does not rise with the arm),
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
    grip: a.grip ? {...a.grip, ...(a.grip.arm ? {arm: sw(a.grip.arm)} : {}), ...(a.grip.hand ? {hand: sw(a.grip.hand)} : {}), ...(a.grip.tap ? {tap: sw(a.grip.tap)} : {}), ...(a.grip.off ? {off: [-a.grip.off[0], a.grip.off[1]]} : {})} : undefined}));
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
const DIM = {R: 25, W: 36, armW: 10.5, legW: 13, ow: 2.7, glove: 1.16};
let SERIAL = 0;
// ============================================================ body modes: how far the upper body may change to carry the arms
//  sT, sW     where the shoulder joint sits: along the spine (0..1) and out from it (px)
//  arm        the arm's diameter along its length: a tapered rubber hose, fat at the shoulder
//  ball       radius of the shoulder mass that is part of the torso's own outline (0: the torso stays a plain tube)
//  neck       half width of the body under the head (0: the tube's own round top)
//  U, Dn      how far the shoulder's swell runs up towards the neck and down the flank (px)
//  lift, tuck how far a raised arm carries its shoulder up and in (px)
//  chest      width factor of the torso along the spine
const BODY = {
  tube: {name: 'Pure tube', sT: .115, sW: 13.5, arm: [[0, 14], [.22, 12.9], [.5, 11.4], [1, 9.6]], ball: 0, neck: 0, U: 13, Dn: 16, lift: 5, tuck: 2},
  soft: {name: 'Soft shoulders', sT: .105, sW: 16.5, arm: [[0, 15], [.22, 13.6], [.5, 11.8], [1, 9.6]], ball: 8, neck: 13.5, U: 17, Dn: 22, lift: 6.5, tuck: 3},
  free: {name: 'Free', sT: .115, sW: 18.5, arm: [[0, 16.5], [.22, 14.8], [.5, 12.4], [1, 9.8]], ball: 9, neck: 13, U: 18, Dn: 30, lift: 7.5, tuck: 3.5, chest: [[0, 1.13], [.3, 1.1], [.66, .98], [.85, 1], [1, 1]]},
};
let DEFAULT_BODY = 'soft';
const ROOT_IN = 12;   // how far inside the body a side arm's root starts (px)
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

  // ---------- the shoulders: a line across the spine at t, square to it unless the pose tilts it. Where the joints sit on
  // that line, and what the body does round them, comes from the body mode. A pose's shoulders.t / .w are offsets from the
  // old defaults (.2 and 13.5), so the same pose data works in every mode.
  const M = BODY[opts.body] || BODY[DEFAULT_BODY];
  const sh = p.shoulders || {}, sT = M.sT + ((sh.t === undefined ? .2 : sh.t) - .2);
  const sAng = sh.tilt !== undefined && sh.tilt !== null ? sh.tilt : acrossAng(spine, sT);
  const sa = rotv([1, 0], sAng), sd = [-sa[1], sa[0]], sW = (M.sW + (sh.w || 13.5) - 13.5) * bw, gS = spine.tan(sT);
  const armW = prof(M.arm);                                             // the arm's diameter along it
  const baseHw = t => TW / 2 * (M.chest ? prof(M.chest)(clamp(t)) : 1);  // the torso's half width along the spine
  // side: grows out of the torso's flank (the usual arm). front: lies over the chest. far: comes from behind the body.
  const kindOf = a => a.z >= 30 ? 'front' : (a.cap !== undefined ? a.cap : a.z >= 10) ? 'side' : 'far';
  const project = q => { let bt = 0, bd = 1e9; for (let i = -8; i <= 36; i++) { const t = i / 80, d = len(sub(q, spine.at(t))); if (d < bd) { bd = d; bt = t; } } return bt; };
  // arm geometry first: the torso needs it for the sleeves' shoulder caps
  // a glove's frame: hand rotation, thumb side, size and how far the cuff bends with the forearm
  const deg = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
  const gloveFrame = (a, C) => {
    const fa = deg(C.tan(1)), rot = a.rot !== undefined ? a.rot : fa;
    return {rot, flip: a.flip !== undefined ? a.flip : (a.side === 'L' ? 1 : -1), sc: D.glove * (a.size || 1) * (opts.lod === 'small' ? 1.16 : 1), dlt: clamp(angDiff(fa, rot), -80, 80) * (a.cuff !== undefined ? a.cuff : a.grip ? .3 : .75)};
  };
  // outer radius of a limb at t, sleeve included (no outline)
  const limbR = t => armW(t) / 2 + (top && top.sleeve && t <= top.sleeve.t1 + .01 ? prof(top.sleeve.hw)(t) : 0);
  // the joint: on the shoulder line (or where the pose puts it), then carried up and in by a raised arm
  const ARMS = p.arms.map(a => {
    const sx = a.side === 'L' ? -1 : 1, out = mul(sa, sx);
    let J = a.s ? a.s.slice() : add(spine.at(sT), mul(out, sW)), raise = 0;
    if (a.drop) J = add(J, mul(sd, a.drop));
    if (!a.s && a.e && a.lift !== false) {
      const c = dot(nrm(sub(a.e, J)), gS);            // 1 hanging, 0 level, -1 overhead
      raise = sm((.3 - c) / 1.15);
      J = add(J, add(mul(gS, -M.lift * raise), mul(out, -M.tuck * raise)));
    }
    const tJ = project(J), lat = dot(sub(J, spine.at(tJ)), across(tJ)) * sx;
    // joined: the arm's root is part of the torso's own form (see the union). Every side arm, and a front arm that leaves
    // the shoulder outwards (hands on the head, a visor): only its far end is in front of anything.
    const kind = kindOf(a), join = kind === 'side' || (kind === 'front' && !a.s && a.e && a.join !== false && dot(nrm(sub(a.e, J)), out) > .25 && lat > baseHw(tJ) - 8);
    return {a: {...a}, s: J, sx, out, kind, join, raise, tJ, lat};
  });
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
  // ---------- sleeves. A sleeve is a ribbon on the arm, its width the arm's own taper plus the garment's ease.
  // a flared sleeve (wider at the cuff, the raincoat) on a raised arm falls back towards the shoulder: the flare closes and
  // the cuff slides down the arm, so an overhead arm doesn't carry a wide wedge of coat up past the head
  const sEase = top && top.sleeve ? prof(top.sleeve.hw) : null, e0 = sEase ? sEase(0) : 0;
  const sleeveFall = C => {
    const hwt = top.sleeve.hw, flare = hwt[hwt.length - 1][1] - hwt[0][1];
    return flare > 1 ? clamp((C.at(0)[1] - C.at(1)[1] - 8) / 30) : 0;
  };
  const sleeveT1 = C => top.sleeve.t1 - .16 * sleeveFall(C);
  const sleeveHW = C => { const k = sleeveFall(C), h0 = top.sleeve.hw[0][1]; return t => armW(t) / 2 + sEase(t) + (h0 - sEase(t)) * k * .8; };
  // which edge of an arm's ribbon is its underside (the armpit's side): inward when it hangs, down when it is level,
  // outward when it is overhead. +1 = the ribbon's left edge.
  const underSide = A => dot([-A.out[1], A.out[0]], gS) > 0 ? 1 : -1;
  // the radius of the shoulder mass an arm grows out of: the body's ball (or the arm's own root) plus the sleeve's ease
  const rootR = () => (M.ball || armW(0) / 2) + e0;
  // a side arm is drawn from a little way inside the body, so its lit side runs on into the body's instead of ending
  // in a round cap under the body's shade (see the union below)
  const rootT = A => A.join ? -ROOT_IN / A.C.total : 0;
  const sleeveD = A => {
    const C = A.C, t1 = sleeveT1(C), slant = top.sleeve.slant ? underSide(A) * top.sleeve.slant : 0;
    return ribbon(C, rootT(A), t1, sleeveHW(C), {start: 'dome', end: 'arc', endBulge: 2.2, steps: 14, ...(slant ? {endAng: acrossAng(C, t1) + slant} : {})});
  };
  const sleeveDraw = A => {
    const C = A.C, sv = {...top.sleeve, t1: sleeveT1(C)}, lw = sleeveHW(C), dirL = sideLight(C, .3), wc = armW(0) + 8;
    let inner = '';
    if (top.stripes) {
      // the body's stripes carried down the arm: the same width and spacing in px, the first one where the body's first
      // stripe meets a hanging arm, so the two line up across the armhole when the arm is down
      const Ls = spine.total, per = (top.stripes[1] - top.stripes[0]) * Ls, wd = .07 * Ls / C.total, end = sv.t1 - (sv.rib || 0) - .01;
      for (let s0 = Math.max(4, (top.stripes[0] - A.tJ) * Ls * 1.08); s0 / C.total + wd < end; s0 += per) { const t = s0 / C.total; inner += blob(ctx, ribbon(C, t, t + wd, lw, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 1.6}), ramp(top.stripe), wc, {dir: dirL, noLine: true}).svg; }
    }
    if (sv.hem) { const th = sv.hem / C.total; inner += blob(ctx, ribbon(C, sv.t1 - th - .03, sv.t1 + .03, t => lw(t) + 1, {start: 'arc', startBulge: 1.2, end: 'flat'}), ramp(mix(top.colour, '#3a1530', .1)), wc, {dir: dirL, noLine: true}).svg; }
    const b = blobParts(ctx, sleeveD(A), TR, wc, {dir: dirL});
    let extra = '';
    if (sv.rib) extra = blob(ctx, ribbon(C, sv.t1 - sv.rib, sv.t1, t => lw(t) - .4, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 2}), ramp(mix(top.colour, '#3a1530', .12)), wc - 1, {dir: dirL}).svg;
    return {...b, inner, extra, svg: b.line + b.rim + `<g clip-path="url(#${b.clip})">${b.lv.join('')}${inner}</g>` + extra};
  };
  // each arm's drawing is made before the torso: the torso draws the root of a side arm a second time, as part of itself
  for (const A of ARMS) {
    const t0 = rootT(A);
    A.tube = profTube(ctx, A.C, t0, 1, t => armW(t) / 2, t => armW(t) / 2, SK, {spec: A.C.total > 50 ? A.C.part(.2, .38, 4) : null});
    if (top && top.sleeve) A.sleeve = sleeveDraw(A);
  }

  // ---------- torso: skin, then the bottom's seat, then the top
  // with a bottom on, the skin stops early so its round end stays inside the seat instead of poking out between the legs
  const tEnd = bot ? 1 + 3 / spine.total - (TW / 2 + ow) / spine.total : 1;
  const tN0 = -.13, tN1 = .03;                     // the neck: from under the head to where the body is its full width
  // how much shoulder the body shows on an arm's side: all of it for an arm at the flank, some for a far arm that comes
  // from behind (only if the body has shoulders of its own), none where the pose puts the joint well inside the body
  const massK = A => A.kind === 'far' ? (M.ball ? .55 : 0) : A.lat > baseHw(A.tJ) - 8 ? 1 : 0;
  const SIDE = {}; for (const A of ARMS) SIDE[A.sx] = A;
  // the half width of the upper body on one side, for the skin (ease 0) or a garment: the base width, a swell out to the
  // tip of the shoulder (the joint's distance from the spine plus the shoulder's radius), and the neck under the head
  const edge = (sx, ease, r) => {
    const A = SIDE[sx], k = A ? massK(A) : 0, Ls = spine.total;
    const A0 = k ? (A.lat + r - baseHw(A.tJ) - ease(A.tJ)) * k : 0, Dn = A ? M.Dn + 14 * A.raise : 0;
    return t => {
      let h = baseHw(t) + ease(t);
      if (A0 > 0) { const s = (t - A.tJ) * Ls; if (s > -M.U && s < Dn) h += A0 * (s < 0 ? sm((s + M.U) / M.U) : 1 - sm(s / Dn)); }
      if (M.neck && t < tN1) h = M.neck + ease(t) + (h - M.neck - ease(t)) * sm((t - tN0) / (tN1 - tN0));
      return h;
    };
  };
  const zero = () => 0;
  // THE UNION. A side arm grows out of the flank: its root is drawn again in the torso's own layer, and the two are shaded
  // as one form. Shading is laid in levels (rim, core, mid, base, light); at each level the body's band goes down first and
  // the arm's band on top, so a point takes the lighter of the two: the arm's lit side runs on into the body, its shade
  // side dies where the body is lit, and the body's line under the arm is covered. No masks, no fades. The arm proper
  // (with its line) is drawn behind the torso as before; only inside a disc round each shoulder does its fill come forward.
  const sides = opts.noUnion ? [] : ARMS.filter(A => A.join);   // noUnion: the sheet's diagram, arms simply behind the torso
  for (const A of sides) A.reach = Math.max(24, len(sub(A.a.e, A.s)) * .86);
  const discId = sides.length ? ctx.raw(i => `<clipPath id="${i}">${sides.map(A => `<circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach)}"/>`).join('')}</clipPath>`) : null;
  const inDisc = s => s && discId ? `<g clip-path="url(#${discId})">${s}</g>` : '';
  let tsvg, tsil, skinShape = null, torsoDef = null;
  {
    let line, bands, spec;
    if (!M.ball) {
      const torsoD = bot ? spine.part(0, tEnd, 14) : spine.d;
      torsoDef = ctx.def(torsoD);
      const cap = 'fill="none" stroke-linecap="round" stroke-linejoin="round" ';
      line = use(torsoDef, cap + `transform="translate(${pt(mul(LIGHT, -ow * .45))})" stroke="${OUT}" stroke-width="${f(TW + 2 * ow)}"`);
      bands = TUBE_BANDS.map(([b, k]) => { const s = TW * (.5 - b) / 2; return use(torsoDef, cap + `${s ? `transform="translate(${pt(mul(LIGHT, s))})" ` : ''}stroke="${SK[k]}" stroke-width="${f(TW * (.5 + b))}"`); });
      spec = `<path d="${spine.part(.1, .22, 5)}" transform="translate(${pt(mul(LIGHT, TW * .27))})" fill="none" stroke-linecap="round" stroke="${SK.spec}" stroke-width="${f(TW * .11)}"/>`;
      tsil = `<use xlink:href="#${torsoDef}" fill="none" stroke-width="${f(TW + 2 * ow)}" stroke-linecap="round"/>`;
    } else {
      // a body with shoulders: the same tube, its width swelling out to each shoulder and narrowing to the neck
      const b = profTube(ctx, spine, tN0, tEnd, edge(-1, zero, M.ball), edge(1, zero, M.ball), SK, {spec: spine.part(.1, .22, 5), steps: 17, inset: TW / 2});
      line = b.line; bands = b.bands; spec = b.spec; tsil = b.sil; skinShape = b.edgeId;
    }
    // under a top the skin's shoulders are covered, so only a bare body needs its arms joined on
    // (the union is drawn as one group inside the discs, over the plain body: clipped once, its edge leaves no seam)
    tsvg = line + bands.join('') + (top ? '' : inDisc(bands.map((s, i) => s + sides.map(A => A.tube.bands[i]).join('')).join(''))) + spec;
  }
  const sideL = sideLight(spine, .5);
  if (bot) {
    const hw = prof(TW / 2 + 2.2);
    const d = ribbon(spine, bot.seat[0], bot.seat[1], hw, {start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 5, startAng: hemAng(bot.seat[0], 1), endAng: hemAng(1, 1), steps: 16});
    const R = ramp(bot.colour);
    tsvg += blob(ctx, d, R, TW + 4, {dir: sideL}).svg;
    tsil += `<path d="${d}" stroke-width="${f(2 * ow)}"/>`;
  }
  let topB = null;
  const hk = top ? clamp((top.t1 - .6) / .4) : 0, eAng = top ? hemAng(Math.min(top.t1, 1), hk) : undefined;
  if (top) {
    // the garment's body: the same shape as the body under it plus its ease, so the outline runs neck, shoulder, flank in
    // one line; its top is round like the tube's own and sits under the head
    const ease = t => prof(top.body)(t) * bw, hl = edge(-1, ease, rootR()), hr = edge(1, ease, rootR());
    const d = ribbon(spine, M.neck ? tN0 : 0, top.t1, null, {left: hl, right: hr, start: 'dome', end: 'arc', endBulge: top.style === 'rain' ? 5 : 3.2, endAng: eAng, steps: 22});
    let inner = '';
    if (top.stripes) {
      const SR = ramp(top.stripe), sl = sideLight(spine, .45);
      // each stripe is a ribbon on the same spine and is shaded with the same slide, so the shade lines up across stripes
      for (const t of top.stripes) inner += blob(ctx, ribbon(spine, t, t + .07, null, {left: hl, right: hr, start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 2.6}), SR, TW + 6, {dir: sl, noLine: true}).svg;
    }
    if (top.print) { const c = add(spine.at(.3), mul(across(.3), yaw * 12)); inner += `<g transform="translate(${pt(c)}) rotate(${f(acrossAng(spine, .3))}) scale(${f(Math.cos(yaw))} 1)"><circle r="5.2" fill="${top.print}"/><circle r="2.2" fill="${top.colour}"/><path d="M-3 -3.6 A5.2 5.2 0 0 1 3.2 -3.4" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/></g>`; }
    topB = blobParts(ctx, d, TR, TW + 8, {dir: sideL});
    // the same union as the skin's, for cloth: body and sleeves are one garment. Each keeps its own slide of light, clipped
    // to itself, and the levels are interleaved. Stripes and hems are drawn after: the body's inside the body, a sleeve's
    // only outside it, so the two patterns meet on the body's edge. That edge, inside a sleeve, is the armhole seam.
    const sl = sides.filter(A => A.sleeve), inSleeve = (A, s) => `<g clip-path="url(#${A.sleeve.clip})">${s}</g>`;
    tsvg += topB.line + topB.rim + `<g clip-path="url(#${topB.clip})">${topB.lv.join('')}</g>`;
    if (sl.length) tsvg += inDisc(topB.rim + sl.map(A => A.sleeve.rim).join('') + topB.lv.map((s, i) => `<g clip-path="url(#${topB.clip})">${s}</g>` + sl.map(A => inSleeve(A, A.sleeve.lv[i])).join('')).join(''));
    if (inner) tsvg += `<g clip-path="url(#${topB.clip})">${inner}</g>`;
    if (sl.some(A => A.sleeve.inner)) {
      const off = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><use xlink:href="#${topB.id}" fill="#000"/></mask>`);
      tsvg += inDisc(`<g mask="url(#${off})">${sl.map(A => A.sleeve.inner ? inSleeve(A, A.sleeve.inner) : '').join('')}</g>`);
    }
    if (top.armhole === 'set') tsvg += inDisc(sl.map(A => inSleeve(A, use(topB.id, `fill="none" stroke="${TR.core}" stroke-width="1.3"`))).join(''));
    if (top.armhole === 'raglan') for (const A of sl) {
      // a raglan seam runs from the collar to the armpit
      const hole = rootR(), nk = add(spine.at(.01), mul(across(.01), A.sx * (M.neck || baseHw(0) * .62))), ap = add(A.s, add(mul(gS, hole * .95), mul(A.out, -hole * .25)));
      tsvg += `<path d="M${pt(nk)}Q${pt(add(lerp(nk, ap, .55), mul(A.out, 2.4)))} ${pt(ap)}" fill="none" stroke="${TR.core}" stroke-width="1.2" stroke-linecap="round" clip-path="url(#${topB.clip})"/>`;
    }
    tsil += `<use xlink:href="#${topB.id}" stroke-width="${f(2 * ow)}"/>`;
    if (top.rib) { // ribbed hem
      const R2 = ramp(mix(top.colour, '#3a1530', .12)), t1 = top.t1, tm = t1 - top.rib / 2;
      const rd = ribbon(spine, t1 - top.rib, t1, null, {left: t => hl(t) - .6, right: t => hr(t) - .6, start: 'arc', startBulge: 3, end: 'arc', endBulge: 3.2, startAng: hemAng(t1 - top.rib, hk), endAng: eAng});
      const ga = spine.tan(tm), ac = across(tm), tk = eAng === undefined ? 0 : Math.tan(angDiff(eAng, acrossAng(spine, tm)) * Math.PI / 180);
      const ribs = Array.from({length: 7}, (_, i) => { const u = (i - 3) * 4.6 * bw + yaw * 6, q = add(add(spine.at(tm), mul(ac, u)), mul(ga, u * tk)); return `<path d="M${pt(sub(q, mul(ga, 3)))} L${pt(add(q, mul(ga, 4)))}" stroke="${R2.core}" stroke-width=".9" opacity=".6"/>`; }).join('');
      tsvg += blob(ctx, rd, R2, TW + 8, {dir: sideL, inner: ribs}).svg;
    }
  }
  if (top) {
    // collars
    if (top.neck === 'crew') {
      // a rib band that hugs the underside of the head, so it follows a tilted neck
      const cv = nrm(sub(spine.at(.06), p.head)), a0 = Math.atan2(cv[1], cv[0]), rr = D.R + ow * .55 + 1.6, sp = .66, R2 = ramp(mix(top.colour, '#3a1530', .1));
      const P0 = add(p.head, [Math.cos(a0 + sp) * rr, Math.sin(a0 + sp) * rr]), P1 = add(p.head, [Math.cos(a0 - sp) * rr, Math.sin(a0 - sp) * rr]);
      const arc = `M${pt(P0)}A${f(rr)} ${f(rr)} 0 0 0 ${pt(P1)}`;
      tsvg += `<g clip-path="url(#${topB.clip})" fill="none"><path d="${arc}" stroke="${R2.core}" stroke-width="5.4"/><path d="${arc}" stroke="${R2.base}" stroke-width="3.6"/></g>`;
    }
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
  const shapeId = topB ? topB.id : skinShape;       // the outermost upper-body layer as a fill shape (none: the plain tube)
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
    const front = A.kind === 'front';
    let s = A.tube.line + A.tube.fill + A.tube.spec, sil = A.tube.sil;
    if (A.sleeve) { s += A.sleeve.svg; sil += `<use xlink:href="#${A.sleeve.id}" stroke-width="${f(2 * ow)}"/>`; }
    if (a.watch) { const q = C.at(typeof a.watch === 'number' ? a.watch : .86); s += sphere(q, 5, ramp('#7ef0c4'), 2) + `<path d="M${f(q[0])} ${f(q[1] - 2.6)} L${f(q[0])} ${f(q[1])} L${f(q[0] + 2)} ${f(q[1] + 1)}" stroke="${OUT}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`; }
    // a front arm grows out of the shoulder: fade its root (line and fill) inside the shoulder mass, so it has no end
    // (its shadow silhouette fades the same way, or the shadow would show through the faded root)
    if (front && A.join && !opts.noUnion) {
      // joined at the shoulder but in front further on: inside the body, near the joint, the torso's layer draws it
      const paint = shapeId ? use(shapeId, 'fill="#000"') : use(torsoDef, `fill="none" stroke="#000" stroke-width="${f(TW)}" stroke-linecap="round"`);
      const cl = ctx.raw(i => `<clipPath id="${i}"><circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach)}"/></clipPath>`);
      const fm = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><g clip-path="url(#${cl})">${paint}</g></mask>`);
      s = `<g mask="url(#${fm})">${s}</g>`;
    } else if (front) { const fm = rootFade(ctx, C.at(0), (armW(0) / 2 + e0 + ow) / .55 + 1.5); s = `<g mask="url(#${fm})">${s}</g>`; sil = `<g mask="url(#${fm})">${sil}</g>`; }
    // a hand in a pocket: no glove; the forearm is cut at the pocket mouth (a line through h, across the forearm, turned by
    // pocket deg when pocket is a number) and the mouth is drawn over the cut
    if (a.pocket) {
      const tg = C.tan(1), ang = typeof a.pocket === 'number' ? a.pocket : 18, m = rotv([-tg[1], tg[0]], ang), BIG = 60;
      const q = [add(a.h, mul(m, BIG)), sub(a.h, mul(m, BIG))], back = mul(tg, -BIG);
      const clip = ctx.clip(ctx.def('M' + [q[0], q[1], add(q[1], back), add(q[0], back)].map(pt).join('L') + 'Z'));
      const r = (top && top.sleeve && top.sleeve.t1 > .9 ? limbR(1) : armW(1) / 2) + ow + 1.6;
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
  // debug: the construction, for the sheet's diagram: spine, shoulder line, joints and the discs the union is drawn in
  if (opts.debug) {
    const c = '#7ef0c4', dot = (q, r) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${r}" fill="${c}" stroke="#0d090c" stroke-width=".6"/>`;
    infront += `<path d="${spine.d}" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="3 2"/>`;
    const js = ARMS.filter(A => !A.a.s);
    if (js.length === 2) infront += `<path d="M${pt(js[0].s)}L${pt(js[1].s)}" stroke="${c}" stroke-width="1"/>`;
    for (const A of ARMS) infront += dot(A.s, 2) + (A.join ? `<circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach || 24)}" fill="none" stroke="${c}" stroke-width=".7" stroke-dasharray="2 2"/><path d="M${pt(A.C.at(-ROOT_IN / A.C.total))}L${pt(A.s)}" stroke="#ff6f61" stroke-width="1.4"/>` : '');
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

return {render, renderHand, Hands, renderTray, BODY, setDefaultBody: k => { if (BODY[k]) DEFAULT_BODY = k; }, demoTube, renderBust, mirror, ramp, curve, POSES: P, OUTFITS, FLAV, TOPS, BOTTOMS, HANDS, DIM, LIGHT, W, H, GROUND,
  addPoses, arm, leg, legs, SPINE0, _prims: {tube, blob, sphere, Ctx, ribbon, smooth}};
});
