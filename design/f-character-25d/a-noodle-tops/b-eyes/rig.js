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

// ============================================================ the face: big cartoon eyes, drawn on a sphere so it can turn
// Face units: head radius 14, head centre 0,0, y down, front view. Every feature is drawn flat in face units round its own
// anchor and laid on the sphere with one affine matrix (the sphere's projection and its slope at the anchor), so it slides
// round and foreshortens when the head turns (yaw, + faces screen right) or nods (pitch, + looks down).
//
// EXPRESSION PARAMETER SCHEMA. An expression is one object; anything left out takes the value in EXPR0.
// [l, r] = per eye / per side, screen-left first (mirror() swaps them). Units are face units unless said.
//  eyes   eyeW [l,r]   white half-width factor (1 = 4.1)          eyeH [l,r]   white half-height factor (1 = 5.1)
//         eyeY         eyes up (-) / down (+)                     eyeGap       extra space between the eyes
//         pupil [l,r]  pupil radius (.6 pin .. 3 pleading)        shine        highlights on the pupil: 0, 1, 2 (glossy)
//         gaze [x,y]   where the pupils sit in the white, -1..1   user 0..1    turn the gaze back to the viewer when
//                                                                              the head turns or nods (looking at you)
//         lidT [l,r]   upper lid cover, 0 open .. 1 to the bottom lidTTilt [l,r]  + = outer end lower (sad), - = inner
//                                                                              end lower (cross)   lidTCurve [l,r] + = the
//                                                                              middle sags (heavy, convex), - = arched
//         lidB [l,r]   lower lid cover from the bottom            lidBTilt, lidBCurve: same; + curve = cheek pushing up
//         shut [l,r]   0..1, >.5 = the eye clamps shut into shutKind: 'happy' ^, 'calm' u, 'squeeze' > <, 'line' -
//         eyeKind      'eye' | 'spiral' | 'star' | 'heart' (a substitution: only where the moment earns it)
//  brows  brow 0..1    shown (0 = no brows)                       browY [l,r]  raise (+ up; 8 = flown off the head;
//                                                                              - = pressing into the eye)
//         browTilt [l,r] + = inner end up (worry), - = inner down (anger, effort)   browCurve [l,r] + = arched
//         browX [l,r]  slide outwards (+)                         browW        thickness factor
//  mouth  mouthX, mouthY  offset of the mouth (off-centre smiles) mouthW       half-width
//         open         jaw drop (height of the opening)           upper 0..1   how much of the opening is above the lip line
//         curve        + corners up (smile), - corners down       asym         + = screen-right corner up
//         square 0..1  round -> boxy (the grimace)                lens 0..1    0 = round ends (D, O), 1 = pointed corners
//         wobble 0..1  trembling lip                              teethT, teethB 0..1  top / bottom teeth
//         tongue 0..1                                             pout 0..1    a pushed-out lower lip
//         dimple 0..1  lip corners dimple into the cheeks
//  head   cheek 0..1   cheeks push up into the bottom of the eyes blush 0..1.5 amount (0 = pale)
//         sx, sy       head squash and stretch (sphere scaled about the neck; the jaw drop adds to sy by itself)
//         curl -1..1   wilted flat .. perky (0) .. sprung straight   curlTight 0..1  corkscrews tighter
//  marks  marks [..]   'sweat' 'sweats' 'tear' 'tears' 'well' 'sparkle' 'twinkle' 'vein' 'steam' 'zzz' 'shock' 'soul'
//                      'gloom' 'puff' 'flush' 'bang' 'drip'     side ±1   which side one-sided marks go on (mirror flips)
// R.blendExpr(a, b, t): numbers and [l,r] lerp, strings and marks switch at .5.
// A pose's face: a name, {expr: name, look: [x, y], ...overrides} or {mix: [a, b, t], look, ...overrides}.
// look: a gaze target in face units (a point on a plane in front of the face; [0, 0] = the user, [12, 0] = far right).
const EXPR0 = {
  eyeW: [1, 1], eyeH: [1, 1], eyeY: 0, eyeGap: 0, pupil: [1.85, 1.85], shine: 1, gaze: [0, 0], user: 0,
  lidT: [0, 0], lidTTilt: [0, 0], lidTCurve: [-.5, -.5], lidB: [0, 0], lidBTilt: [0, 0], lidBCurve: [.5, .5],
  shut: [0, 0], shutKind: 'happy', eyeKind: 'eye',
  brow: 1, browY: [0, 0], browTilt: [0, 0], browCurve: [.6, .6], browX: [0, 0], browW: 1,
  mouthX: 0, mouthY: 0, mouthW: 2.6, open: 0, upper: .2, curve: .9, asym: 0, square: 0, lens: 0, wobble: 0,
  teethT: 0, teethB: 0, tongue: 0, pout: 0, dimple: 0,
  cheek: 0, blush: .6, sx: 1, sy: 1, curl: 0, curlTight: 0, spring: 0, marks: [], side: 1,
};
const X = (o, l, r) => ({[o]: [l, r === undefined ? l : r]});
const EXPRESSIONS = {
  // content, idle: soft smile, looking at you
  neutral: {user: 1, browY: [.2, .2], curve: 1, mouthW: 2.4, cheek: .2},
  // pleased with himself: chin up, one brow cocked, a big toothy grin, sparkle
  fresh: {user: 1, eyeH: [1.04, 1.04], pupil: [2, 2], browY: [1.6, 2.6], browTilt: [-.2, .3], browCurve: [.9, .9],
    mouthW: 4, open: 3.4, upper: .02, curve: 1.6, asym: .3, teethT: .85, tongue: .5, lens: .1, cheek: .65, blush: .85,
    sy: 1.03, curl: .2, marks: ['sparkle', 'twinkle']},
  // mostly upright. Mostly: flat slot eyes, pupils parked to the side, a flat line pushed to one corner
  bored: {gaze: [.75, .3], pupil: [1.7, 1.7], eyeGap: .7, lidT: [.46, .46], lidTCurve: [.12, .12], browY: [-.6, -.3], browTilt: [0, 0], browCurve: [0, .1],
    mouthW: 2, curve: -.1, asym: -.35, mouthX: 1, blush: .25, curl: -.3},
  // becoming a croissant: drooping heavy lids, pupils sunk, slack open frown, the head sags and the curl wilts
  slump: {gaze: [.1, .7], pupil: [1.5, 1.5], eyeH: [.94, .9], eyeY: .8, lidT: [.5, .56], lidTTilt: [.7, .7], lidTCurve: [.35, .35], lidB: [.1, .1],
    browY: [-.8, -.8], browTilt: [1, 1], browCurve: [.2, .2], mouthY: .8, mouthW: 2.8, open: 1.1, upper: .5, curve: -.9, wobble: .15, lens: .6,
    blush: .15, sx: 1.07, sy: .9, curl: -1, marks: ['gloom']},
  // psst: hopeful, brows up, a pleased little closed smile off to one side, dimples
  nudge: {user: 1, eyeH: [1.06, 1.06], pupil: [2.15, 2.15], browY: [1.8, 2.8], browTilt: [.5, .8], browCurve: [.8, .8],
    mouthX: .4, mouthW: 2.6, curve: 1.2, asym: .3, open: .5, upper: .3, lens: .8, dimple: .8, cheek: .4, blush: .95, curl: .15, sy: 1.02, marks: ['sparkle']},
  // please: huge glossy pupils with two highlights, welling eyes, worried brows, a trembling little mouth
  plead: {user: 1, eyeW: [1.14, 1.14], eyeH: [1.12, 1.12], eyeY: .3, pupil: [3.3, 3.3], shine: 2, gaze: [0, -.15], lidB: [.06, .06],
    browY: [1.2, 1.2], browX: [.6, .6], browTilt: [2.8, 2.8], browCurve: [.2, .2], mouthW: 2.2, open: 0, curve: -.5, wobble: .6,
    blush: 1.15, sy: 1.02, curl: -.4, marks: ['well', 'flush']},
  // fine, I wrote it down: lids cut at a cross slant, pupils down and away, a pout, a puff of steam
  sulk: {gaze: [-.75, .55], pupil: [1.6, 1.6], eyeH: [.92, .92], lidT: [.36, .36], lidTTilt: [-.7, -.7], lidTCurve: [-.35, -.35], lidB: [.06, .06],
    browY: [-1, -1], browTilt: [-1.4, -1.4], browCurve: [-.1, -.1], mouthX: -.6, mouthW: 1.5, curve: -.9, open: .2, upper: .5, pout: 1, lens: .5,
    blush: .7, sx: 1.06, sy: .96, curl: -.5, side: -1, marks: ['steam']},
  // real comic panic: tall eyes of two sizes with pin pupils, brows flown off the top, the jaw drops to the floor
  panic: {eyeW: [1.06, 1.14], eyeH: [1.3, 1.42], eyeY: -.4, pupil: [.62, .62], shine: 0, gaze: [0, .1],
    browY: [7, 8], browX: [1.6, 1.6], browTilt: [2.2, 2.4], browCurve: [.5, .5], browW: 1.1,
    mouthW: 5.4, mouthY: -.8, open: 6, upper: .04, curve: -.25, square: .2, wobble: .3, teethT: 1, teethB: 0, tongue: .8, lens: 0,
    blush: .05, sx: .94, sy: 1.1, curl: 1, spring: 1, marks: ['sweats', 'shock']},
  // conspiratorial: a sidelong glance, one brow up, smug half lids, lips pursed for "shh"
  shush: {gaze: [.95, -.1], pupil: [1.9, 1.9], lidT: [.08, .3], lidTTilt: [0, -.2], lidTCurve: [-.5, -.2], lidB: [.12, .12], lidBCurve: [.8, .8],
    browY: [2.4, -.2], browTilt: [.2, -.4], browCurve: [.9, .2], mouthW: 1.25, open: 1.4, upper: .5, curve: .2, lens: 0, pout: .5, mouthX: -.3,
    cheek: .3, blush: .75, curl: .2, side: 1},
  // the effort of a stretch: eyes squeezed into chevrons, brows pressed down hard, teeth clenched in a wide grimace
  strain: {shut: [1, 1], shutKind: 'squeeze', browY: [-1.6, -1.6], browTilt: [-1.9, -1.9], browCurve: [-.2, -.2], browW: 1.15,
    mouthW: 4.4, open: 3, upper: .5, curve: -.5, square: .9, teethT: 1, teethB: 1, lens: 0, blush: 1.3, sx: 1.08, sy: .92, curl: .7, curlTight: 1,
    marks: ['vein', 'sweat'], side: 1},
  // ahhh: eyes shut soft, brows float up, a loose open "ahh", a puff of breath
  relief: {shut: [1, 1], shutKind: 'calm', browY: [1.4, 1.4], browTilt: [1, 1], browCurve: [.6, .6], mouthW: 2.3, open: 2.8, upper: .35, curve: .5,
    tongue: .5, lens: 0, cheek: .3, blush: 1, sy: 1.05, curl: .2, marks: ['puff'], side: 1},
  // you left, I'm so proud: big glossy eyes brimming, cheeks up, a wobbly smile, one happy tear
  proud: {user: 1, eyeH: [1.04, 1.04], pupil: [2.6, 2.6], shine: 2, lidB: [.04, .04], lidBCurve: [.4, .4], gaze: [0, -.1],
    browY: [1.4, 1.4], browTilt: [1.7, 1.7], browCurve: [.4, .4], mouthW: 3, curve: 1.4, wobble: .35, open: .9, upper: .2, lens: .7,
    cheek: .55, blush: 1.2, curl: .2, marks: ['well', 'tear', 'sparkle'], side: -1},
  // nodding off: heavy domed lids, pupils sinking, mouth slack, zzz
  sleepy: {gaze: [0, .9], pupil: [1.6, 1.6], lidT: [.54, .6], lidTTilt: [.3, .3], lidTCurve: [.7, .7], lidB: [.1, .1], lidBCurve: [.2, .2],
    browY: [.2, .2], browTilt: [.6, .6], browCurve: [.5, .5], mouthW: 1.2, open: 1.3, upper: .5, curve: 0, lens: 0, asym: -.3, mouthX: .4,
    blush: .7, sy: .97, curl: -.6, marks: ['zzz'], side: 1},
  // the break: unrestrained joy, eyes shut into ^ ^, a laughing mouth as big as the face
  celebrate: {shut: [1, 1], shutKind: 'happy', browY: [3, 3], browTilt: [.4, .4], browCurve: [1, 1],
    mouthW: 5, open: 6.4, upper: .04, curve: 2.2, teethT: 1, tongue: 1, lens: 0, cheek: 1, blush: 1.25, sy: 1.1, sx: .97,
    curl: 1, curlTight: .3, marks: ['twinkle']},
  // caught off guard: eyes stretch tall, pupils shrink, brows shoot up, a round "o"
  surprised: {eyeW: [1.06, 1.06], eyeH: [1.26, 1.26], pupil: [1.15, 1.15], shine: 1, user: 1, browY: [4.2, 4.2], browTilt: [.6, .6], browCurve: [1, 1],
    mouthW: 1.6, open: 3.6, upper: .5, curve: 0, lens: 0, blush: .3, sy: 1.1, sx: .95, curl: 1, spring: .6, marks: ['shock']},
  // told you so: half lids pushed up by the cheeks into crescents, one brow cocked, a corner smile off to the side
  smug: {user: 1, pupil: [1.9, 1.9], eyeGap: 1, lidT: [.36, .44], lidTTilt: [-.2, -.2], lidTCurve: [.15, .15],
    browY: [2.6, -.4], browTilt: [-.2, -.6], browCurve: [1, .1], mouthX: 1.2, mouthW: 2.7, curve: .5, asym: 1.3, lens: .8, dimple: .7, cheek: 0, blush: .7, curl: .2, side: 1},
  // comic hurt, I melted a little: spiral eyes, a wavy mouth, the head sags, the soul floats out
  ouch: {eyeKind: 'spiral', eyeH: [.95, .95], browY: [.8, .8], browTilt: [1.8, 1.8], browCurve: [.2, .2],
    mouthW: 3, open: 1.5, upper: .45, curve: -.5, wobble: 1, lens: .4, blush: .4, sx: 1.12, sy: .86, curl: -1, marks: ['soul', 'drip'], side: -1},
  // THE CHAIR HAS FILED A COMPLAINT: flat unblinking stare straight at you, small pupils, straight brows, a straight line
  deadpan: {user: 1, pupil: [1.2, 1.2], shine: 0, eyeGap: .7, lidT: [.24, .24], lidTCurve: [.05, .05], browY: [-.2, -.2], browTilt: [0, 0], browCurve: [0, 0],
    mouthW: 2.6, curve: 0, blush: 0, curl: 0},
  // still typing, I'm telling your chiropractor: a narrow side-eye, one brow down, the mouth pulled to one side
  suspicious: {gaze: [.95, 0], pupil: [1.5, 1.5], eyeH: [.96, 1.02], lidT: [.42, .32], lidTTilt: [-.9, -.6], lidTCurve: [-.1, .1], lidB: [.24, .2], lidBTilt: [.3, .2],
    browY: [-1.4, 1.6], browTilt: [-1.6, -.4], browCurve: [0, .6], mouthX: 1.4, mouthW: 1.7, curve: -.35, asym: .7, lens: .6, blush: .3, curl: .1, side: 1},
  // the eye break: gazing far off and up, soft lids, a small open mouth, a little dreamy
  lookfar: {gaze: [.55, -.75], pupil: [1.75, 1.75], lidT: [.14, .14], lidB: [.16, .16], lidBCurve: [.6, .6],
    browY: [1.2, 1.4], browTilt: [.7, .7], browCurve: [.6, .6], mouthW: 1.3, open: 1.2, upper: .45, curve: .5, lens: 0, blush: .8, curl: .3, marks: ['sparkle']},
  // added: headsUp, "two minutes, wrap up the sentence": eyes snap up to the clock, one brow up, a "hm" line, a bang
  alert: {gaze: [.6, -.8], eyeH: [1.08, 1.08], pupil: [1.6, 1.6], browY: [1, 3.2], browTilt: [0, .3], browCurve: [.4, 1], mouthW: 1.8, curve: -.2, asym: .5, mouthX: .6,
    blush: .4, curl: .7, marks: ['bang'], side: 1},
};
const EXPR_KEYS = Object.keys(EXPR0);
const isPair = v => Array.isArray(v) && v.length === 2 && typeof v[0] === 'number';
function exprOf(e) {
  if (!e) return {...EXPR0};
  if (typeof e === 'string') { if (!EXPRESSIONS[e]) throw new Error('no expression ' + e); return {...EXPR0, ...EXPRESSIONS[e]}; }
  if (e.mix) { const [a, b, t] = e.mix; const {mix: _m, ...rest} = e; return {...blendExpr(a, b, t), ...over(rest)}; }
  if (e.expr) { const {expr, ...rest} = e; return {...exprOf(expr), ...over(rest)}; }
  return {...EXPR0, ...over(e)};
}
// per-pose overrides: plain params, plus look (a gaze target, kept apart from the expression's own gaze)
const over = o => { const r = {}; for (const k in o) if (EXPR_KEYS.includes(k) || k === 'look') r[k] = o[k]; return r; };
function blendExpr(a, b, t) {
  const A = exprOf(a), B = exprOf(b), r = {};
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const va = A[k] === undefined ? B[k] : A[k], vb = B[k] === undefined ? A[k] : B[k];
    if (typeof va === 'number' && typeof vb === 'number') r[k] = va + (vb - va) * t;
    else if (isPair(va) && isPair(vb)) r[k] = [va[0] + (vb[0] - va[0]) * t, va[1] + (vb[1] - va[1]) * t];
    else r[k] = t < .5 ? va : vb;
  }
  return r;
}
// left <-> right: per-side pairs swap, sideways quantities negate. The light stays top left (it is not in here).
function flipExpr(E) {
  const r = {...E};
  for (const k of EXPR_KEYS) if (isPair(E[k]) && k !== 'gaze') r[k] = [E[k][1], E[k][0]];
  r.gaze = [-E.gaze[0], E.gaze[1]]; r.mouthX = -E.mouthX; r.asym = -E.asym; r.side = -E.side;
  if (E.look) r.look = [-E.look[0], E.look[1]];
  return r;
}

// the sphere: a front-view face point (u, v) -> screen [x, y, depth]. Points beyond the rim (a brow flown off the head)
// are carried out along the rim's direction.
function sphereMap(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), RIM = 13.2;
  const P = (u, v) => {
    const r = Math.hypot(u, v), k = r > RIM ? RIM / r : 1, x = u * k / 14, y = -v * k / 14, z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const x1 = x * cy + z * sy, z1 = -x * sy + z * cy, y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
    let q = [x1 * 14, -y2 * 14];
    if (k < 1) q = add(q, mul(nrm(q), r - RIM));
    return [q[0], q[1], z2];
  };
  // the affine that lays a flat feature drawn round (u, v) onto the sphere there; null when it has gone round the back
  const M = (u, v, min = .12) => {
    const c = P(u, v); if (c[2] < min) return null;
    const a = P(u + .5, v), b = P(u - .5, v), d = P(u, v + .5), e = P(u, v - .5);
    return {m: [a[0] - b[0], a[1] - b[1], d[0] - e[0], d[1] - e[1], c[0], c[1]], z: c[2]};
  };
  return {P, M};
}
const mtx = m => `matrix(${m.m.slice(0, 4).map(v => Math.round(v * 100) / 100).join(' ')} ${f(m.m[4])} ${f(m.m[5])})`;
// closed smooth path through points (quadratic B-spline through midpoints)
function loop(Q) {
  const n = Q.length, m = i => lerp(Q[i % n], Q[(i + 1) % n], .5);
  let s = 'M' + pt(m(n - 1));
  for (let i = 0; i < n; i++) s += 'Q' + pt(Q[i]) + ' ' + pt(m(i));
  return s + 'Z';
}
const ell = (cx, cy, rx, ry, k = 14) => Array.from({length: k}, (_, i) => { const a = i / k * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

// base geometry (face units)
const EYE_X = 4.75, EYE_Y = .5, EYE_A = 3.9, EYE_B = 5.6, MOUTH_Y = 8.7;

// lod: undefined (full), 'small' (fewer, fatter shapes: whites, one pupil dot, lids as cuts, the mouth as one shape),
// 'tray' (like small, fatter still). Returns {svg, brows, marks}: brows and marks are drawn over hats.
function face(ctx, E, fl, SK, yaw, pitch, o = {}) {
  const lod = o.lod || 'full', small = lod !== 'full', tray = lod === 'tray';
  const {M} = sphereMap(yaw, pitch);
  const LW = tray ? 1.9 : small ? 1.7 : 1.05, RING = tray ? 1.15 : small ? .9 : LW;   // small: thin rings, so the whites stay white          // feature line
  let blink = o.blink === true ? 1 : (o.blink || 0);
  let svg = '', brows = '', marks = '';
  const has = k => E.marks.includes(k);
  const S = E.side >= 0 ? 1 : -1;
  // gaze: the expression's, or the pose's look target; then turned back towards the viewer by `user`
  let g = E.gaze.slice();
  if (E.look) { const l = E.look, d = Math.hypot(l[0], l[1], 9); g = [l[0] / d * 1.5, l[1] / d * 1.5]; }
  g = [g[0] - Math.sin(yaw) * 1.5 * E.user, g[1] + Math.sin(pitch) * 1.6 * E.user];
  const gl = Math.hypot(g[0], g[1]); if (gl > 1) g = mul(g, 1 / gl);

  // ---------- blush and cheeks (under the eyes)
  const bl = clamp(E.blush, 0, 1.6);
  for (const sx of [-1, 1]) {
    const m = M(sx * 8.2, 5.2 - E.cheek * .6, .2); if (!m) continue;
    let s = '';
    if (bl > .02) s += `<ellipse rx="${f(2.6 + bl * .7)}" ry="${f(1.4 + bl * .35)}" fill="${fl.blush}" opacity="${f(clamp(.3 + bl * .42, 0, .95) * 100) / 100}"/>`;
    if (has('flush') && !small) s += [-1.6, 0, 1.6].map(x => `<path d="M${f(x + .5)} -.9 L${f(x - .5)} .9" stroke="${mix(fl.blush, OUT, .35)}" stroke-width=".55" stroke-linecap="round"/>`).join('');
    if (E.cheek > .35 && !small) s += `<path d="M${f(-sx * 2.4)} ${f(-2.6)} Q${f(sx * .4)} ${f(-1.4 - E.cheek)} ${f(sx * 2.8)} ${f(-3.2)}" fill="none" stroke="${SK.core}" stroke-width=".8" stroke-linecap="round" opacity=".8"/>`;
    if (s) svg += `<g transform="${mtx(m)}">${s}</g>`;
  }

  // ---------- eyes
  const eyeC = [];
  for (let i = 0; i < 2; i++) {
    const sx = i ? 1 : -1;      // screen side; the outer end of this eye is towards sx
    const a = EYE_A * E.eyeW[i], b = EYE_B * E.eyeH[i];
    const cx = sx * (EYE_X + E.eyeGap / 2 + (a - EYE_A) * .6), cy = EYE_Y + E.eyeY + (EYE_B - b) * .25;
    eyeC.push([cx, cy, a, b]);
    const m = M(cx, cy); if (!m) continue;
    let e = '';
    const shut = E.shut[i];
    if (shut > .5) {
      // clamped shut: an arc, a soft u, or a chevron, a little wider than the eye was
      const w = a * .86, k = E.shutKind, sw = f(tray ? 2.4 : small ? 2.2 : 1.7);
      const d = k === 'happy' ? `M${f(-w)} ${f(1.6)} Q0 ${f(-4.6 - E.cheek)} ${f(w)} ${f(1.6)}`
        : k === 'calm' ? `M${f(-w)} 0 Q0 ${f(3.6)} ${f(w)} 0`
        : k === 'squeeze' ? `M${f(sx * w)} ${f(-2.8)} L${f(-sx * w * .7)} ${f(.2)} L${f(sx * w)} ${f(3)}`
        : `M${f(-w)} .6 L${f(w)} .6`;
      e += `<path d="${d}" fill="none" stroke="${EYE}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (k === 'squeeze' && !small) e += `<path d="M${f(sx * (w + 1.2))} ${f(-4)} l${f(sx * .9)} -1.2 M${f(sx * (w + 1.4))} 4.2 l${f(sx * .9)} 1.2" stroke="${EYE}" stroke-width=".8" stroke-linecap="round"/>`;
    } else {
      // lids first: blink closes them by k from wherever they are. A lid edge is a parabola across the eye; s = +1 outer end.
      let tT = E.lidT[i], tB = E.lidB[i] + E.cheek * .12;
      const sb = shut > 0 ? clamp(shut * 2) : 0, k = Math.max(blink, sb);
      if (k > 0) { const gap = Math.max(0, 1.02 - tT - tB); tT += gap * k * .78; tB += gap * k * .22; }
      const lidT = tT > .015, lidB = tB > .015;
      const par = (t, tilt, curve, top) => { const sg = top ? 1 : -1, y0 = top ? -b + 2 * b * t : b - 2 * b * t; return x => { const s = x / a * sx; return y0 + sg * (tilt * s * b * .5 + curve * (1 - s * s) * b * .4); }; };
      const yT = par(tT, E.lidTTilt[i], E.lidTCurve[i] * (1 - k * .6), true), yB = par(tB, E.lidBTilt[i], E.lidBCurve[i] + E.cheek * .9, false);
      // the visible white: the ellipse between the lids, as one outline (no lid fills, so the head's own shading shows,
      // and a lidded eye changes shape instead of wearing goggles)
      let inner = '', wd = null;
      if (lidT || lidB) {
        const N = small ? 8 : 12, U = [], D = [];
        for (let j = 0; j <= N; j++) {
          const x = -a * Math.cos(Math.PI * j / N), eh = b * Math.sqrt(Math.max(0, 1 - x * x / (a * a)));
          const u = lidT ? Math.max(-eh, yT(x)) : -eh, d = lidB ? Math.min(eh, yB(x)) : eh;
          if (d - u > .04) { U.push([x, u]); D.push([x, d]); }
        }
        if (U.length < 3) {
          // shut: the lids meet in a line
          const Q = []; for (let j = 0; j <= 6; j++) { const x = -a * .82 + a * 1.64 * j / 6, eh = b * Math.sqrt(1 - x * x / (a * a)); Q.push([x, clamp((yT(x) + yB(x)) / 2, -eh, eh)]); }
          e += `<path d="${smooth(Q)}" fill="none" stroke="${OUT}" stroke-width="${f(LW * 1.2)}" stroke-linecap="round"/>`;
        } else {
          wd = ctx.def('M' + pt(U[0]) + smoothTail(U) + smoothTail([U[U.length - 1], ...D.slice(0, -1).reverse()]) + 'Z');
          if (lidT) wd = {id: wd, top: smooth(U), bot: lidB && (!small || tB > .15) ? smooth(D) : null};
          else wd = {id: wd, top: null, bot: smooth(D)};
        }
      }
      const shown = !(lidT || lidB) || wd;
      if (shown) {
        if (E.eyeKind === 'spiral') {
          const Q = []; for (let t = 0; t <= 1; t += 1 / 22) { const ang = t * Math.PI * 5 * -sx, r = .3 + t * (Math.min(a, b) - .7); Q.push([Math.cos(ang) * r, Math.sin(ang) * r * b / a]); }
          inner += `<path d="${smooth(Q)}" fill="none" stroke="${EYE}" stroke-width="${f(small ? 1.4 : .95)}" stroke-linecap="round"/>`;
        } else {
          const pr0 = Math.max(E.pupil[i] * (small ? 1.3 : 1), small ? 1.4 : 0), pr = pr0 * Math.min(1, a / EYE_A * 1.1);
          const px = g[0] * Math.max(0, a - pr * .75 - .35), py = g[1] * Math.max(0, b - pr * .8 - .45);
          if (E.eyeKind === 'star' || E.eyeKind === 'heart') {
            const R0 = Math.max(pr, 2.6);
            inner += E.eyeKind === 'star'
              ? `<path transform="translate(${f(px)} ${f(py)})" d="${loop(Array.from({length: 10}, (_, j) => { const ang = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? R0 * .5 : R0 * 1.2; return [Math.cos(ang) * r, Math.sin(ang) * r]; }))}" fill="${EYE}"/>`
              : `<path transform="translate(${f(px)} ${f(py + .3)}) scale(${f(R0 / 3)})" d="M0 3 C-4 0 -4 -3.4 -1.8 -3.4 C-.8 -3.4 -.2 -2.8 0 -2 C.2 -2.8 .8 -3.4 1.8 -3.4 C4 -3.4 4 0 0 3Z" fill="#e2384d"/>`;
          } else {
            inner += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(pr)}" ry="${f(pr * 1.08)}" fill="${EYE}"/>`;
            const hs = !tray && pr > .9 && E.shine > 0;
            if (hs && !small) {
              if (has('sparkle')) inner += sparkle([px + pr * .42, py + pr * .3], pr * .085, '#fff');
              inner += `<circle cx="${f(px - pr * .32)}" cy="${f(py - pr * .38)}" r="${f(pr * (E.shine > 1.5 ? .36 : .33))}" fill="#fff"/>`;
              if (E.shine > 1.5) inner += `<circle cx="${f(px + pr * .38)}" cy="${f(py + pr * .4)}" r="${f(pr * .17)}" fill="#fff"/>`;
            } else if (hs && small && pr > 1.6) inner += `<circle cx="${f(px - pr * .3)}" cy="${f(py - pr * .35)}" r="${f(pr * .34)}" fill="#fff"/>`;
          }
        }
        // tears welling: water filling the bottom of the eye, a bright line on top
        if (has('well') && !tray) {
          const wy = b * .38, Q = [[-a - 1, wy + .3], [-a * .5, wy - .35], [0, wy + .25], [a * .5, wy - .3], [a + 1, wy + .2], [a + 1, b + 1], [-a - 1, b + 1]];
          inner += `<path d="M${Q.map(pt).join('L')}Z" fill="#8fd6ff" opacity=".85"/>` + (small ? '' : `<path d="M${f(-a * .55)} ${f(wy + .35)} Q${f(-a * .1)} ${f(wy - .2)} ${f(a * .3)} ${f(wy + .3)}" fill="none" stroke="#fff" stroke-width=".7" stroke-linecap="round"/>`);
        }
        const white = wd ? use(wd.id, 'fill="#fff"') : `<ellipse rx="${f(a)}" ry="${f(b)}" fill="#fff"/>`;
        const clip = wd ? ctx.clip(wd.id) : ctx.raw(id => `<clipPath id="${id}"><ellipse rx="${f(a)}" ry="${f(b)}"/></clipPath>`);
        e += white + `<g clip-path="url(#${clip})">${inner}</g>`;
        e += wd ? use(wd.id, `fill="none" stroke="${OUT}" stroke-width="${f(RING * (wd.top ? .72 : 1))}" stroke-linejoin="round"`) : `<ellipse rx="${f(a)}" ry="${f(b)}" fill="none" stroke="${OUT}" stroke-width="${f(RING)}"/>`;
        if (wd && wd.top) e += `<path d="${wd.top}" fill="none" stroke="${OUT}" stroke-width="${f(LW * (small ? 1.4 : 1.8))}" stroke-linecap="round"/>`;
        if (wd && wd.bot && lidB) e += `<path d="${wd.bot}" fill="none" stroke="${OUT}" stroke-width="${f(LW * .85)}" stroke-linecap="round"/>`;
      }
    }
    // tears streaming down from the outer corner
    if (has('tears') && !tray) e += `<path d="M${f(sx * a * .6)} ${f(b * .7)} Q${f(sx * (a + .6))} ${f(b + 3)} ${f(sx * (a - .2))} ${f(b + 7)} Q${f(sx * (a + 1.6))} ${f(b + 4)} ${f(sx * (a * .9))} ${f(b * .7)}Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width=".5"/>`;
    if (has('tear') && sx === S) e += `<g transform="translate(${f(sx * (a + .2))} ${f(b * .95)}) scale(${tray ? .55 : .38})">` + sweatShape() + '</g>';
    svg += `<g transform="${mtx(m)}">${e}</g>`;
  }

  // ---------- brows: thick tapered shapes, free of the eye (drawn over hats)
  if (E.brow > .02) for (let i = 0; i < 2; i++) {
    const sx = i ? 1 : -1, [cx, cy, a, b] = eyeC[i];
    const bx = cx + sx * (E.browX[i] + .2), by = cy - b - 1.9 - E.browY[i];
    const m = M(bx, by, .05); if (!m) continue;
    const w = 3.3 * (small ? 1.05 : 1), th = (small ? 2.6 : 1.95) * E.browW, tl = E.browTilt[i], cu = E.browCurve[i];
    // a lens of two quadratics on a parabola centreline: inner end, outer end, thickest in the middle, round ends from the stroke
    const ye = s => tl * s * .7 + cu * .3, yc = -1.7 * cu, d = th * 1.1, xi = -sx * w, xo = sx * w;
    brows += `<g transform="${mtx(m)}"><path d="M${f(xi)} ${f(ye(-1))}Q0 ${f(yc - d)} ${f(xo)} ${f(ye(1))}Q0 ${f(yc + d * .8)} ${f(xi)} ${f(ye(-1))}Z" fill="${EYE}" stroke="${EYE}" stroke-width="${f(th * .42)}" stroke-linejoin="round"/></g>`;
  }

  // ---------- mouth: a filled shape with an inside, teeth, tongue; or a line when shut
  {
    const mx = E.mouthX, my = MOUTH_Y + E.mouthY, m = M(mx, my - E.open * .15, .1);
    if (m) {
      const w = E.mouthW, h = Math.max(0, E.open), p = 2 + E.square * 9, q = .5 + E.lens * .5;
      const G = s => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), p)), q);
      const N = small ? 7 : 10, wob = s => E.wobble * .55 * Math.sin((s + 1) * Math.PI * 3);
      const line = s => -E.curve * s * s - E.asym * s * .9 + E.curve * .35;
      const up = [], lo = [];
      for (let j = 0; j <= N; j++) {
        const s = -1 + 2 * j / N, x = s * w;
        up.push([x, line(s) - h * E.upper * G(s) + (h < .6 ? wob(s) : wob(s) * .25)]);
        lo.push([x, line(s) + h * (1 - E.upper) * G(s) + wob(s)]);
      }
      let s = '';
      if (h < .35) {
        s += `<path d="${smooth(up)}" fill="none" stroke="${EYE}" stroke-width="${f(tray ? 2.3 : small ? 2.1 : 1.55)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      } else {
        const d = 'M' + pt(up[0]) + smoothTail(up) + smoothTail([up[N], ...lo.slice(1, -1).reverse(), lo[0]]) + 'Z';
        const mid = ctx.def(d), mc = small ? null : ctx.clip(mid);
        s += use(mid, `fill="${MOUTH}"`);
        if (!small) {
          let inn = '';
          if (E.tongue > .05) { const ty = lo[N >> 1][1]; inn += `<ellipse cx="${f(w * .12)}" cy="${f(ty - .2)}" rx="${f(w * .55 * Math.min(1, .5 + E.tongue))}" ry="${f(Math.min(h * .45, 2.6) * E.tongue + .4)}" fill="${TONGUE}"/>`; }
          const band = (edge, dy) => `<path d="M${edge.map(pt).join('L')}L${edge.slice().reverse().map(q => pt([q[0], q[1] + dy])).join('L')}Z" fill="#fff"/>`;
          const tH = Math.min(h * .5, 1.7);
          if (E.teethT > .05) inn += band(up.map(q => [q[0], q[1] - 1]), 1 + tH * E.teethT * (E.square > .5 ? (h * .5) / tH : 1));
          if (E.teethB > .05) inn += band(lo.map(q => [q[0], q[1] + 1]), -1 - tH * E.teethB * (E.square > .5 ? (h * .5) / tH : .8));
          if (E.square > .5 && E.teethT > .5 && E.teethB > .5) {
            inn += `<path d="M${f(-w)} ${f(line(0) + h * (.5 - E.upper))} L${f(w)} ${f(line(0) + h * (.5 - E.upper))}" stroke="${OUT}" stroke-width=".7"/>`;
            inn += [-.5, 0, .5].map(t => `<path d="M${f(t * w)} ${f(line(t) - h)} L${f(t * w)} ${f(line(t) + h)}" stroke="${OUT}" stroke-width=".55"/>`).join('');
          }
          if (inn) s += `<g clip-path="url(#${mc})">${inn}</g>`;
        }
        s += use(mid, `fill="none" stroke="${EYE}" stroke-width="${f(tray ? 1.9 : small ? 1.6 : 1.25)}" stroke-linejoin="round"`);
      }
      if (E.dimple > .2 && !small) for (const c of [up[0], up[N]]) {
        const d = c[0] < 0 ? -1 : 1, k = E.dimple;
        s += `<path d="M${f(c[0] + d * .3)} ${f(c[1] - 1.2 * k)} Q${f(c[0] + d * 1.3)} ${f(c[1])} ${f(c[0] + d * .3)} ${f(c[1] + 1.2 * k)}" fill="none" stroke="${EYE}" stroke-width=".9" stroke-linecap="round"/>`;
      }
      if (E.pout > .1) { const yb = lo[N >> 1][1]; s += `<path d="M${f(-w * .8)} ${f(yb + 1)} Q0 ${f(yb + 1 + 1.6 * E.pout)} ${f(w * .8)} ${f(yb + 1)}" fill="none" stroke="${EYE}" stroke-width="${f(small ? 1.5 : 1)}" stroke-linecap="round"/>`; }
      svg += `<g transform="${mtx(m)}">${s}</g>`;
      // the soul leaving through the mouth
      if (has('soul') && !small) {
        // a wisp from the mouth corner out past the cheek, and the little ghost of him floating up beside the head
        const q = m.m.slice(4), x0 = q[0] - S * E.mouthW * .8, y0 = q[1], gx = -S * 17.5, gy = -12;
        marks += `<path d="M${f(x0)} ${f(y0)} C${f(x0 - S * 6)} ${f(y0 + 1)} ${f(gx + S * 1)} ${f(gy + 12)} ${f(gx + S * 1.2)} ${f(gy + 3)} L${f(gx - S * 1.6)} ${f(gy + 3)} C${f(gx - S * 3)} ${f(gy + 12)} ${f(x0 - S * 5)} ${f(y0 + 2.6)} ${f(x0)} ${f(y0)}Z" fill="#f4fbff" opacity=".7"/>` +
          `<g transform="translate(${f(gx)} ${f(gy)})"><path d="M-4 3.4 C-4.6 -1 -4 -5.4 0 -5.4 C4 -5.4 4.6 -1 4 3.4 L2.6 2.2 L1.4 3.6 L0 2.2 L-1.4 3.6 L-2.6 2.2Z" fill="#f4fbff" stroke="#9fb6cc" stroke-width=".7" stroke-linejoin="round"/>` +
          `<path d="M-2.2 -1.6 Q-1.4 -.8 -.6 -1.6 M.6 -1.6 Q1.4 -.8 2.2 -1.6" fill="none" stroke="${EYE}" stroke-width=".6" stroke-linecap="round"/><ellipse cy=".8" rx=".7" ry=".5" fill="${EYE}"/></g>`;
      }
    }
  }

  // ---------- marks round the head (in head space, one-sided ones on side S)
  const big = tray ? 1.5 : small ? 1.3 : 1;
  if (has('sweat')) marks += `<g transform="translate(${f(S * 12.6)} -8.4) rotate(${S * 18}) scale(${f(.62 * big)})">${sweatShape()}</g>`;
  if (has('sweats')) for (const [x, y, r, s] of [[-14, -11, -30, .66], [14.6, -12.6, 34, .56], [16.2, -2, 40, .42], [-16.4, -1, -46, .4]]) marks += `<g transform="translate(${f(x)} ${f(y)}) rotate(${r}) scale(${f(s * big)})">${sweatShape()}</g>`;
  if (has('drip')) marks += `<g transform="translate(${f(S * 12.8)} -7.4) rotate(${-S * 10}) scale(${f(.5 * big)})">${sweatShape()}</g>`;
  if (has('shock') && !tray) marks += [[-15, -16, -21, -21], [0, -21, 0, -28], [15, -16, 21, -21], [-18.5, -6, -25, -7], [18.5, -6, 25, -7]].map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${OUT}" stroke-width="${f(1.3 * big)}" stroke-linecap="round"/>`).join('');
  if (has('vein')) marks += `<g transform="translate(${f(S * 7.6)} -11) rotate(${S * 14})" fill="none" stroke="#d6283a" stroke-width="${f(1.1 * big)}" stroke-linecap="round">${[0, 90, 180, 270].map(r => `<path transform="rotate(${r})" d="M.8 -2.4 Q.7 -.8 2.4 -.8"/>`).join('')}</g>`;
  if (has('steam') && !small) for (const [sx, k] of [[S, 1], [S, .6]]) marks += `<path transform="translate(${f(sx * (k > .8 ? 12.4 : 15.4))} ${k > .8 ? -10.6 : -4}) scale(${f(sx * k)} ${f(k)}) rotate(-20)" d="M0 0 C2.6 -1 2 -3.8 4.4 -4.2 C6.8 -4.6 7.4 -2 9 -3.4 C10.2 -6.6 7 -9 4.6 -7.6 C3.6 -10 -.4 -9 .2 -6.4 C-2 -5.6 -1.8 -1.2 0 0Z" fill="#fdf7f2" stroke="#b9a9b8" stroke-width=".7"/>`;
  if (has('puff') && !tray) marks += `<g transform="translate(${f(S * 9)} 12.6)" fill="#fdf7f2" stroke="#b9a9b8" stroke-width=".6"><circle cx="${f(S * 1.6)}" r="1.7"/><circle cx="${f(S * 4.4)}" cy="-.6" r="2.3"/><circle cx="${f(S * 7.8)}" cy="-1.2" r="2.8"/></g>`;
  if (has('zzz')) marks += `<g fill="none" stroke="#a9c8ff" stroke-linecap="round" stroke-linejoin="round">${(tray ? [[10, -12, 3.6]] : [[12.4, -12.4, 2.2], [16.4, -17.4, 3], [21.4, -23.4, 3.8]]).map(([x, y, s]) => `<path d="M${f(S * x - s / 2)} ${f(y - s / 2)} h${f(s)} l${f(-s)} ${f(s)} h${f(s)}" stroke-width="${f(tray ? 1.9 : small ? 1.5 : 1.1)}"/>`).join('')}</g>`;
  if (has('gloom') && !small) marks += [-5, -2.4, 0, 2.4, 5].map((x, j) => `<path d="M${x} ${-12.6 + (j % 2) * .8} L${x} ${-6.6 - Math.abs(x) * .3}" stroke="#7d6aa8" stroke-width=".85" stroke-linecap="round" opacity=".55"/>`).join('');
  if (has('twinkle') && !tray) marks += sparkle([S * -16.4, -13.6], .45, '#fff4cf') + sparkle([S * 17, -5], .32, '#fff4cf') + (small ? '' : sparkle([S * 13.4, -18.6], .26, '#7ef0c4'));
  if (has('bang')) marks += `<g transform="translate(${f(S * 16.2)} -14) rotate(${S * 14})"><path d="M-1.1 -6 L1.1 -6 L.6 1 L-.6 1Z" fill="#ff6f61" stroke="${OUT}" stroke-width=".7" stroke-linejoin="round"/><circle cy="3.4" r="1.2" fill="#ff6f61" stroke="${OUT}" stroke-width=".7"/></g>`;
  return {svg, brows, marks};
}
function sweatShape() {
  return `<path d="M0 -5 C2.5 -1.5 3.4 .6 3.4 2 A3.4 3.4 0 0 1 -3.4 2 C-3.4 .6 -2.5 -1.5 0 -5Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width="1"/><ellipse cx="-1.1" cy="1.4" rx=".8" ry="1.2" fill="#fff"/>`;
}

// ============================================================ head-space pieces (units: head radius 14)
const hatLift = E => E ? clamp((Math.max(...E.eyeH) - 1) * 12 + Math.max(0, Math.max(...E.browY) - 2) * .5, 0, 7) : 0;
// the curl's key shapes (x relative to its root): M p0 C p1 p2 p3 C p4 p5 p6 C p7 p8 p9
const CURL = {
  perky:  [[0, -13], [-2.6, -19], [2.4, -23.6], [6.6, -21.4], [10.2, -19.4], [8.4, -14.8], [5, -15.8], [3, -16.4], [3.4, -18.6], [5.2, -18.6]],
  sprung: [[0, -13], [-.6, -18], [.4, -23], [.2, -26.4], [.1, -28.8], [1.8, -30.2], [3.2, -29.2], [4, -28.4], [3.4, -27.2], [2.6, -27.6]],
  wilt:   [[0, -13], [2, -15.6], [6, -15.8], [9.2, -14.2], [12, -12.6], [13.4, -9.6], [13, -7], [12.8, -5.6], [11.6, -5.4], [11.2, -6.4]],
  tight:  [[0, -13], [-1.8, -17.6], [.4, -21], [3.6, -20.6], [6.6, -20.2], [6.8, -16.6], [4.6, -16.4], [2.8, -16.2], [2.8, -18.6], [4.2, -18.6]],
};
// What sits on top of the head: ../tops/ (one module shared with a-dots/rig.js; each option is a `hair` style there).
// The expression drives it through topMood(): curl -1..1 wilted .. perky, spring 0..1 sprung in a fright, curlTight effort.
let TOPS_ = null;
const Tops = () => TOPS_ || (TOPS_ = require('../tops/index.js')({f, pt, add, sub, mul, len, nrm, lerp, dot, rotv, clamp, mix, ramp, curve, smooth, tube, blob, sphere, G, use, OUT, LIGHT, GLOVE, skinRamp}));
const topMood = E => ({perk: clamp(E ? E.curl : 0, -1, 1), fright: clamp(E ? E.spring || 0 : 0), tight: clamp(E ? E.curlTight : 0)});
function headPieces(ctx, o, fl, yaw, L, lw, E, lod) {
  const back = [], front = [];
  const h = o.hair || {style: 'none'};
  const tq = extra => ({fl, SK: skinRamp(fl), yaw, pitch: o.pitch || 0, L, lw, mood: topMood(E), lod, mir: !!o.mir, hood: !!o.hood, ...extra});
  const under = (kind, hatTop) => { const t = Tops().withHat(ctx, h, tq({hatTop}), kind); back.push(t.back); return t.front; };
  if (Tops().has(h.style)) {
    const t = Tops().draw(ctx, h, tq());
    back.push(t.back); front.push(t.front);
  } else if (h.style === 'beanie') {
    // a fright pops the hat up off the head
    front.push(`<g transform="translate(0 ${f(-hatLift(E))})">`);
    const R = ramp(h.colour), RB = ramp(mix(h.colour, '#000000', .1));
    front.push(blob(ctx, 'M-14.6 -6 C-15.4 -23.4 15.4 -23.4 14.6 -6Z', R, 30, {L, ow: lw}).svg);
    front.push(blob(ctx, 'M-15.8 -11.4 Q0 -14.2 15.8 -11.4 L15.8 -6 Q0 -8.8 -15.8 -6Z', RB, 22, {L, ow: lw, inner: [-10, -5, 0, 5, 10].map(x => `<path d="M${f(x + Math.sin(yaw) * 3)} -11.4 L${f(x + Math.sin(yaw) * 3)} -6.8" stroke="${RB.core}" stroke-width="1"/>`).join('')}).svg);
    front.push(sphere([Math.sin(yaw) * 3, -22.4], 3.8, ramp('#fff2e0'), lw, {L}) + '</g>');
    if (h.under) front.push(`<g transform="translate(0 ${f(-hatLift(E))})">${under('beanie', -19)}</g>`);
  } else if (h.style === 'chef') {
    const R = ramp('#fbf7f2', {over: GLOVE});
    front.push(`<g transform="translate(0 ${f(-hatLift(E))}) rotate(10 0 -14)">` + blob(ctx, 'M-7 -18.6 L7 -18.6 L7.4 -12.4 L-7.4 -12.4Z', R, 14, {L: rotv(L, -10), ow: lw}).svg +
      blob(ctx, 'M-7 -18.4 C-12 -18.6 -12.2 -25.4 -7.2 -25.2 C-6.6 -30.4 .2 -31.4 1.6 -27.4 C4.8 -30.4 10.6 -27.2 8.2 -22.8 C11.8 -21.4 10.2 -17.4 7 -18.4Z', R, 18, {L: rotv(L, -10), ow: lw}).svg + '</g>');
    if (h.under) front.push(`<g transform="translate(0 ${f(-hatLift(E))})">${under('chef', -29)}</g>`);
  }
  if (o.hood) {
    const R = ramp(o.hood);
    back.push(blob(ctx, 'M-18.4 7 C-20.6 -12 -10.6 -21.4 0 -21.4 C10.6 -21.4 20.6 -12 18.4 7 C17.6 13 12.4 16.6 0 16.6 C-12.4 16.6 -17.6 13 -18.4 7Z', R, 36, {L, ow: lw}).svg);
  }
  if (o.acc === 'glasses') {
    // round lenses laid on the sphere over the big eyes; the eyes show through
    const {M} = sphereMap(yaw, o.pitch || 0), Ex = E || EXPR0;
    let g = '';
    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1, rr = EYE_B * Math.max(Ex.eyeH[i], Ex.eyeW[i]) * .92 + .9, m = M(sx * (EYE_X + 1), EYE_Y + Ex.eyeY);
      if (m) g += `<g transform="${mtx(m)}"><circle r="${f(rr)}" fill="#ffffff" fill-opacity=".2" stroke="${OUT}" stroke-width="${f(lw * .75)}"/><path d="M${f(-rr * .62)} ${f(-rr * .3)} Q${f(-rr * .5)} ${f(-rr * .6)} ${f(-rr * .2)} ${f(-rr * .7)}" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".85"/></g>`;
    }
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
//  face     an expression: a name, {expr, look, ...param overrides} or {mix: [a, b, t], ...}; see EXPRESSIONS.   acc  'headphones' | 'glasses' (overrides the outfit).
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
  if (p.face) r.face = flipExpr(exprOf(p.face));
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
  const ctx = Ctx(opts.idp || ('n' + (SERIAL++).toString(36) + '_'), DIM.ow);
  const D = DIM, ow = ctx.ow;
  const top = o.top && TOPS[o.top.style] ? {...TOPS[o.top.style], ...o.top} : null;
  const bot = o.bottom && BOTTOMS[o.bottom.style] ? {...BOTTOMS[o.bottom.style], ...o.bottom} : null;
  // the face: opts.expr overrides the pose's; a mirrored pose flips it (its own face was flipped by mirror())
  const E = opts.expr ? (p.mirrored ? flipExpr(exprOf(opts.expr)) : exprOf(opts.expr)) : exprOf(p.face);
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
    const hd = headSvg(ctx, E, {hair: o.hair, hood: top && top.hood ? top.colour : null, acc, mir: !!p.mirrored}, fl, SK, {yaw, pitch, L: Lh, lw, lod: opts.lod, blink: opts.blink});
    const T = `translate(${pt(p.head)}) rotate(${f(p.tilt || 0)}) scale(${f(s * 1000) / 1000})`;
    if (hd.back) parts.push({z: 29, svg: `<g transform="${T}">${hd.back}</g>`, key: 'headBack'});
    const hc = add(p.head, [-1, 2]);
    const h = hd.front;
    parts.push({z: 40, svg: `<g transform="${T}">${h}</g>`, sil: `<circle cx="${f(hc[0])}" cy="${f(hc[1])}" r="${f(D.R - 2)}"/>`, cast: true, key: 'head'});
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

// ============================================================ the head on its own: sphere, face, hair / hat / accessory, marks
// head units (radius 14, centre 0,0). Returns {back, front}. The sphere and the face squash and stretch together.
function headSvg(ctx, E, o, fl, SK, q) {
  const {yaw = 0, pitch = 0, L = LIGHT, lw = DIM.ow * 14 / DIM.R, lod} = q;
  const hp = headPieces(ctx, {...o, pitch}, fl, yaw, L, lw, E, lod);
  const fc = q.noFace ? {svg: '', brows: '', marks: ''} : face(ctx, E, fl, SK, yaw, pitch, {lod, blink: q.blink});
  // squash and stretch about the neck; a dropped jaw stretches the head on its own
  const sy = E.sy + Math.max(0, E.open - 3) * .014, sx = E.sx, ay = 10;
  let h = sphere([0, 0], 14, SK, lw, {L});
  h += `<ellipse cx="${f(-5 + L[0] * 2)}" cy="${f(-7.6 + L[1] * 1.5)}" rx="3.6" ry="1.8" transform="rotate(-32 -5 -7.6)" fill="${SK.spec}" opacity=".9"/>`;
  h += fc.svg + hp.front + fc.brows;
  if (Math.abs(sx - 1) > .004 || Math.abs(sy - 1) > .004) h = `<g transform="matrix(${f(sx * 1000) / 1000} 0 0 ${f(sy * 1000) / 1000} 0 ${f(ay * (1 - sy))})">${h}</g>`;
  return {back: hp.back, front: h + fc.marks};
}
// R.renderHead(expr, outfit, opts): head only, viewBox -28 -34 56 60. opts: turn, pitch, tilt, blink, look [x, y], lod, idp, mirror
function renderHead(expr, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn || 'desk'] : (outfitIn || OUTFITS.desk);
  const fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  const ctx = Ctx(opts.idp || ('k' + (SERIAL++).toString(36) + '_'), DIM.ow);
  let E = exprOf(expr);
  if (opts.look) E.look = opts.look;
  if (opts.mirror || opts.mirrored) E = flipExpr(E);
  const tilt = opts.tilt || 0, L = rotv(LIGHT, -tilt), top = o.top && TOPS[o.top.style] ? {...TOPS[o.top.style], ...o.top} : null;
  const hd = headSvg(ctx, E, {hair: o.hair, hood: top && top.hood ? top.colour : null, acc: opts.acc || o.acc, mir: !!(opts.mirror || opts.mirrored)}, fl, SK, {yaw: (opts.turn || 0) * .75, pitch: opts.pitch || 0, L, lod: opts.lod, blink: opts.blink, noFace: opts.noFace});
  const body = hd.back + hd.front;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${opts.viewBox || '-28 -34 56 60'}"><defs>${ctx.defs.join('')}</defs>${tilt ? `<g transform="rotate(${f(tilt)})">${body}</g>` : body}</svg>`;
}

// ============================================================ the tray icon: its own drawing, 24 x 24
// The head fills the icon; one crescent of shade, one light, a fat line, a stub of curl. The face is the same expression
// data drawn at lod 'tray' (whites, one pupil dot, lids as cuts, the mouth as one shape, fat lines), pushed further per
// state so each one has its own silhouette at 16 px. phones: headphones; tilt: deg.
const TRAY = {
  fresh:   {expr: 'fresh', o: {marks: [], open: 4.6, mouthW: 4.8, teethT: 0, tongue: 0, pupil: [2.1, 2.1], gaze: [0, 0], user: 0, cheek: 0}},
  lean:    {expr: 'bored', tilt: 8, o: {lidT: [.48, .48], lidB: [0, 0], eyeGap: 1, gaze: [1, .2], mouthW: 2.6, curve: 0, asym: -.5, brow: 0}},
  slump:   {expr: 'slump', tilt: 28, dy: 1.6, o: {marks: [], sx: 1.1, sy: .86, lidT: [.44, .48], lidTTilt: [.9, .9], pupil: [1.4, 1.4], open: 1.8, mouthW: 3.2}},
  headsUp: {expr: 'alert', o: {marks: [], gaze: [.7, -.9], pupil: [1.4, 1.4], mouthW: 2, brow: 1, browY: [-.6, 2.8]}},
  due:     {expr: 'nudge', tilt: -10, o: {marks: [], user: 0, pupil: [1.9, 1.9], open: 2.4, mouthW: 1.7, upper: .5, curve: 0, lens: 0, asym: 0, mouthX: 0, dimple: 0}},
  late:    {expr: 'panic', o: {marks: ['sweat'], pupil: [.9, .9], open: 5.4, mouthW: 4.4, mouthY: -1.6, teethT: 0, tongue: 0, eyeY: -.6}},
  held:    {expr: 'shush', phones: true, o: {lidT: [.3, .3], lidB: [0, 0], eyeGap: 1, gaze: [1, 0], pupil: [1.6, 1.6], open: 1.8, mouthW: 1.4, pout: 0}},
  snoozed: {expr: 'sulk', tilt: -8, o: {marks: [], gaze: [-1, .6], pupil: [1.5, 1.5], mouthW: 2.2, pout: 0, curve: -1.4, open: 0, brow: 1, browY: [-.2, -.2]}},
  brk:     {expr: 'celebrate', o: {marks: [], open: 5.6, mouthW: 4.8, mouthY: -.6, teethT: 0, tongue: 0, browY: [1.6, 1.6]}},
  away:    {expr: 'proud', o: {marks: ['tear'], shut: [1, 1], shutKind: 'happy', mouthW: 3.4, open: 0, curve: 1.8, wobble: 0, brow: 0}},
  paused:  {expr: 'sleepy', phones: true, tilt: 10, o: {shut: [1, 1], shutKind: 'calm', marks: ['zzz'], open: 0, mouthW: 1.6, curve: .3, asym: 0, brow: 0}},
};
function renderTray(state, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn, fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  const S = TRAY[state];
  if (!S) throw new Error('no tray state ' + state);
  const ctx = Ctx(opts.idp || ('t' + (SERIAL++).toString(36) + '_'), 2);
  const E = {...exprOf(S.expr), sx: 1, sy: 1, curlTight: 0, brow: 0, ...S.o}, sq = `matrix(${E.sx} 0 0 ${E.sy} 0 ${f(10 * (1 - E.sy))})`;
  E.eyeW = E.eyeW.map(v => v * 1.12); E.eyeH = E.eyeH.map(v => v * 1.04);
  const r0 = 9.4, s = r0 / 14, lw = 1.4 / s;
  let h = `<circle r="${f(14 + lw)}" fill="${OUT}"/><circle r="14" fill="${SK.core}"/><circle cx="-1.6" cy="-2" r="11.8" fill="${SK.base}"/><ellipse cx="-6" cy="-8" rx="3.4" ry="1.8" transform="rotate(-32 -6 -8)" fill="${SK.spec}"/>`;
  const fc = face(ctx, E, fl, SK, 0, 0, {lod: 'tray'});
  h += fc.svg + fc.brows;
  // the head top's own flat tray drawing (../tops/); none under the headphones
  const tt = S.phones || !(o.hair && Tops().has(o.hair.style)) ? {back: '', front: ''} : Tops().tray(o.hair, {fl, SK, yaw: 0, pitch: 0, L: LIGHT, lw, mood: topMood(E), mir: !!opts.mirror});
  h = tt.back + h + tt.front;
  if (S.phones) h += `<path d="M-15.4 2 C-16 -22 16 -22 15.4 2" fill="none" stroke="${OUT}" stroke-width="4.4"/><rect x="-20" y="-5" width="7.4" height="11" rx="3" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.4"/><rect x="12.6" y="-5" width="7.4" height="11" rx="3" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.4"/>`;
  const body = `<g transform="translate(12 ${f(14.2 + (S.dy || 0))}) rotate(${S.tilt || 0}) scale(${f(s * 1000) / 1000})"><g transform="${sq}">${h}</g>${fc.marks}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><defs>${ctx.defs.join('')}</defs>${body}</svg>`;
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

return {Tops, render, renderHead, EXPRESSIONS, EXPR0, blendExpr, exprOf, flipExpr, renderHand, Hands, renderTray, demoTube, renderBust, mirror, ramp, curve, POSES: P, OUTFITS, FLAV, TOPS, BOTTOMS, HANDS, DIM, LIGHT, W, H, GROUND,
  addPoses, arm, leg, legs, SPINE0, _prims: {tube, blob, sphere, Ctx, ribbon, smooth}};
});
