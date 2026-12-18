/* Noodle kit: numbers, vectors, curves, colour ramps and the three shading primitives (tube, blob, profTube) plus the
   sphere. Pure functions; everything the rest of the rig draws with. Output is static SVG text: colours baked, ids local
   to one drawing context (Ctx). No DOM, no Node APIs. */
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
// soft (animation only, default 0): within |d| < soft the shade slides through zero to the other side instead of
// jumping there, so a limb turning past the light does not flip its shading in one frame (outside it, the same result)
function sideLight(C, t, min = .55, soft = 0) {
  const tg = C.tan(t), nn = [-tg[1], tg[0]], d = dot(LIGHT, nn);
  if (soft > 0 && Math.abs(d) < soft) return mul(nn, min * d / soft);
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

export {OUT, EYE, MOUTH, TONGUE, LIGHT, CAST, SHADOW_INK, SHADOW_OP, W, H, GROUND, VB,
  f, pt, add, sub, mul, len, nrm, lerp, dot, rotv, clamp, hexRgb, rgbHex, mix, toHsl, fromHsl, ramp, GLOVE,
  curve, smoothTail, smooth, rrect, prof, segX, untangle, acrossAng, angDiff, ribbon, sideLight,
  Ctx, use, TUBE_BANDS, tubeLine, tubeFill, G, tube, BLOB_BANDS, blobParts, blob, ARC4, ARC2, profTube, taperTube, closedQ, ring, sm, sphere};
