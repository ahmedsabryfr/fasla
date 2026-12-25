/* Face A, "dots": solid dark bean eyes with a highlight, thick tapered brows, a blendable mouth, cheeks, blush, head
   squash and comic marks. Expressions are data (EXPRESSIONS below); every numeric parameter blends.
   This module is a face kit: see faces/index.js for the interface the head uses. */
import {OUT, EYE, MOUTH, TONGUE, f, pt, add, sub, mul, nrm, lerp, clamp, smoothTail} from '../kit.js';
import {sweat, sparkle} from '../props.js';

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
  markW: null,   // animation only: {mark: 0..1} opacity of a mark fading in or out (a listed mark need not be in marks)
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
    else if (k === 'markW') r[k] = (t < .5 ? A : B)[k];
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
function eyeSvg(E, i, os, g, blink, lod, lash) {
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
  // two short lashes at the outer corner. They stand on the top edge, so they come down with a blink. Small sizes get one,
  // low and nearly level: higher or steeper it runs into the brow and she looks cross
  if (lash) {
    const tray = lod === 'tray';
    s += (small ? [[.97, 2.3, .5]] : [[.9, 2.2, .9], [.58, 1.6, 1.7]]).map(([u, dx, dy]) => { const y = G0.at(u)[0] - lw * .3, x = os * u * W; return `<path d="M${f(x)} ${f(y)}Q${f(x + os * dx * .7)} ${f(y - dy * .3)} ${f(x + os * dx)} ${f(y - dy)}" fill="none" stroke="${EYE}" stroke-width="${tray ? 1.8 : small ? 1.5 : 1.15}" stroke-linecap="round"/>`; }).join('');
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
  const MW = E.markW || null, list = MW ? [...new Set([...E.marks, ...Object.keys(MW)])] : E.marks;
  for (const k of list) {
    const w = MW && MW[k] !== undefined ? Math.min(1, Math.max(0, MW[k])) : 1, s0 = s;
    if (w <= .004) continue;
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
    if (w < 1 && s !== s0) s = s0 + `<g opacity="${Math.round(w * 100) / 100}">${s.slice(s0.length)}</g>`;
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
    const ey = eyeSvg(Ei, i, os, g, blink, lod, o.lash);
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

// ---------- glasses: round lenses over the dot eyes (drawn by the head with the other accessories)
function glasses(ctx, E, yaw, pitch, lw) {
  let g = '';
  for (const sx of [-1, 1]) { const a = sx * FACE.eyeLon + yaw, x = 14 * Math.sin(a), s = Math.max(.25, Math.cos(a)); if (Math.cos(a) > .15) g += `<ellipse cx="${f(x)}" cy=".7" rx="${f(5 * s)}" ry="4.9" fill="#ffffff" fill-opacity=".22" stroke="${OUT}" stroke-width="${f(lw * .8)}"/><path d="M${f(x - 2.4 * s)} -2 L${f(x - .6 * s)} -3" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".8"/>`; }
  const xb = 14 * Math.sin(yaw);
  g += `<path d="M${f(xb - 1.2)} -.6 Q${f(xb)} -1.8 ${f(xb + 1.2)} -.6" fill="none" stroke="${OUT}" stroke-width="${f(lw * .8)}" stroke-linecap="round"/>`;
  return g;
}

// ---------- the tray icon (24 x 24): one big head, flat two-tone skin, a thick line, the headphones where the state has
// them. The face uses lod 'tray': bigger eyes, lines of 2.2 units or more (1.5 px at 24), one highlight.
// Keys are the states of quip in core/copy.js. Data: {expr, tilt deg, dx, dy, phones, mark: 'sweat'|'z'}.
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
  // around prayer: calm, no brows, no marks
  praySoon:  {expr: {expr: 'neutral', ...NB, smile: 1.3, gaze: [-8, -2]}},
  prayStill: {expr: {expr: 'neutral', ...NB, smile: 1.1, lidT: .16, lidTC: .2}},
  prayWait:  {expr: {expr: 'neutral', ...NB, smile: 1, gaze: [9, -3]}, tilt: 6},
  prayBack:  {expr: {expr: 'fresh', ...NB, marks: [], mo: 1.4, tongue: 0, teeth: 0}},
};
// topTray(mood, lw) -> {back, front}: the bare head's flat crown highlight (the icon never shows a head top)
function renderTray(state, fl, SK, o = {}) {
  const S = state && typeof state === 'object' ? state : TRAY[state];   // a state name, or a TRAY-like entry
  if (!S) throw new Error('no tray state ' + state);
  const E = exprOf(S.expr), s = 9 / 14, lw = 1.4 / s;
  let h = `<circle r="${f(14 + lw)}" fill="${OUT}"/><circle r="14" fill="${SK.core}"/><circle cx="-1.8" cy="-2.2" r="11.8" fill="${SK.base}"/><ellipse cx="-5.6" cy="-7.8" rx="3.4" ry="2" transform="rotate(-32 -5.6 -7.8)" fill="${SK.spec}"/>`;
  const F = faceSvg(E, fl, 0, 0, {lod: 'tray', SK, lash: o.lash});
  h += F.under + F.over;
  const sq = clamp(E.squash, -.2, .2) * .6;
  if (Math.abs(sq) > .004) h = `<g transform="matrix(${f((1 + sq) * 1000) / 1000} 0 0 ${f((1 - sq) * 1000) / 1000} 0 ${f(12 * sq)})">${h}</g>`;
  if (S.phones) h += `<path d="M-15.6 2 C-16 -23 16 -23 15.6 2" fill="none" stroke="${OUT}" stroke-width="5"/><path d="M-15.6 2 C-16 -23 16 -23 15.6 2" fill="none" stroke="#7a5a6c" stroke-width="2"/><rect x="-20.6" y="-5" width="7.6" height="11" rx="3.4" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.2"/><rect x="13" y="-5" width="7.6" height="11" rx="3.4" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.2"/>`;
  else if (o.topTray) { const t = o.topTray(mood(E), lw); h = t.back + h + t.front; }
  h += F.marks;
  const mk = S.mark === 'sweat' ? `<path d="M20.4 2.6C21.8 4.6 22.4 5.8 22.4 6.6A2 2 0 0 1 18.4 6.6C18.4 5.8 19 4.6 20.4 2.6Z" fill="${TEAR_C}" stroke="${TEAR_L}" stroke-width=".8"/>`
    : S.mark === 'z' ? `<path d="M17.6 1.6h4.2l-4.2 4.4h4.2" fill="none" stroke="#c9b3ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` : '';
  const dy = S.phones ? 13.4 : 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g transform="translate(${f(12 + (S.dx || 0))} ${f(dy + (S.dy || 0))}) rotate(${S.tilt || 0}) scale(${f(s * 1000) / 1000})">${h}</g>${mk}</svg>`;
}

// ---------- the face kit
const mood = E => ({perk: clamp(E ? E.curl : 0, -1, 1), fright: clamp(E ? E.spring : 0), tight: 0});
export default {
  key: 'dots', name: 'Dot eyes',
  EXPRESSIONS, BASE, TRAY, exprOf, blendExpr, flipExpr,
  // the expression a pose / opts asks for, mirrored with the pose, with the look added to its gaze
  prepare: (spec, mirrored, look) => faceOf(spec, mirrored, look),
  draw(ctx, E, o) {
    // forehead marks would land on a hat brim
    if (o.hatted) E = {...E, marks: E.marks.filter(k => k !== 'pale')};
    return faceSvg(E, o.fl, o.yaw, o.pitch || 0, {lod: o.lod, blink: o.blink || 0, SK: o.SK, glasses: !!o.glasses, lash: !!o.lash});
  },
  // squash and stretch of the head (sphere, face and top together) about the chin: an SVG transform or ''
  squash(E) {
    const sq = clamp(E.squash, -.25, .25), ky = 1 - sq;
    return Math.abs(sq) > .004 ? `matrix(${f((1 + sq) * 1000) / 1000} 0 0 ${f(ky * 1000) / 1000} 0 ${f(12 * (1 - ky))})` : '';
  },
  mood, hatLift: () => 0, hatFit: 'dots', glasses, renderTray,
};
