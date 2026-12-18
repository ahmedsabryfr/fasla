/* Noodle's hands: a small articulated rig of its own.
   A hand is a 3D skeleton (a palm, three fingers of three joints each, a thumb on its own base) posed by data
   (curl per joint, spread per finger, thumb out / opposition / curl), turned to any view (back or palm, turned edge-on,
   pitched towards or away from the viewer) and then drawn as 2.5D forms: every phalanx run is a tapered capsule with its
   own line, lit side and core shade; the palm is the hull of the knuckle, heel and thumb-base spheres; nearer forms lie
   over farther ones and cast a shadow on the palm. Output is plain static SVG (paths, <use>, clip paths), colours baked.
   Hand space: wrist at 0,0, fingers towards +x, thumb towards -y. Depth z: + is towards the viewer.
   Browser: window.NoodleHands (load before rig.js). Node: require('./hands.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoodleHands = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const OUT = '#40150f';
const GLOVE = {spec: '#ffffff', light: '#ffffff', base: '#f9f4f0', mid: '#e9dde1', core: '#cbb7ca', rim: '#e0cfda', cast: '#cdbccc', seam: '#c3aec2'};
const f = v => { const r = Math.round(v * 10) / 10; return String(r === 0 ? 0 : r); };
const pt = p => f(p[0]) + ' ' + f(p[1]);
const rad = d => d * Math.PI / 180;
const add = (a, b) => a.map((v, i) => v + b[i]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const mul = (a, k) => a.map(v => v * k);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const len = a => Math.sqrt(dot(a, a));
const nrm = a => { const l = len(a) || 1; return a.map(v => v / l); };
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rot2 = (v, deg) => { const r = rad(deg), c = Math.cos(r), s = Math.sin(r); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };

// ============================================================ the skeleton
// three fingers and a thumb. Index, middle, little: knuckle position, phalanx lengths, width.
const FINGERS = [
  {k: [14.2, -5.7, 0], l: [5.5, 4.1, 3.5], w: 7.3},
  {k: [15.1, .3, 0], l: [6, 4.4, 3.7], w: 7.5},
  {k: [13.5, 5.9, 0], l: [4.8, 3.6, 3.1], w: 6.9},
];
const THUMB = {b: [2.6, -5, -1.2], l: [5.4, 4.5, 3.9], w: 8.2};
const PALM_T = 3.9;   // half thickness of the palm

// ============================================================ the vocabulary. Curl in degrees per joint [knuckle, middle, tip]
// (a single number spreads over the three), s = spread per finger (deg, - = towards the thumb), t = thumb {out: swing
// away from the index, opp: opposition across the palm, c: [curl, curl] (negative bends it back)}.
// view: 'back' | 'palm' (which side faces us), turn: deg about the finger axis (90 = edge-on), pitch: deg (+ = fingers
// towards the viewer, - = away). A pose may override any of these per arm.
const SHAPES = {
  relax:  {c: [[10, 22, 14], [16, 28, 16], [24, 34, 18]], s: [-4, 0, 5], t: {out: 30, opp: 28, c: [12, 18]}},
  open:   {c: [[-4, 2, 0], [-5, 0, 0], [-4, 3, 0]], s: [-17, 0, 18], t: {out: 62, opp: 4, c: [0, -10]}},
  jazz:   {c: [[-12, -4, -6], [-14, -4, -6], [-12, -4, -6]], s: [-27, 0, 27], t: {out: 82, opp: 0, c: [-4, -22]}},
  flat:   {c: [[0, 2, 0], [0, 0, 0], [0, 3, 0]], s: [-3, 0, 3], t: {out: 16, opp: 12, c: [0, 6]}},
  stop:   {c: [[-10, 0, -4], [-12, 0, -4], [-10, 0, -4]], s: [-5, 0, 5], t: {out: 44, opp: 6, c: [0, -6]}, view: 'palm'},
  wave:   {c: [[-6, 4, 0], [-4, 0, 0], [2, 10, 4]], s: [-13, 0, 15], t: {out: 54, opp: 8, c: [0, -6]}, view: 'palm'},
  fist:   {c: [[62, 108, 70], [64, 110, 70], [62, 108, 68]], s: [-3, 0, 3], t: {out: 46, opp: 72, c: [34, 52]}},
  point:  {c: [[0, 0, 0], [86, 100, 62], [84, 98, 60]], s: [-3, 0, 2], t: {out: 40, opp: 76, c: [38, 56]}},
  thumbsUp: {c: [[84, 98, 62], [86, 100, 62], [84, 98, 60]], s: [-2, 0, 2], t: {out: 88, opp: 0, c: [-4, -14]}},
  two:    {c: [[-4, 0, 0], [-4, 0, 0], [84, 98, 60]], s: [-12, 9, 2], t: {out: 30, opp: 82, c: [40, 50]}, view: 'palm'},
  pinch:  {c: [[40, 40, 35], [14, 12, 6], [0, 6, 2]], s: [-4, 8, 22], t: {out: 50, opp: 70, c: [20, 10]}, turn: -58},
  hook:   {c: [[12, 84, 56], [14, 86, 58], [12, 84, 56]], s: [-2, 0, 2], t: {out: 20, opp: 20, c: [10, 20]}},
  grip:   {c: [[46, 70, 40], [48, 72, 40], [46, 70, 38]], s: [-9, 0, 9], t: {out: 56, opp: 58, c: [18, 30]}},
  cup:    {c: [[26, 34, 24], [30, 36, 24], [34, 38, 26]], s: [-6, 0, 6], t: {out: 40, opp: 34, c: [14, 24]}, view: 'palm'},
  claw:   {c: [[36, 58, 38], [40, 60, 40], [38, 58, 38]], s: [-16, 0, 16], t: {out: 58, opp: 34, c: [22, 38]}},
  limp:   {c: [[30, 24, 16], [40, 30, 18], [50, 34, 20]], s: [-3, 0, 3], t: {out: 20, opp: 34, c: [22, 22]}},
  tap:    {c: [[34, 30, 14], [64, 110, 70], [62, 108, 68]], s: [-3, 0, 2], t: {out: 36, opp: 74, c: [36, 52]}, turn: -62},
  shush:  {c: [[-4, 2, 0], [86, 100, 62], [84, 98, 60]], s: [0, 0, 2], t: {out: 34, opp: 78, c: [40, 58]}, view: 'palm', turn: 52},
  rest:   {c: [[16, 20, 12], [18, 22, 12], [22, 24, 14]], s: [-7, 0, 8], t: {out: 44, opp: 16, c: [6, 12]}},
  visor:  {c: [[4, 10, 6], [4, 12, 6], [6, 14, 8]], s: [-2, 0, 2], t: {out: 18, opp: 30, c: [10, 14]}, view: 'palm', turn: 58},
  // the hand that pulls in the wrist stretch: fingers laid across what they hold and bent round its far edge
  pull:   {c: [[16, 46, 34], [18, 48, 36], [18, 46, 34]], s: [-6, 0, 6], t: {out: 62, opp: 64, c: [20, 30]}},
  // the bent-back hand of the wrist stretch: fingers together and arched back, thumb clear
  stretch: {c: [[-10, -5, -6], [-12, -5, -6], [-10, -5, -6]], s: [-7, 0, 7], t: {out: 50, opp: 10, c: [0, -8]}, view: 'palm'},
};
// names from the earlier rigs still resolve
const ALIAS = {palm: 'wave', hook4: 'hook', wrapBack: 'grip'};

// a pose's arm -> one full spec. a.hand is a shape name or {shape, c, s, t, view, turn, pitch}; the arm may also carry
// view / turn / pitch (and the older palmSide: true).
function resolve(a) {
  const h = a.hand === undefined ? 'open' : a.hand, o = typeof h === 'string' ? {shape: h} : h;
  const name = ALIAS[o.shape] || o.shape || 'open', b = SHAPES[name] || SHAPES.open;
  const pick = k => a[k] !== undefined ? a[k] : o[k] !== undefined ? o[k] : b[k];
  return {name, c: o.c || b.c, s: o.s || b.s, t: {...b.t, ...(o.t || {})},
    view: pick('view') || (a.palmSide ? 'palm' : 'back'), turn: pick('turn') || 0, pitch: pick('pitch') || 0};
}

// ============================================================ pose the skeleton and project it
function skeleton(S) {
  const mz = S.view === 'palm' ? -1 : 1, ct = Math.cos(rad(S.turn)), st = Math.sin(rad(S.turn)), cp = Math.cos(rad(S.pitch)), sp = Math.sin(rad(S.pitch));
  const proj = v => {
    const z0 = v[2] * mz, y = v[1] * ct - z0 * st, z1 = v[1] * st + z0 * ct;
    return {p: [v[0] * cp - z1 * sp, y], z: v[0] * sp + z1 * cp, v};
  };
  const fingers = FINGERS.map((F, i) => {
    const c = typeof S.c[i] === 'number' ? [S.c[i], S.c[i] * 1.1, S.c[i] * .7] : S.c[i], s = rad(S.s[i] || 0);
    const d0 = [Math.cos(s), Math.sin(s), 0];
    const J = [F.k]; let th = 0;
    for (let j = 0; j < 3; j++) { th += rad(c[j]); J.push(add(J[j], mul(add(mul(d0, Math.cos(th)), [0, 0, -Math.sin(th)]), F.l[j]))); }
    return {J: J.map(proj), w: F.w, l: F.l};
  });
  const T = S.t, o = rad(T.out), om = rad(T.opp);
  let d = [Math.cos(o), -Math.sin(o) * Math.cos(om), -Math.sin(o) * Math.sin(om)];
  const TJ = [THUMB.b, add(THUMB.b, mul(d, THUMB.l[0]))], G = [14, 2.5, -7.5];
  for (let j = 0; j < 2; j++) {
    const g = sub(G, TJ[j + 1]), n = nrm(sub(g, mul(d, dot(g, d)))), th = rad((T.c || [0, 0])[j] || 0);
    d = nrm(add(mul(d, Math.cos(th)), mul(n, Math.sin(th))));
    TJ.push(add(TJ[j + 1], mul(d, THUMB.l[j + 1])));
  }
  const thumb = {J: TJ.map(proj), w: THUMB.w, l: THUMB.l};
  // the palm: a hull of spheres. Wrist corners, heel, knuckles (set back so the palm ends at the finger roots), thumb base.
  const balls = [[[1.2, -3.7, 0], 3.7], [[1.2, 3.9, 0], 3.7], [[6.4, 5.4, -.6], 4.2], [[5, -4.6, -.8], 4.1],
    ...FINGERS.map((F, i) => [[F.k[0] - 3.3, F.k[1] * .93, 0], PALM_T + (i === 1 ? .1 : 0)]),
    [lerp(TJ[0], TJ[1], .62), 4.3]].map(([c, r]) => ({...proj(c), r}));
  return {proj, fingers, thumb, balls, mz, nz: ct * cp, S};
}

// ============================================================ 2D shapes
function hull(P) {
  const Q = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of Q) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of Q.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// a closed smooth path through a polygon: quadratic curves from edge midpoint to edge midpoint
function closed(V) {
  const n = V.length; let s = 'M' + pt(lerp(V[n - 1], V[0], .5));
  for (let i = 0; i < n; i++) s += 'Q' + pt(V[i]) + ' ' + pt(lerp(V[i], V[(i + 1) % n], .5));
  return s + 'Z';
}
const thin = (V, d) => V.filter((p, i) => i === 0 || len(sub(p, V[i - 1])) > d);
function palmPath(balls) {
  const P = [];
  for (const b of balls) for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; P.push([b.p[0] + Math.cos(a) * b.r, b.p[1] + Math.sin(a) * b.r]); }
  const H = hull(P), keep = [];
  for (const p of H) if (!keep.length || len(sub(p, keep[keep.length - 1])) > 2.1) keep.push(p);
  if (keep.length > 3 && len(sub(keep[0], keep[keep.length - 1])) < 1.5) keep.pop();
  return closed(keep);
}
function segX(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const q = sub(c, a), u = (q[0] * s[1] - q[1] * s[0]) / den, v = (q[0] * r[1] - q[1] * r[0]) / den;
  return u > 1e-6 && u < 1 - 1e-6 && v > 1e-6 && v < 1 - 1e-6 ? add(a, mul(r, u)) : null;
}
function untangle(P) {
  const Q = P.slice();
  for (let i = 0; i < Q.length - 3; i++) for (let j = Q.length - 2; j > i + 1; j--) {
    const x = segX(Q[i], Q[i + 1], Q[j], Q[j + 1]);
    if (x) { Q.splice(i + 1, j - i, x); break; }
  }
  return Q;
}
// a tapered capsule along a centreline: points P with half widths HW, round ends
function capsule(P, HW) {
  let total = 0; for (let i = 1; i < P.length; i++) total += len(sub(P[i], P[i - 1]));
  if (P.length < 2 || total < .6) {
    const c = P[0], r = HW[0], V = [];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; V.push([c[0] + Math.cos(a) * r * 1.08, c[1] + Math.sin(a) * r * 1.08]); }
    return closed(V);
  }
  // a dense centreline: Catmull-Rom through the joints
  const C = [], W = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || sub(mul(P[i], 2), P[i + 1]), p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || sub(mul(P[i + 1], 2), P[i]);
    const k = P.length === 2 ? 1 : 2;
    for (let j = 0; j < k; j++) {
      const u = j / k, u2 = u * u, u3 = u2 * u;
      C.push([0, 1].map(q => .5 * (2 * p1[q] + (p2[q] - p0[q]) * u + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * u3)));
      W.push(HW[i] + (HW[i + 1] - HW[i]) * u);
    }
  }
  C.push(P[P.length - 1]); W.push(HW[HW.length - 1]);
  const n = C.length, T = C.map((c, i) => nrm(sub(C[Math.min(i + 1, n - 1)], C[Math.max(i - 1, 0)])));
  let L = C.map((c, i) => [c[0] - T[i][1] * W[i], c[1] + T[i][0] * W[i]]), R = C.map((c, i) => [c[0] + T[i][1] * W[i], c[1] - T[i][0] * W[i]]);
  L = thin(untangle(L), 1.3); R = thin(untangle(R), 1.3);
  const cap = (c, t, r, angs) => angs.map(a => { const v = rot2([-t[1], t[0]], -a); return [c[0] + v[0] * r * 1.1, c[1] + v[1] * r * 1.1]; });
  const V = [...L, ...cap(C[n - 1], T[n - 1], W[n - 1], [45, 90, 135]), ...R.reverse(), ...cap(C[0], T[0], W[0], [225, 270, 315])];
  return closed(V);
}

// ============================================================ drawing
const use = (i, a) => `<use xlink:href="#${i}" ${a}/>`;
// split a finger's joint chain into runs that can each be drawn as one capsule: a new run starts where the chain folds
// back over itself in the picture. A segment that points at (or away from) the viewer just shortens its run.
function runs(J, l) {
  const seg = J.slice(1).map((b, i) => { const v = sub(b.p, J[i].p), pl = len(v); return {v, pl, sig: pl >= l[i] * .3}; });
  const out = [[0, 1]]; let last = seg[0].sig ? seg[0] : null;
  for (let j = 1; j < seg.length; j++) {
    const b = seg[j];
    if (b.sig && last && Math.acos(clamp(dot(last.v, b.v) / (last.pl * b.pl), -1, 1)) * 180 / Math.PI > 100) out.push([j, j + 1]);
    else out[out.length - 1][1] = j + 1;
    if (b.sig) last = b;
  }
  return out;
}
/* draw one hand. o: {L: light in hand space (2D unit), ow: outline width in hand units, split: depth below which a form
   goes on the under layer (behind whatever the hand holds), cuffRel: deg the cuff turns with the forearm, lod: 'small'
   drops the inner detail, flat: no shading (construction diagram), noDetail, noCuff}.
   Returns {svg, under, sil, silUnder}: sil strings are <use> lists for the rig's shadow masks. */
function draw(ctx, a, o = {}) {
  const S = a.c ? a : resolve(a), K = skeleton(S), L = o.L || [-.6, -.8], ow = o.ow === undefined ? 2.5 : o.ow;
  const small = o.lod === 'small', thinW = ow * (small ? .5 : .42) * 2;
  const persp = z => 1 + clamp(z * .016, -.14, .26);
  const forms = [];   // {id, d, z, front, kind, axis}
  const addRuns = (J, l, w, taper, kind, baseZ) => {
    const R = runs(J, l);
    R.forEach(([i0, i1], ri) => {
      // joints that land almost on top of the one before (a bone seen end-on) would kink the centreline: drop them
      const all = J.slice(i0, i1 + 1).map((q, k) => ({...q, hw: w / 2 * taper[i0 + k] * persp(q.z)})), pts = [all[0]];
      for (let k = 1; k < all.length; k++) {
        const prev = pts[pts.length - 1];
        if (len(sub(all[k].p, prev.p)) >= 1.6) pts.push(all[k]);
        else if (all[k].z > prev.z) pts[pts.length - 1] = {...all[k], p: lerp(prev.p, all[k].p, .5)};   // keep the nearer, fatter end
      }
      const P = pts.map(q => q.p), HW = pts.map(q => q.hw);
      const z = pts.reduce((s, q) => s + q.z, 0) / pts.length + ri * .01;
      forms.push({d: capsule(P, HW), z, zMax: Math.max(...pts.map(q => q.z)), rel: z - baseZ, kind, tip: i1 === J.length - 1, P, HW, w: w * persp(z)});
    });
  };
  K.fingers.forEach((F, i) => addRuns(F.J, F.l, F.w, [1, 1.03, 1, .94], 'f' + i, F.J[0].z));
  // the thumb's first bone lives inside the palm; draw from part way along it so the thumb grows out of its base
  {
    const T = K.thumb, J = T.J;
    addRuns(J, T.l, T.w, [1.16, 1.06, .98, .9], 't', K.proj([THUMB.b[0], THUMB.b[1], 0]).z);
  }
  for (const q of forms) { q.front = q.rel > (q.kind === 't' ? 2.4 : 1.1); q.under = o.split !== undefined && q.zMax < o.split; q.id = ctx.def(q.d); }
  const palm = {d: palmPath(K.balls)}; palm.id = ctx.def(palm.d); palm.clip = ctx.clip(palm.id);
  // slide direction for a form's shade: mostly across its own axis, so a finger is lit along one side, not on its tip
  const slide = q => {
    const ax = q.P.length > 1 ? sub(q.P[q.P.length - 1], q.P[0]) : [0, 0];
    if (len(ax) < 1.5) return L;
    const t = nrm(ax), n = [-t[1], t[0]], dn = dot(L, n), dt = dot(L, t);
    return nrm(add(mul(n, Math.sign(dn || 1) * Math.max(Math.abs(dn), .6)), mul(t, dt * .55)));
  };
  // the outer line: every form stroked once, in one group, slid a little away from the light so it is heavier in the shade
  const lines = ids => ids.length ? `<g fill="none" stroke="${OUT}" stroke-width="${f(2 * ow)}" stroke-linejoin="round" transform="translate(${pt(mul(L, -ow * .45))})">${ids.map(i => `<use xlink:href="#${i}"/>`).join('')}</g>` : '';
  const shaded = (q, wc, dir, inner) => {
    const edge = inner ? ` stroke="${OUT}" stroke-width="${f(thinW)}" stroke-linejoin="round"` : '';
    if (o.flat) return use(q.id, `fill="${GLOVE.base}"${edge}`);
    const c = q.clip || (q.clip = ctx.clip(q.id));
    const bands = small ? [[.2, 'mid'], [.42, 'base']] : [[.13, 'mid'], [.29, 'base'], [.6, 'light']];
    return use(q.id, `fill="${GLOVE.core}"${edge}`) + `<g clip-path="url(#${c})">` + bands.map(([k, key]) => use(q.id, `fill="${GLOVE[key]}" transform="translate(${pt(mul(dir, k * wc))})"`)).join('') + (q.inner || '') + '</g>';
  };
  // a finger or thumb: its own thin inner line (so forms that overlap are told apart) and its shade
  const form = q => shaded(q, q.w, slide(q), true);

  // ---------- the cuff: a rolled band round the wrist, turned with the forearm
  const cr = o.cuffRel || 0, Lc = rot2(L, -cr);
  const cuff = (() => {
    const sp = Math.abs(Math.sin(rad(S.pitch))), ct = Math.cos(rad(S.turn)), st = Math.sin(rad(S.turn));
    const bent = clamp(Math.abs(cr) / 80), half = (Math.hypot(6.6 * ct, 4.9 * st) * (1 - bent) + 5.6 * bent) + 3 + sp, ax = 3.5 + 4.4 * sp, cx = -3 * Math.cos(rad(S.pitch)) - 1.6 * sp;
    const V = [];
    for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = .62;   // a superellipse: a pill
      V.push([cx + ax * Math.sign(c) * Math.pow(Math.abs(c), e), half * Math.sign(s) * Math.pow(Math.abs(s), e)]); }
    const q = {d: closed(V), P: [[cx, -half], [cx, half]], w: ax * 2.4};
    q.id = ctx.def(q.d);
    if (!small && !o.flat && !o.noDetail) q.inner = `<path d="M${f(cx - ax * .5)} ${f(-half * .72)}Q${f(cx - ax * .78)} 0 ${f(cx - ax * .5)} ${f(half * .72)}" fill="none" stroke="${GLOVE.seam}" stroke-width="1" stroke-linecap="round"/>`;
    return q;
  })();
  const inCuff = s => `<g transform="rotate(${f(cr)})">${s}</g>`;
  const cuffLine = o.noCuff ? '' : inCuff(use(cuff.id, `fill="none" stroke="${OUT}" stroke-width="${f(2 * ow)}" stroke-linejoin="round" transform="translate(${pt(mul(Lc, -ow * .45))})"`));
  const cuffFill = o.noCuff ? '' : inCuff(shaded(cuff, cuff.w, nrm(add(mul(Lc, .5), [Math.sign(Lc[0] || 1) * .8, 0]))));
  const cuffBehind = S.pitch > 32;

  // ---------- details on the side of the hand that faces us
  let detail = '';
  if (!small && !o.flat && !o.noDetail && K.nz > .6) {
    const P3 = (x, y) => K.proj([x, y, PALM_T * .92 * K.mz]).p, k = clamp((K.nz - .6) / .3);
    if (S.view !== 'palm') {
      // back of the glove: three darts running up to the knuckles
      detail += `<path d="${FINGERS.map((F, i) => `M${pt(P3(6.4, F.k[1] * .5))}L${pt(P3(F.k[0] - 3.6, F.k[1] * .8))}`).join('')}" fill="none" stroke="${OUT}" stroke-width="${f(ow * .36)}" stroke-linecap="round" opacity="${f(.55 + .35 * k)}"/>`;
    } else {
      // palm: the crease round the thumb's mound and the one under the finger roots
      const q = (pts) => 'M' + pt(P3(...pts[0])) + 'Q' + pt(P3(...pts[1])) + ' ' + pt(P3(...pts[2]));
      detail += `<path d="${q([[2.6, -.6], [8.6, .6], [10.4, -5.2]])}${q([[10.2, -2.2], [12.2, 2.4], [10.4, 7.2]])}" fill="none" stroke="${GLOVE.seam}" stroke-width="1.15" stroke-linecap="round"/>`;
      detail += `<path d="${FINGERS.map(F => { const a = P3(F.k[0] - .6, F.k[1] - 2.3), b = P3(F.k[0] + .5, F.k[1]), c = P3(F.k[0] - .6, F.k[1] + 2.3); return 'M' + pt(a) + 'Q' + pt(b) + ' ' + pt(c); }).join('')}" fill="none" stroke="${GLOVE.seam}" stroke-width=".95" stroke-linecap="round"/>`;
      // a soft pad of light on the thumb's mound and on the heel
      detail += `<ellipse cx="${f(P3(5.6, -3.6)[0])}" cy="${f(P3(5.6, -3.6)[1])}" rx="2.6" ry="${f(2 * Math.abs(Math.cos(rad(S.turn))) + .4)}" fill="${GLOVE.light}" opacity=".7"/>`;
    }
  }
  // knuckle marks: a short crease on the outside of every bend that lies in the picture
  const marks = q => {
    if (small || o.flat || o.noDetail || q.P.length < 3) return '';
    let s = '';
    for (let i = 1; i < q.P.length - 1; i++) {
      const a = nrm(sub(q.P[i], q.P[i - 1])), b = nrm(sub(q.P[i + 1], q.P[i])), crs = a[0] * b[1] - a[1] * b[0], ang = Math.asin(clamp(crs, -1, 1)) * 180 / Math.PI;
      if (Math.abs(ang) < 20) continue;
      const t = nrm(add(a, b)), n = mul([-t[1], t[0]], -Math.sign(crs)), hw = q.HW[i];
      const c = add(q.P[i], mul(n, hw * .52)), e = mul(t, hw * .5);
      s += `<path d="M${pt(sub(c, e))}Q${pt(add(c, mul(n, hw * .34)))} ${pt(add(c, e))}" fill="none" stroke="${GLOVE.seam}" stroke-width=".95" stroke-linecap="round"/>`;
    }
    return s;
  };
  for (const q of forms) q.inner = marks(q);

  // ---------- assemble. Under layer (behind what the hand holds), then the main layer:
  // lines of everything, far forms, palm, details, shadows of the near forms on the palm, near forms, cuff.
  const castV = mul(L, -1);
  const layer = (list, withPalm) => {
    if (!list.length && !withPalm) return '';
    let s = (withPalm && cuffBehind ? cuffLine + cuffFill : '');
    s += lines([...list.map(q => q.id), ...(withPalm ? [palm.id] : [])]) + (withPalm && !cuffBehind ? cuffLine : '');
    const far = list.filter(q => !q.front || !withPalm).sort((a, b) => a.z - b.z), near = withPalm ? list.filter(q => q.front).sort((a, b) => a.z - b.z) : [];
    s += far.map(form).join('');
    if (withPalm) {
      s += shaded(palm, 19, L) + detail;
      if (!o.flat && near.length) s += `<g clip-path="url(#${palm.clip})">` + near.map(q => use(q.id, `fill="${GLOVE.cast}" transform="translate(${pt(mul(castV, 1.5 + clamp(q.rel * .22, 0, 1.6)))})"`)).join('') + '</g>';
      s += near.map(form).join('');
      if (!cuffBehind) s += cuffFill;
    }
    return s;
  };
  const main = forms.filter(q => !q.under), under = forms.filter(q => q.under);
  const silOf = (list, withPalm) => list.map(q => use(q.id, `stroke-width="${f(2 * ow)}" stroke-linejoin="round"`)).join('') +
    (withPalm ? use(palm.id, `stroke-width="${f(2 * ow)}" stroke-linejoin="round"`) + (o.noCuff ? '' : inCuff(use(cuff.id, `stroke-width="${f(2 * ow)}" stroke-linejoin="round"`))) : '');
  return {svg: layer(main, true), under: layer(under, false), sil: silOf(main, true), silUnder: silOf(under, false), K, forms};
}

// the construction diagram's first step: bones, joints and the palm's spheres
function bones(a, o = {}) {
  const S = a.c ? a : resolve(a), K = skeleton(S);
  let s = K.balls.map(b => `<circle cx="${f(b.p[0])}" cy="${f(b.p[1])}" r="${f(b.r)}" fill="${o.ball || '#7ef0c4'}" fill-opacity=".16" stroke="${o.ball || '#7ef0c4'}" stroke-width=".6"/>`).join('');
  for (const F of [...K.fingers, K.thumb]) {
    s += `<path d="M${F.J.map(j => pt(j.p)).join('L')}" fill="none" stroke="${o.bone || '#fff2e0'}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += F.J.map((j, i) => `<circle cx="${f(j.p[0])}" cy="${f(j.p[1])}" r="${i === F.J.length - 1 ? 1.1 : 1.6}" fill="${i === F.J.length - 1 ? (o.bone || '#fff2e0') : (o.joint || '#ff6f61')}"/>`).join('');
  }
  return s;
}

return {draw, bones, resolve, skeleton, SHAPES, ALIAS, GLOVE, FINGERS, THUMB};
});
