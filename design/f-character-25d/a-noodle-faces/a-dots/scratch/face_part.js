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
const EYE_W = 2.5, EYE_H = 3.45;
const SIDE = ['ew', 'eh', 'arch', 'open', 'sharp', 'erot', 'ex', 'ey', 'lidT', 'lidB', 'lidTA', 'lidBA', 'lidTC', 'lidBC', 'by', 'ba', 'bc', 'bw', 'bl', 'bx'];
const BASE = {
  ew: 1, eh: 1, arch: 0, open: 1, sharp: 0, erot: 0, ex: 0, ey: 0, lidT: 0, lidB: 0, lidTA: 0, lidBA: 0, lidTC: 0, lidBC: 0, shine: 0,
  by: -6.4, ba: 0, bc: .4, bw: 2.1, bl: 4.4, bx: 0, bt: .5,
  mw: 2.6, mx: 0, my: 0, smile: 1.4, tilt: 0, mo: 0, round: 0, wob: 0, cat: 0, teeth: 0, tongue: 0, lip: 0,
  cheek: 0, blush: .8, blushY: 0, gaze: [0, 0], squash: 0, curl: 0, spring: 0, marks: [],
};
const EXPRESSIONS = {
  neutral:   {},
  fresh:     {eh: 1.06, by: -7.2, ba: 3, bc: .9, smile: 1.6, mo: 2.4, mw: 2.8, teeth: .3, tongue: .6, cheek: .35, blush: 1, squash: -.04, curl: .7, marks: ['sparkle']},
  bored:     {lidT: .45, lidTC: -.1, by: -5.4, ba: -2, bc: 0, smile: -.1, mw: 2, tilt: .3, mx: .8, blush: .5, gaze: [-6, 2], curl: -.3},
  slump:     {lidT: [.58, .62], lidTA: -12, lidTC: .5, by: -5.4, ba: 12, bc: -.2, smile: -.9, wob: .2, mw: 2.2, my: .6, blush: .3, blushY: 1.4, gaze: [0, 6], squash: .08, curl: -1},
  nudge:     {ew: 1.06, eh: 1.1, by: -7.6, ba: 10, bc: .6, smile: .8, mo: .9, round: .8, mw: 1.3, blush: 1.1, curl: .3, gaze: [4, -6]},
  plead:     {ew: 1.28, eh: 1.3, shine: 1, by: -7.4, ba: 20, bc: .1, bw: 2.2, smile: -.5, wob: .35, mw: 1.8, blush: 1.3, squash: .04, curl: -.2, marks: ['tear']},
  sulk:      {lidT: .35, lidTA: -14, by: -5.2, ba: -16, bc: 0, smile: -.8, mw: 1.3, lip: 1, mx: -1, blush: 1.2, gaze: [-7, 4], curl: -.4, marks: ['puff']},
  panic:     {ew: .55, eh: .6, ex: .3, by: -7.6, ba: 22, bc: -.3, bw: 2.4, mw: 3.3, mo: 3, round: .4, wob: .45, smile: -.6, blush: .25, blushY: 2.4, squash: -.1, spring: 1, marks: ['sweat', 'sweat2', 'shock', 'pale']},
  shush:     {lidT: [.42, .1], lidTA: [6, 0], lidB: [.15, 0], by: [-5.6, -7.8], ba: [-6, 8], smile: .2, mo: .9, round: .9, mw: 1, mx: 1.2, blush: .9, gaze: [-9, 0], curl: .2},
  strain:    {arch: 2.4, open: 0, sharp: 1, erot: -88, ew: .95, by: -4.8, ba: -18, bc: .2, bw: 2.4, mw: 3.2, mo: 2.2, teeth: 1, smile: -.3, blush: 1.4, squash: .1, curl: .8, marks: ['bead']},
  relief:    {arch: -1.6, open: 0, ew: 1.05, by: -6.8, ba: 8, bc: .6, mw: 2.1, mo: 2.2, round: .3, smile: 1, tongue: .4, blush: 1.1, squash: -.04, curl: -.3, marks: ['puff']},
  proud:     {arch: 1.8, open: 0, by: -7.2, ba: 12, bc: .3, smile: 1.2, wob: .25, mw: 2.4, blush: 1.3, cheek: .5, curl: .5, marks: ['tear']},
  sleepy:    {lidT: .72, lidTC: .7, lidTA: 6, ey: .4, by: -6, ba: 6, bc: .4, smile: .3, mo: .8, round: 1, mw: .8, blush: .8, squash: .03, curl: -.7, marks: ['zzz']},
  celebrate: {arch: 2.4, open: 0, by: -8.2, bc: 1, smile: 2.4, mo: 3.6, tongue: 1, teeth: .25, mw: 3.6, cheek: 1, blush: 1.4, squash: -.08, curl: 1, marks: ['sparkle']},
  surprised: {ew: .8, eh: .8, by: -8.6, bc: 1.2, smile: 0, mo: 2, round: 1, mw: 1.2, blush: .7, squash: -.07, spring: .5, marks: ['shock']},
  smug:      {lidT: [.45, .3], lidTA: 8, lidTC: -.2, lidB: .2, lidBC: .6, by: [-7.6, -5.8], ba: [6, -8], smile: 1, tilt: 1.2, mx: .8, mw: 2.2, blush: .9, curl: .7},
  ouch:      {arch: -1, open: .15, ew: .9, by: -6.6, ba: 18, smile: -.7, wob: .4, mw: 2.2, blush: .6, blushY: 1, squash: .14, curl: -1, marks: ['wisp', 'tear']},
  deadpan:   {ew: .85, eh: .85, shine: -1, by: -5.6, ba: 0, bc: 0, smile: 0, mw: 2.4, blush: .4, curl: -.2},
  suspicious:{lidT: [.42, .46], lidB: .3, by: [-5, -5.8], ba: [-10, -4], bc: 0, smile: -.3, tilt: -.4, mx: 2, mw: 1.6, blush: .6, gaze: [12, 0]},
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
  for (const u of ucos(12)) {
    let a = Math.max(top(u), lidTop(u)), b = Math.min(bot(u), lidBot(u));
    if (a > b) { const l1 = lidTop(u) > bot(u), l2 = lidBot(u) < top(u); a = b = l1 && !l2 ? bot(u) : l2 && !l1 ? top(u) : (Math.min(lidTop(u), bot(u)) + Math.max(lidBot(u), top(u))) / 2; }
    T.push([u, a]); B.push([u, b]);
  }
  const thick = Math.max(...T.map((q, k) => B[k][1] - q[1]));
  return {W, H, T, B, thick, at: u => { let k = 0; while (k < 11 && T[k + 1][0] < u) k++; const w = (u - T[k][0]) / ((T[k + 1][0] - T[k][0]) || 1); return [T[k][1] + (T[k + 1][1] - T[k][1]) * w, B[k][1] + (B[k + 1][1] - B[k][1]) * w]; }};
}
function eyeSvg(E, i, os, g, blink, lod) {
  const G0 = eyeGeom(E, i, os, blink), {W, T, B, thick} = G0;
  const X = u => os * u * W;
  const pts = [...T.map(q => [X(q[0]), q[1]]), ...B.slice(1, -1).reverse().map(q => [X(q[0]), q[1]])];
  const small = lod === 'small' || lod === 'tray';
  const lw = (small ? (lod === 'tray' ? 2.6 : 2.1) : 1.75) - (small ? .9 : .85) * clamp(thick / 2.4);
  // close the outline smoothly: quadratic through midpoints all the way round
  const n = pts.length, m = k => lerp(pts[k % n], pts[(k + 1) % n], .5);
  let d = 'M' + pt(m(0));
  for (let k = 1; k <= n; k++) d += 'Q' + pt(pts[k % n]) + ' ' + pt(m(k));
  let s = `<path d="${d}Z" fill="${EYE}" stroke="${EYE}" stroke-width="${f(lw)}" stroke-linejoin="round"/>`;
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
  const bw = E.bw[i] * (lod === 'small' ? 1.25 : lod === 'tray' ? 1.3 : 1);
  if (bw < .15) return '';
  const L = E.bl[i], c0 = E.bx[i], ta = Math.tan(E.ba[i] * Math.PI / 180), bc = E.bc[i], bt = E.bt;
  const C = s => { const u = -L / 2 + s * L; return [os * (c0 + u), E.by[i] + dy + ta * u - bc * (1 - (2 * u / L) ** 2)]; };
  const K = 6, P = [], N = [];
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
  const yc = (x, k) => sm * k * (1 - x * x) - sm * k * .5 - E.tilt * x + E.wob * Math.sin((x + 1) * Math.PI * 2.5) + E.cat * (1 - (2 * Math.abs(x) - 1) ** 2);
  const env = x => Math.sqrt(Math.max(0, 1 - x * x));
  const up = x => yc(x, flat) - mo * rd * .5 * env(x), lo = x => yc(x, 1) + mo * (1 - .5 * rd) * env(x);
  const xs = ucos(10);
  const U = xs.map(x => [x * w, up(x)]), Lo = xs.map(x => [x * w, lo(x)]);
  const small = lod === 'small' || lod === 'tray';
  const lw = (lod === 'tray' ? 2.5 : small ? 2.1 : 1.65) - .45 * clamp(mo / 1.5);
  let s = '';
  const closed = 'M' + pt(U[0]) + smoothTail(U) + smoothTail(Lo.slice().reverse()) + 'Z';
  if (mo < .05) return `<path d="M${pt(U[0])}${smoothTail(U)}" fill="none" stroke="${EYE}" stroke-width="${f(lw)}" stroke-linecap="round"/>` + lipSvg(E, lo, lw);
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
      const P = k === 'puff' ? [[mouthQ[0] + 6.5 * m, mouthQ[1] + .5, 1]] : [[15.5 * m, -14, 1.1], [19 * m, -9, .75]];
      for (const [x, y, sc] of P) s += `<path transform="translate(${f(x)} ${f(y)}) scale(${f(sc * m)} ${f(sc)})" d="M-2.6 1.4A1.6 1.6 0 0 1 -1.8 -1.4A2 2 0 0 1 1.8 -1.6A1.5 1.5 0 0 1 2.6 1.4Z" fill="#fff6ee" stroke="#c9b3c4" stroke-width=".7"/>`;
    }
    else if (k === 'zzz') s += `<path d="M${X(12)} -16h3l-3 3.4h3M${X(17)} -22.5h4l-4 4.6h4" fill="none" stroke="#c9b3ff" stroke-width="${small ? 1.8 : 1.3}" stroke-linecap="round" stroke-linejoin="round"/>`.replace(/h(-?\d)/g, (mm, v) => 'h' + f(v * m)).replace(/l(-?\d)/g, (mm, v) => 'l' + f(v * m));
    else if (k === 'shock') s += `<path d="M${X(-11)} -20.5l-2.2 -2.6M${X(-4)} -24l-.6 -3.2M${X(12.5)} -19.5l2.2 -2.6" fill="none" stroke="#ff6f61" stroke-width="1.5" stroke-linecap="round"/>`.replace(/l(-?[\d.]+) /g, (mm, v) => 'l' + f(v * m) + ' ');
    else if (k === 'pale') s += `<path d="M${X(-5)} -10.5v4M${X(-2)} -11.6v5.2M${X(1)} -11.8v5.4M${X(4)} -11.2v4.4" fill="none" stroke="#7b6fd6" stroke-width="1" stroke-linecap="round" opacity=".55"/>`;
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
const FACE = {eyeLon: .43, eyeLat: -.05, mouthLat: -.42, blushLon: .74, blushLat: -.25};
function faceSvg(E, fl, yaw, pitch, o = {}) {
  const lod = o.lod, SK = o.SK, blink = o.blink || 0;
  const gv = E.gaze, gl = Math.max(10, Math.hypot(gv[0], gv[1])), g = [gv[0] / gl, gv[1] / gl];
  const gs = o.glasses ? .45 : 1;
  const pr = (lon, lat) => { const a = clamp(lon + yaw, -1.35, 1.35), b = lat - pitch; return {x: 14 * Math.sin(a) * Math.cos(b), y: -14 * Math.sin(b), sx: Math.max(.2, Math.cos(a)), vis: Math.cos(a) > .12}; };
  const at = (q, s, sx) => `<g transform="translate(${f(q.x)} ${f(q.y)}) scale(${f((sx || q.sx) * 100) / 100} 1)">${s}</g>`;
  let under = '', over = '';
  const big = lod === 'tray' ? 1.18 : lod === 'small' ? 1.08 : 1;
  // blush: grows, shrinks, drops away
  if (E.blush > .05) for (const sx of [-1, 1]) {
    const q = pr(sx * FACE.blushLon + g[0] * .07 * gs, FACE.blushLat - E.blushY / 14 - g[1] * .03); if (!q.vis) continue;
    const k = clamp(E.blush, 0, 1.6), sz = (.55 + .35 * k) * (1 - .12 * clamp(E.blushY / 2)), op = clamp(.35 + .35 * k, 0, .92);
    under += at(q, `<ellipse rx="${f(3.4 * sz)}" ry="${f(2 * sz)}" fill="${fl.blush}" opacity="${f(op * 100) / 100}"/>` +
      (k > 1.15 && lod !== 'tray' ? `<path d="M-1.6 -.6l-.7 1.3M0 -.7l-.7 1.3M1.6 -.6l-.7 1.3" stroke="${fl.blush}" stroke-width=".6" stroke-linecap="round"/>` : ''));
  }
  const eyes = [];
  for (const i of [0, 1]) {
    const os = i ? 1 : -1;
    const lon = os * FACE.eyeLon + (E.ex[i] * os) / 14 + g[0] * .2 * gs, lat = FACE.eyeLat - E.ey[i] / 14 - g[1] * .13 * gs;
    const q = pr(lon, lat); if (!q.vis) continue;
    // the eye on the side it looks to is the far one as the eyes swing: it narrows a little more than the sphere says
    const sxE = q.sx * (1 - .16 * Math.max(0, g[0] * os) * gs);
    const Ei = big === 1 ? E : {...E, ew: E.ew.map(v => v * big), eh: E.eh.map(v => v * big)};
    const ey = eyeSvg(Ei, i, os, g, blink, lod);
    const rot = -os * E.erot[i];
    let s = rot ? `<g transform="rotate(${f(rot)})">${ey.svg}</g>` : ey.svg;
    // cheek line: the apple of the cheek pushing up under the outer corner
    if (E.cheek > .2 && lod !== 'tray' && SK) {
      const G0 = ey.geom, yb = G0.H * Math.max(.4, Ei.open[i]) * .9 + 1.4;
      s += `<path d="M${f(os * .2 * G0.W)} ${f(yb + 1)}Q${f(os * 1.3 * G0.W)} ${f(yb + .6)} ${f(os * 1.55 * G0.W)} ${f(yb - 1.4)}" fill="none" stroke="${SK.core}" stroke-width="${f(.6 + .5 * E.cheek)}" stroke-linecap="round" opacity="${f(Math.min(1, E.cheek + .2))}"/>`;
    }
    under += `<g transform="translate(${f(q.x)} ${f(q.y)}) scale(${f(sxE * 100) / 100} 1)">${s}</g>`;
    eyes.push({side: i, os, c: [q.x, q.y], w: ey.geom.W * sxE, bot: ey.geom.H * Math.max(.3, E.open[i])});
    // brow: follows the eye, moves a little less than it; lifts when he looks up
    const dy = -Math.max(0, -g[1]) * 1 + Math.max(0, g[1]) * .5;
    const qb = pr(lon - g[0] * .05 * gs, lat), b = browSvg(E, i, os, lod, dy);
    if (b && qb.vis) over += at(qb, b, sxE);
  }
  // mouth: slides less than the eyes
  const mq = pr(g[0] * .09 * gs + E.mx / 14, FACE.mouthLat - E.my / 14 - g[1] * .05);
  if (mq.vis) under += at(mq, mouthSvg(E, lod));
  const marks = marksSvg(E, E.flip ? -1 : 1, eyes, [mq.x + E.mx * 0, mq.y], lod);
  return {under, over, marks};
}
