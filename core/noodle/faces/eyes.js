/* Face B, "eyes": big cartoon eyes (whites, pupils, lids), brows, a shaped mouth, cheeks, blush, head squash and comic
   marks. Expressions are data (EXPRESSIONS below); numbers and [l, r] pairs blend, strings and marks switch at .5.
   This module is a face kit: see faces/index.js for the interface the head uses. */
import {OUT, EYE, MOUTH, TONGUE, Ctx, use, G, sphere, ramp, f, pt, add, sub, mul, len, nrm, lerp, dot, rotv, clamp, mix, smooth, smoothTail} from '../kit.js';
import {sparkle} from '../props.js';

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
//  animation only (an in-between frame; a still pose leaves them out and draws exactly as before)
//         markW {mark: 0..1}  opacity of each listed mark (a mark fading in or out; a listed mark need not be in marks)
//         shutRamp 0 | 1  1: an eye clamping shut grows its shutKind shape out of the closed lids' line between shut .5
//                      and .85 instead of snapping into it (and two kinds meet in that line)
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
  cheek: 0, blush: .6, sx: 1, sy: 1, curl: 0, curlTight: 0, spring: 0, marks: [], side: 1, markW: null, shutRamp: 0,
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
  // markW (animation): a mark's opacity while it fades in or out
  const MW = E.markW || null, mw = k => (MW && MW[k] !== undefined ? clamp(MW[k], 0, 1) : 1);
  const has = k => (E.marks.includes(k) || (MW && MW[k] !== undefined)) && mw(k) > .004;
  const fade = (k, x) => (!x || mw(k) >= 1 ? x : `<g opacity="${Math.round(mw(k) * 100) / 100}">${x}</g>`);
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
    if (has('flush') && !small) s += fade('flush', [-1.6, 0, 1.6].map(x => `<path d="M${f(x + .5)} -.9 L${f(x - .5)} .9" stroke="${mix(fl.blush, OUT, .35)}" stroke-width=".55" stroke-linecap="round"/>`).join(''));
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
    const amp = shut > .5 && E.shutRamp ? clamp((shut - .5) / .35) : 1;
    if (shut > .5 && amp < 1) {
      // animation: the shutKind shape grows out of the line the closed lids draw at shut = .5 (same points, width and
      // colour there), so an eye closing into a chevron or an arc does not snap, and two kinds meet in that line
      const w = a * .86, k = E.shutKind, sw = tray ? 2.4 : small ? 2.2 : 1.7;
      let tT = E.lidT[i], tB = E.lidB[i] + E.cheek * .12; const gap = Math.max(0, 1.02 - tT - tB); tT += gap * .78; tB += gap * .22;
      const par = (t, tilt, curve, top) => { const sg = top ? 1 : -1, y0 = top ? -b + 2 * b * t : b - 2 * b * t; return x => { const s = x / a * sx; return y0 + sg * (tilt * s * b * .5 + curve * (1 - s * s) * b * .4); }; };
      const yT = par(tT, E.lidTTilt[i], E.lidTCurve[i] * .4, true), yB = par(tB, E.lidBTilt[i], E.lidBCurve[i] + E.cheek * .9, false);
      const base = u => { const x = -a * .82 + a * 1.64 * u, eh = b * Math.sqrt(1 - x * x / (a * a)); return [x, clamp((yT(x) + yB(x)) / 2, -eh, eh)]; };
      const qb = (p0, c, p1, u) => [0, 1].map(j => (1 - u) * (1 - u) * p0[j] + 2 * u * (1 - u) * c[j] + u * u * p1[j]);
      let P, B;
      if (k === 'squeeze') {
        // outer end -> inner corner -> outer end; at amp 0 it runs along the lid line and back
        const o0 = [sx * w, -2.8], v = [-sx * w * .7, .2], o1 = [sx * w, 3];
        P = [0, 1, 2, 3].map(j => lerp(o0, v, j / 3)).concat([1, 2, 3].map(j => lerp(v, o1, j / 3)));
        const ub = j => (sx > 0 ? 1 - j / 3 : j / 3);
        B = [0, 1, 2, 3].map(j => base(ub(j))).concat([2, 1, 0].map(j => base(ub(j))));
      } else {
        const [p0, c, p1] = k === 'happy' ? [[-w, 1.6], [0, -4.6 - E.cheek], [w, 1.6]] : k === 'calm' ? [[-w, 0], [0, 3.6], [w, 0]] : [[-w, .6], [0, .6], [w, .6]];
        P = Array.from({length: 7}, (_, j) => qb(p0, c, p1, j / 6));
        B = Array.from({length: 7}, (_, j) => base(j / 6));
      }
      const Q = P.map((q, j) => lerp(B[j], q, amp)), lw0 = LW * 1.2;
      e += `<path d="${k === 'squeeze' ? 'M' + Q.map(pt).join('L') : smooth(Q)}" fill="none" stroke="${mix(OUT, EYE, amp)}" stroke-width="${f(lw0 + (sw - lw0) * amp)}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (k === 'squeeze' && !small && amp > .3) e += `<path d="M${f(sx * (w + 1.2))} ${f(-4)} l${f(sx * .9)} -1.2 M${f(sx * (w + 1.4))} 4.2 l${f(sx * .9)} 1.2" stroke="${EYE}" stroke-width=".8" stroke-linecap="round" opacity="${Math.round((amp - .3) / .7 * 100) / 100}"/>`;
    } else if (shut > .5) {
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
              if (has('sparkle')) inner += fade('sparkle', sparkle([px + pr * .42, py + pr * .3], pr * .085, '#fff'));
              inner += `<circle cx="${f(px - pr * .32)}" cy="${f(py - pr * .38)}" r="${f(pr * (E.shine > 1.5 ? .36 : .33))}" fill="#fff"/>`;
              if (E.shine > 1.5) inner += `<circle cx="${f(px + pr * .38)}" cy="${f(py + pr * .4)}" r="${f(pr * .17)}" fill="#fff"/>`;
            } else if (hs && small && pr > 1.6) inner += `<circle cx="${f(px - pr * .3)}" cy="${f(py - pr * .35)}" r="${f(pr * .34)}" fill="#fff"/>`;
          }
        }
        // tears welling: water filling the bottom of the eye, a bright line on top
        if (has('well') && !tray) {
          const wy = b * .38, Q = [[-a - 1, wy + .3], [-a * .5, wy - .35], [0, wy + .25], [a * .5, wy - .3], [a + 1, wy + .2], [a + 1, b + 1], [-a - 1, b + 1]];
          inner += fade('well', `<path d="M${Q.map(pt).join('L')}Z" fill="#8fd6ff" opacity=".85"/>` + (small ? '' : `<path d="M${f(-a * .55)} ${f(wy + .35)} Q${f(-a * .1)} ${f(wy - .2)} ${f(a * .3)} ${f(wy + .3)}" fill="none" stroke="#fff" stroke-width=".7" stroke-linecap="round"/>`));
        }
        const white = wd ? use(wd.id, 'fill="#fff"') : `<ellipse rx="${f(a)}" ry="${f(b)}" fill="#fff"/>`;
        const clip = wd ? ctx.clip(wd.id) : ctx.raw(id => `<clipPath id="${id}"><ellipse rx="${f(a)}" ry="${f(b)}"/></clipPath>`);
        e += white + `<g clip-path="url(#${clip})">${inner}</g>`;
        e += wd ? use(wd.id, `fill="none" stroke="${OUT}" stroke-width="${f(RING * (wd.top ? .72 : 1))}" stroke-linejoin="round"`) : `<ellipse rx="${f(a)}" ry="${f(b)}" fill="none" stroke="${OUT}" stroke-width="${f(RING)}"/>`;
        if (wd && wd.top) e += `<path d="${wd.top}" fill="none" stroke="${OUT}" stroke-width="${f(LW * (small ? 1.4 : 1.8))}" stroke-linecap="round"/>`;
        if (wd && wd.bot && lidB) e += `<path d="${wd.bot}" fill="none" stroke="${OUT}" stroke-width="${f(LW * .85)}" stroke-linecap="round"/>`;
      }
    }
    // two short lashes at the outer corner, standing on the top lid's edge (the closed line when the eye is shut)
    if (o.lash) {
      const k = clamp(Math.max(blink, shut > 0 ? shut * 2 : 0)), tT = clamp(E.lidT[i] + (1 - E.lidT[i]) * k * .78, 0, 1), lid = -b + 2 * b * tT;
      e += (small ? [[16, 2, .5]] : [[30, 2.1, .9], [56, 1.4, 1.9]]).map(([q, dx, dy], j) => {
        const r = q * Math.PI / 180, x = sx * a * Math.cos(r), y = Math.max(-b * Math.sin(r), Math.min(lid, b * .25));
        return `<path d="M${f(x)} ${f(y)}Q${f(x + sx * dx * .7)} ${f(y - dy * .3)} ${f(x + sx * dx)} ${f(y - dy)}" fill="none" stroke="${EYE}" stroke-width="${tray ? 1.8 : small ? 1.5 : 1.15}" stroke-linecap="round"/>`;
      }).join('');
    }
    // tears streaming down from the outer corner
    if (has('tears') && !tray) e += fade('tears', `<path d="M${f(sx * a * .6)} ${f(b * .7)} Q${f(sx * (a + .6))} ${f(b + 3)} ${f(sx * (a - .2))} ${f(b + 7)} Q${f(sx * (a + 1.6))} ${f(b + 4)} ${f(sx * (a * .9))} ${f(b * .7)}Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width=".5"/>`);
    if (has('tear') && sx === S) e += fade('tear', `<g transform="translate(${f(sx * (a + .2))} ${f(b * .95)}) scale(${tray ? .55 : .38})">` + sweatShape() + '</g>');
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
        marks += fade('soul', `<path d="M${f(x0)} ${f(y0)} C${f(x0 - S * 6)} ${f(y0 + 1)} ${f(gx + S * 1)} ${f(gy + 12)} ${f(gx + S * 1.2)} ${f(gy + 3)} L${f(gx - S * 1.6)} ${f(gy + 3)} C${f(gx - S * 3)} ${f(gy + 12)} ${f(x0 - S * 5)} ${f(y0 + 2.6)} ${f(x0)} ${f(y0)}Z" fill="#f4fbff" opacity=".7"/>` +
          `<g transform="translate(${f(gx)} ${f(gy)})"><path d="M-4 3.4 C-4.6 -1 -4 -5.4 0 -5.4 C4 -5.4 4.6 -1 4 3.4 L2.6 2.2 L1.4 3.6 L0 2.2 L-1.4 3.6 L-2.6 2.2Z" fill="#f4fbff" stroke="#9fb6cc" stroke-width=".7" stroke-linejoin="round"/>` +
          `<path d="M-2.2 -1.6 Q-1.4 -.8 -.6 -1.6 M.6 -1.6 Q1.4 -.8 2.2 -1.6" fill="none" stroke="${EYE}" stroke-width=".6" stroke-linecap="round"/><ellipse cy=".8" rx=".7" ry=".5" fill="${EYE}"/></g>`);
      }
    }
  }

  // ---------- marks round the head (in head space, one-sided ones on side S)
  const big = tray ? 1.5 : small ? 1.3 : 1;
  if (has('sweat')) marks += fade('sweat', `<g transform="translate(${f(S * 12.6)} -8.4) rotate(${S * 18}) scale(${f(.62 * big)})">${sweatShape()}</g>`);
  if (has('sweats')) { let acc = ''; for (const [x, y, r, s] of [[-14, -11, -30, .66], [14.6, -12.6, 34, .56], [16.2, -2, 40, .42], [-16.4, -1, -46, .4]]) acc += `<g transform="translate(${f(x)} ${f(y)}) rotate(${r}) scale(${f(s * big)})">${sweatShape()}</g>`; marks += fade('sweats', acc); }
  if (has('drip')) marks += fade('drip', `<g transform="translate(${f(S * 12.8)} -7.4) rotate(${-S * 10}) scale(${f(.5 * big)})">${sweatShape()}</g>`);
  if (has('shock') && !tray) marks += fade('shock', [[-15, -16, -21, -21], [0, -21, 0, -28], [15, -16, 21, -21], [-18.5, -6, -25, -7], [18.5, -6, 25, -7]].map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${OUT}" stroke-width="${f(1.3 * big)}" stroke-linecap="round"/>`).join(''));
  if (has('vein')) marks += fade('vein', `<g transform="translate(${f(S * 7.6)} -11) rotate(${S * 14})" fill="none" stroke="#d6283a" stroke-width="${f(1.1 * big)}" stroke-linecap="round">${[0, 90, 180, 270].map(r => `<path transform="rotate(${r})" d="M.8 -2.4 Q.7 -.8 2.4 -.8"/>`).join('')}</g>`);
  if (has('steam') && !small) { let acc = ''; for (const [sx, k] of [[S, 1], [S, .6]]) acc += `<path transform="translate(${f(sx * (k > .8 ? 12.4 : 15.4))} ${k > .8 ? -10.6 : -4}) scale(${f(sx * k)} ${f(k)}) rotate(-20)" d="M0 0 C2.6 -1 2 -3.8 4.4 -4.2 C6.8 -4.6 7.4 -2 9 -3.4 C10.2 -6.6 7 -9 4.6 -7.6 C3.6 -10 -.4 -9 .2 -6.4 C-2 -5.6 -1.8 -1.2 0 0Z" fill="#fdf7f2" stroke="#b9a9b8" stroke-width=".7"/>`; marks += fade('steam', acc); }
  if (has('puff') && !tray) marks += fade('puff', `<g transform="translate(${f(S * 9)} 12.6)" fill="#fdf7f2" stroke="#b9a9b8" stroke-width=".6"><circle cx="${f(S * 1.6)}" r="1.7"/><circle cx="${f(S * 4.4)}" cy="-.6" r="2.3"/><circle cx="${f(S * 7.8)}" cy="-1.2" r="2.8"/></g>`);
  if (has('zzz')) marks += fade('zzz', `<g fill="none" stroke="#a9c8ff" stroke-linecap="round" stroke-linejoin="round">${(tray ? [[10, -12, 3.6]] : [[12.4, -12.4, 2.2], [16.4, -17.4, 3], [21.4, -23.4, 3.8]]).map(([x, y, s]) => `<path d="M${f(S * x - s / 2)} ${f(y - s / 2)} h${f(s)} l${f(-s)} ${f(s)} h${f(s)}" stroke-width="${f(tray ? 1.9 : small ? 1.5 : 1.1)}"/>`).join('')}</g>`);
  if (has('gloom') && !small) marks += fade('gloom', [-5, -2.4, 0, 2.4, 5].map((x, j) => `<path d="M${x} ${-12.6 + (j % 2) * .8} L${x} ${-6.6 - Math.abs(x) * .3}" stroke="#7d6aa8" stroke-width=".85" stroke-linecap="round" opacity=".55"/>`).join(''));
  if (has('twinkle') && !tray) marks += fade('twinkle', sparkle([S * -16.4, -13.6], .45, '#fff4cf') + sparkle([S * 17, -5], .32, '#fff4cf') + (small ? '' : sparkle([S * 13.4, -18.6], .26, '#7ef0c4')));
  if (has('bang')) marks += fade('bang', `<g transform="translate(${f(S * 16.2)} -14) rotate(${S * 14})"><path d="M-1.1 -6 L1.1 -6 L.6 1 L-.6 1Z" fill="#ff6f61" stroke="${OUT}" stroke-width=".7" stroke-linejoin="round"/><circle cy="3.4" r="1.2" fill="#ff6f61" stroke="${OUT}" stroke-width=".7"/></g>`);
  return {svg, brows, marks};
}
function sweatShape() {
  return `<path d="M0 -5 C2.5 -1.5 3.4 .6 3.4 2 A3.4 3.4 0 0 1 -3.4 2 C-3.4 .6 -2.5 -1.5 0 -5Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width="1"/><ellipse cx="-1.1" cy="1.4" rx=".8" ry="1.2" fill="#fff"/>`;
}

// ---------- glasses: round lenses laid on the sphere over the big eyes; the eyes show through
function glasses(ctx, E, yaw, pitch, lw) {
  const {M} = sphereMap(yaw, pitch || 0), Ex = E || EXPR0;
  let g = '';
  for (let i = 0; i < 2; i++) {
    const sx = i ? 1 : -1, rr = EYE_B * Math.max(Ex.eyeH[i], Ex.eyeW[i]) * .92 + .9, m = M(sx * (EYE_X + 1), EYE_Y + Ex.eyeY);
    if (m) g += `<g transform="${mtx(m)}"><circle r="${f(rr)}" fill="#ffffff" fill-opacity=".2" stroke="${OUT}" stroke-width="${f(lw * .75)}"/><path d="M${f(-rr * .62)} ${f(-rr * .3)} Q${f(-rr * .5)} ${f(-rr * .6)} ${f(-rr * .2)} ${f(-rr * .7)}" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".85"/></g>`;
  }
  return g;
}
// a fright pops a hat up off the head
const hatLift = E => E ? clamp((Math.max(...E.eyeH) - 1) * 12 + Math.max(0, Math.max(...E.browY) - 2) * .5, 0, 7) : 0;

// ---------- the tray icon (24 x 24). The head fills the icon; one crescent of shade, one light, a fat line. The face is
// the same expression data drawn at lod 'tray' (whites, one pupil dot, lids as cuts, the mouth as one shape, fat lines),
// pushed further per state so each one has its own silhouette at 16 px. Data: {expr, o: param overrides, tilt, dy, phones}.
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
  // around prayer: calm, eyes open, a small closed smile
  praySoon:  {expr: 'fresh', o: {marks: [], open: 0, mouthW: 2.8, curve: 1.2, teethT: 0, tongue: 0, pupil: [2, 2], gaze: [-.9, 0], user: 0, cheek: 0}},
  prayStill: {expr: 'fresh', o: {marks: [], open: 0, mouthW: 2.6, curve: 1, teethT: 0, tongue: 0, pupil: [2, 2], gaze: [0, 0], user: 0, cheek: 0}},
  prayWait:  {expr: 'fresh', tilt: 6, o: {marks: [], open: 0, mouthW: 2.6, curve: 1, teethT: 0, tongue: 0, pupil: [2, 2], gaze: [1, -.3], user: 0, cheek: 0}},
  prayBack:  {expr: 'fresh', o: {marks: [], open: 3, mouthW: 4, teethT: 0, tongue: 0, pupil: [2.1, 2.1], gaze: [0, 0], user: 0, cheek: 0}},
};
function renderTray(state, fl, SK, opts = {}) {
  const S = state && typeof state === 'object' ? state : TRAY[state];   // a state name, or a TRAY-like entry
  if (!S) throw new Error('no tray state ' + state);
  const ctx = Ctx(opts.idp || 't_', 2);
  const E = {...exprOf(S.expr), sx: 1, sy: 1, curlTight: 0, brow: 0, ...S.o}, sq = `matrix(${E.sx} 0 0 ${E.sy} 0 ${f(10 * (1 - E.sy))})`;
  E.eyeW = E.eyeW.map(v => v * 1.12); E.eyeH = E.eyeH.map(v => v * 1.04);
  const r0 = 9.4, s = r0 / 14, lw = 1.4 / s;
  let h = `<circle r="${f(14 + lw)}" fill="${OUT}"/><circle r="14" fill="${SK.core}"/><circle cx="-1.6" cy="-2" r="11.8" fill="${SK.base}"/><ellipse cx="-6" cy="-8" rx="3.4" ry="1.8" transform="rotate(-32 -6 -8)" fill="${SK.spec}"/>`;
  const fc = face(ctx, E, fl, SK, 0, 0, {lod: 'tray', lash: opts.lash});
  h += fc.svg + fc.brows;
  // the crown's own flat tray drawing; none under the headphones
  const tt = S.phones || !opts.topTray ? {back: '', front: ''} : opts.topTray(mood(E), lw);
  h = tt.back + h + tt.front;
  if (S.phones) h += `<path d="M-15.4 2 C-16 -22 16 -22 15.4 2" fill="none" stroke="${OUT}" stroke-width="4.4"/><rect x="-20" y="-5" width="7.4" height="11" rx="3" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.4"/><rect x="12.6" y="-5" width="7.4" height="11" rx="3" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.4"/>`;
  const body = `<g transform="translate(12 ${f(14.2 + (S.dy || 0))}) rotate(${S.tilt || 0}) scale(${f(s * 1000) / 1000})"><g transform="${sq}">${h}</g>${fc.marks}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><defs>${ctx.defs.join('')}</defs>${body}</svg>`;
}

// ---------- the face kit
const mood = E => ({perk: clamp(E ? E.curl : 0, -1, 1), fright: clamp(E ? E.spring || 0 : 0), tight: clamp(E ? E.curlTight : 0)});
export default {
  key: 'eyes', name: 'Big eyes',
  EXPRESSIONS, BASE: EXPR0, TRAY, exprOf, blendExpr, flipExpr,
  // the expression a pose / opts asks for, with the look kept as a gaze target, mirrored with the pose
  prepare(spec, mirrored, look) {
    let E = exprOf(spec);
    if (look) E.look = look;
    return mirrored ? flipExpr(E) : E;
  },
  draw(ctx, E, o) {
    const fc = face(ctx, E, o.fl, o.SK, o.yaw, o.pitch || 0, {lod: o.lod, blink: o.blink, lash: !!o.lash});
    return {under: fc.svg, over: fc.brows, marks: fc.marks};
  },
  // squash and stretch about the neck; a dropped jaw stretches the head on its own
  squash(E) {
    const sy = E.sy + Math.max(0, E.open - 3) * .014, sx = E.sx, ay = 10;
    return Math.abs(sx - 1) > .004 || Math.abs(sy - 1) > .004 ? `matrix(${f(sx * 1000) / 1000} 0 0 ${f(sy * 1000) / 1000} 0 ${f(ay * (1 - sy))})` : '';
  },
  mood, hatLift, hatFit: 'eyes', glasses, renderTray,
};
