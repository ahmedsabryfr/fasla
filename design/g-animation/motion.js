/* Motion: animation principles layered on top of the Noodle rig's keyframes, so a played animation looks alive and
   smooth, not only high frame rate.

   Pure ES2022 (no DOM, no Node or GJS APIs, no module state, no structuredClone): the browser demos call it every frame
   and the GNOME side can call the very same function to bake frames.

     frameAt(anim | compiled | name, ms, {poses, seed, anims, face, bodyOnly}) -> {pose, opts, body, shadow, key, phase}
       pose    a rig pose object for render(pose, look, opts): limbs, head turn / tilt, face, gaze, spine bends
       opts    render opts this layer drives: {blink}. The gaze is written into the pose's face specs (the two face
               kits use opts.look differently, so a gaze shift there would not draw the same on both).
       body    {sx, sy, tx, ty, rot}: a whole-figure transform about the feet (PIVOT = bottom centre [100, 240] in rig
               units; tx / ty rig units, + = right / down; rot degrees, + = clockwise). Applied as: translate(tx, ty),
               then about PIVOT rotate(rot) and scale(sx, sy). Breathing, hop height, bob, squash and stretch and sway
               live here, so a held pose is bit-identical frame to frame (pose numbers are rounded to 1/1000).
       shadow  the ground shadows ({cx, cy, rx, ry, contacts: [{x, rx, ry}]}, pose units) for a player that renders
               with opts.noGround and keeps the shadow on the ground while `body` lifts the figure.
       bodyOnly: true drops the one rig-level extra (a small breath in chest width, shoulders and head); with it, a hold
               without blink / gaze / limb animation is a single drawing.
     compile(anim, {poses, seed}) -> compiled   the same animation with its keys resolved once (frameAt accepts it, and
             it is much cheaper per frame). Pure: returns a new object, keeps nothing.
     keyFrameAt(compiled, ms) -> {pose, opts, body, shadow}   "the old way": the key poses only, each shown for its
             hold + move, no in-betweens and no layers (what the apps do today).
     durationOf(anim | compiled)   EASE (every easing by name)   SPRINGS (the default follow-through springs)

   Same inputs, same output. Every time-based layer of a looping animation (breathing cycles, the blink and gaze
   schedules, the follow-through window, tracks) wraps with the loop length, so frame(L) == frame(0) and the loop has no
   seam. A non-looping animation clamps instead.

   The animation format is the studio's ({name, loop, keys: [{pose, mirror, hold, move, ease, at}]}) plus an optional
   `motion` block (all fields optional):
     motion: {
       breathe: {cycles | period: ms, amp: 1},       breathing (body scale; + chest and shoulders unless bodyOnly)
       blink:   {every: ms, double: 0..1} | false     blinks at seeded, irregular, loop-periodic times
       gaze:    {glances: [[atMs, holdMs, [x, y]]], every: ms, amp: [x, y]} | false   eye darts (explicit and / or seeded)
       follow:  {arms: 1, head: 1, hair: 1, lift: 1} | false   follow-through strengths (0 = off)
       springs: {e, h, rot, head}                     override SPRINGS entries ({hz, damp})
       tracks:  {lift, bob, squash, sway, wiggle: [[ms, value, ease], ...]}   procedural curves (see trackAt)
       wiggleHz: 7                                    jazz-hand shimmer rate (rounded so it loops)
     }
   Key `ease` may be any EASE name (the rig's smooth linear in out step plus sine cubic inCubic outCubic back inBack
   inOutBack spring). Overshooting easings (back, spring, inBack) extrapolate the joints past the key; the rig's own
   tween clamps at 0 and 1, so that part is done here.

   Limits, honestly: the head tops (bow, noodle hair) have no physics in the rig. They only follow the face's `curl`
   (perk) parameter, so the "hair" layer here nudges curl from the head's lagged vertical motion; the bare head (the
   default top) has nothing to move. */
import {tween, resolveKeyPose, FACES, POSES, GROUND} from '../f-character-25d/noodle/index.js';

// ================================================================ easing
const PI = Math.PI;
const springRaw = (u, z = .32, w = 2 * PI * 2.1) => { const wd = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + z * w / wd * Math.sin(wd * u)); };
const SPRING_END = springRaw(1);
const BACK = 1.5;
export const EASE = {
  linear: u => u,
  smooth: u => u * u * (3 - 2 * u),
  in: u => u * u,
  out: u => 1 - (1 - u) * (1 - u),
  step: u => (u < 1 ? 0 : 1),
  sine: u => (1 - Math.cos(PI * u)) / 2,
  cubic: u => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  inCubic: u => u * u * u,
  outCubic: u => 1 - Math.pow(1 - u, 3),
  // ease-out-back: overshoots the key by ~10% and settles
  back: u => 1 + (BACK + 1) * Math.pow(u - 1, 3) + BACK * Math.pow(u - 1, 2),
  // ease-in-back: a small counter-move before the move (anticipation built into one key)
  inBack: u => (BACK + 1) * u * u * u - BACK * u * u,
  inOutBack: u => { const c = BACK * 1.525; return u < .5 ? (Math.pow(2 * u, 2) * ((c + 1) * 2 * u - c)) / 2 : (Math.pow(2 * u - 2, 2) * ((c + 1) * (u * 2 - 2) + c) + 2) / 2; },
  // a damped spring: shoots past, rings once or twice, lands exactly on 1 at u = 1
  spring: u => springRaw(u) + (1 - SPRING_END) * u,
};
const easeOf = n => EASE[n] || EASE.smooth;

// ================================================================ small helpers
const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const angDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;     // b - a, the short way round
const bySide = list => Object.fromEntries((list || []).map(x => [x.side, x]));
const wrap = (x, L) => ((x % L) + L) % L;
// a deterministic pseudo-random number in [0, 1) from integers (no state)
function rnd(seed, i, j = 0) {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b) ^ Math.imul(j + 7, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0; h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0; h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const rotAbout = (p, c, deg) => { const r = deg * PI / 180, x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]; };

// ================================================================ springs: follow-through as a filter
/* A damped spring's response to a moving target is the target convolved with the spring's impulse response. Sampling
   that response on a 1/60 s grid gives a short set of weights: the lagged value is a weighted sum of where the target
   WAS over the last few hundred ms. Under-damped springs have negative lobes, so the result overshoots and settles.
   No state is kept: the past is re-sampled from the keyframes every frame (cheap: a handful of lerps). */
export const SPRINGS = {
  e:    {hz: 4.2, damp: .62},   // elbow: a short lag
  h:    {hz: 3.1, damp: .42},   // wrist: lags more, overshoots a little
  rot:  {hz: 2.8, damp: .42},   // the hand's angle: the floppiest (the wrist breaks on reversals)
  head: {hz: 2.6, damp: .45},   // head position and tilt against the neck
  lift: {hz: 3.4, damp: .4},    // how hands and hair trail a hop
};
const DT = 1000 / 60, TAPS = 26;
function springWeights({hz, damp}) {
  const w = 2 * PI * hz, z = Math.min(damp, .999), wd = w * Math.sqrt(1 - z * z), out = [];
  let s = 0;
  for (let j = 0; j < TAPS; j++) { const t = j * DT / 1000, v = Math.exp(-z * w * t) * Math.sin(wd * t); out.push(v); s += v; }
  return out.map(v => v / s);
}

// ================================================================ compiling an animation
// the sole bottom of a shoe, as body.js computes it (needed to bake the rig's `snap`, which pins a foot to the ground
// and would keep it there during a hop)
const SOLE = [[-9.5, 5.6], [12.5, 5.6]], SOLE_R = 1.8, SOLE_FLOOR = GROUND + .8;
// the body transform's pivot (bottom centre, on the ground) and the height a sway is measured at (about the head)
export const PIVOT = [100, GROUND], PIVOT_H = 190;
function soleLowY(foot, dir, fs, ang) {
  const r = ang * PI / 180;
  return Math.max(...SOLE.map(c => foot[1] + (c[0] * Math.sin(r) + c[1] * Math.cos(r)) * fs + SOLE_R * fs));
}
/* bakeSnaps(pose): a planted (`snap`) foot written as the position the rig would snap it to, snap removed. Draws the
   same, and the foot can now leave the ground and blend without a pop (snap is a boolean the tween swaps). */
export function bakeSnaps(p) {
  for (const l of p.legs || []) {
    if (!l.snap) continue;
    const dir = l.dir || (l.side === 'L' ? -1 : 1), fs = 1.05 + (l.z > 20 ? .04 : 0);
    l.foot = [l.foot[0], l.foot[1] + SOLE_FLOOR - soleLowY(l.foot, dir, fs, l.ang || 0)];
    delete l.snap; l.ground = true;
  }
  return p;
}
// the joints the follow-through filters, from a key pose, as plain numbers (rot missing: the forearm's direction)
function rawOf(p) {
  const arms = {};
  for (const a of p.arms) {
    arms[a.side] = {e: a.e.slice(), h: a.h.slice(), rot: a.rot !== undefined ? a.rot : Math.atan2(a.h[1] - a.e[1], a.h[0] - a.e[0]) * 180 / PI, grip: !!a.grip};
  }
  return {neck: p.spine[0].slice(), head: p.head.slice(), tilt: p.tilt || 0, arms};
}

export function compile(anim, o = {}) {
  if (anim && anim.compiled) return anim;
  const poses = o.poses || POSES, M = anim.motion || {};
  const keys = (anim.keys || []).map(k => ({
    pose: bakeSnaps(resolveKeyPose(k, poses)),
    hold: Math.max(0, +k.hold || 0), move: Math.max(0, +k.move || 0), ease: k.ease, at: k.at,
  }));
  keys.forEach((k, i) => { if (i === keys.length - 1 && !anim.loop) k.move = 0; });
  let t = 0; for (const k of keys) { k.start = t; t += k.hold + k.move; }
  const L = t;
  const raw = keys.map(k => rawOf(k.pose));
  // an arm that grips in any key has a solved wrist: no follow-through on it
  const gripSide = {};
  for (const r of raw) for (const s of ['L', 'R']) if (r.arms[s] && r.arms[s].grip) gripSide[s] = true;
  const sp = {...SPRINGS, ...(M.springs || {})}, W = {};
  for (const [n, s] of Object.entries(sp)) W[n] = springWeights(s);
  const seed = (o.seed !== undefined ? o.seed : M.seed !== undefined ? M.seed : hashName(anim.name || '')) | 0;
  return {compiled: true, name: anim.name, loop: !!anim.loop, L, keys, raw, gripSide, W, seed, M,
    follow: M.follow === false ? {} : {arms: 1, head: 1, hair: 1, lift: 1, ...(M.follow || {})},
    blinks: blinkSchedule(M.blink, L, seed), glances: gazeSchedule(M.gaze, L, seed)};
}
function hashName(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }

// ================================================================ where in the keys a time falls
function locate(C, ms) {
  const K = C.keys, L = C.L;
  const x = L > 0 ? (C.loop ? wrap(ms, L) : clamp(ms, 0, L)) : 0;
  for (let i = 0; i < K.length; i++) {
    const k = K[i];
    if (x < k.start + k.hold) return {i, j: i, phase: 'hold', u: 0, e: 0};
    if (x < k.start + k.hold + k.move) {
      const u = (x - k.start - k.hold) / k.move;
      return {i, j: (i + 1) % K.length, phase: 'move', u, e: easeOf(k.ease)(u)};
    }
  }
  return {i: K.length - 1, j: K.length - 1, phase: 'hold', u: 0, e: 0};
}
// the filtered joints at a time: plain lerps between the keys' numbers (extrapolating for overshooting easings)
function rawAt(C, ms) {
  const q = locate(C, ms), a = C.raw[q.i], b = C.raw[q.j], e = q.e;
  const arms = {};
  for (const s of ['L', 'R']) {
    const x = a.arms[s], y = b.arms[s]; if (!x || !y) continue;
    arms[s] = {e: lerp2(x.e, y.e, e), h: lerp2(x.h, y.h, e), rot: x.rot + angDiff(x.rot, y.rot) * e};
  }
  return {neck: lerp2(a.neck, b.neck, e), head: lerp2(a.head, b.head, e), tilt: lerp(a.tilt, b.tilt, e), arms};
}
const tapTime = (C, ms) => (C.loop ? ms : clamp(ms, 0, C.L));

// ================================================================ the main pose (the rig's tween, plus overshoot)
const XKEYS = ['spine', 'head', 'tilt', 'turn', 'pitch', 'bodyW'];
const XSUB = {pelvis: ['tilt', 'w', 'drop'], shoulders: ['tilt', 'w', 't']};
const XARM = ['s', 'e', 'h', 'rot', 'drop'], XLEG = ['hip', 'knee', 'foot', 'ang'];
function xnum(v1, v0, k) {
  if (typeof v1 === 'number' && typeof v0 === 'number') return v1 + (v1 - v0) * k;
  if (Array.isArray(v1) && Array.isArray(v0) && v1.length === v0.length) return v1.map((v, i) => xnum(v, v0[i], k));
  return v1;
}
// p1 pushed further along the direction p0 -> p1 by k (joints and body numbers only; hands, faces and marks stay p1's)
function extrapolate(p1, p0, k) {
  const r = p1;
  for (const n of XKEYS) if (r[n] !== undefined && p0[n] !== undefined) r[n] = xnum(r[n], p0[n], k);
  for (const [n, f] of Object.entries(XSUB)) if (r[n] && p0[n]) for (const m of f) if (r[n][m] !== undefined && p0[n][m] !== undefined) r[n][m] = xnum(r[n][m], p0[n][m], k);
  const A0 = bySide(p0.arms), L0 = bySide(p0.legs);
  for (const a of r.arms) { const b = A0[a.side]; if (b && !a.grip) for (const m of XARM) if (a[m] !== undefined && b[m] !== undefined) a[m] = xnum(a[m], b[m], k); }
  for (const l of r.legs || []) { const b = L0[l.side]; if (b) for (const m of XLEG) if (l[m] !== undefined && b[m] !== undefined) l[m] = xnum(l[m], b[m], k); }
  return r;
}
function basePose(C, q) {
  const A = C.keys[q.i], B = C.keys[q.j];
  if (q.phase === 'hold') return clone(A.pose);
  const e = q.e, o = {at: A.at};
  if (e >= 0 && e <= 1) return tween(A.pose, B.pose, e, o);
  const [t1, t0, k] = e > 1 ? [.999, .98, (e - .999) / .019] : [.001, .02, (.001 - e) / .019];
  return extrapolate(tween(A.pose, B.pose, t1, o), tween(A.pose, B.pose, t0, o), k);
}

// ================================================================ tracks: procedural curves
/* A track is [[ms, value, ease], ...] sorted by ms; the ease shapes the segment from that point to the next. Looping
   animations wrap from the last point to the first (+ L); before the first point / after the last a non-looping track
   holds. Values: lift px up; bob px down; squash (+ squashed wide and short, - stretched tall); sway px at head height
   (+ right);
   wiggle deg (jazz-hand shimmer amplitude). */
function trackAt(tr, ms, C) {
  if (!tr || !tr.length) return 0;
  const L = C.L, loop = C.loop && L > 0, x = loop ? wrap(ms, L) : ms;
  if (tr.length === 1) return tr[0][1];
  for (let i = 0; i < tr.length; i++) {
    const a = tr[i], b = tr[i + 1];
    if (!b) break;
    if (x >= a[0] && x < b[0]) return lerp(a[1], b[1], easeOf(a[2] || 'smooth')((x - a[0]) / (b[0] - a[0])));
  }
  const first = tr[0], last = tr[tr.length - 1];
  if (!loop) return x < first[0] ? first[1] : last[1];
  // the wrap segment: last -> first + L
  const span = first[0] + L - last[0], d = x >= last[0] ? x - last[0] : x + L - last[0];
  return span > 0 ? lerp(last[1], first[1], easeOf(last[2] || 'smooth')(d / span)) : first[1];
}

// ================================================================ editing a pose in place
// breathing: the chest rises and widens, the shoulders lift, the head rides on top (a touch late)
function breathe(p, b, bh, amp) {
  const n = p.spine.length, y0 = p.spine[n - 1][1], y1 = p.spine[0][1], span = Math.max(1, y0 - y1);
  const up = (q, k) => [q[0], q[1] - k];
  p.spine = p.spine.map(q => up(q, 1.1 * amp * b * clamp((y0 - q[1]) / span)));
  p.head = up(p.head, 1.25 * amp * bh);
  p.bodyW = (p.bodyW || 1) * (1 + .014 * amp * b);
  p.shoulders = {...(p.shoulders || {})}; p.shoulders.w = (p.shoulders.w === undefined ? 13.5 : p.shoulders.w) + .35 * amp * b;
  for (const a of p.arms) {
    if (a.s) a.s = up(a.s, .9 * amp * b);
    if (a.grip) continue;
    a.e = up(a.e, .7 * amp * b); a.h = up(a.h, .45 * amp * b);
  }
}
// ================================================================ faces: blink, gaze, head squash, hair perk
function blinkSchedule(cfg, L, seed) {
  if (cfg === false) return {period: 0, at: []};
  const every = (cfg && cfg.every) || 3400, dbl = cfg && cfg.double !== undefined ? cfg.double : .2;
  const period = L > 0 ? L : every, n = Math.max(1, Math.round(period / every)), at = [];
  for (let i = 0; i < n; i++) {
    const t = (i + .12 + .76 * rnd(seed, i, 1)) * period / n;
    at.push(t);
    if (rnd(seed, i, 2) < dbl) at.push(t + 210);   // now and then a double blink
  }
  return {period, at};
}
// a blink's lid closure d ms after it starts: a quick close, a beat shut, a slower open (~145 ms)
function blinkCurve(d) {
  if (d < 0 || d >= 145) return 0;
  if (d < 45) { const u = d / 45; return u * u * (3 - 2 * u); }
  if (d < 70) return 1;
  const u = (d - 70) / 75; return 1 - u * u * (3 - 2 * u);
}
function blinkAt(S, ms) {
  if (!S.period) return 0;
  const x = wrap(ms, S.period);
  let b = 0;
  for (const t of S.at) for (const o of [-S.period, 0, S.period]) b = Math.max(b, blinkCurve(x - (t + o)));
  return b;
}
function gazeSchedule(cfg, L, seed) {
  if (!cfg) return {period: 0, list: []};
  const period = L > 0 ? L : 6000, list = (cfg.glances || []).map(g => ({at: g[0], hold: g[1], to: g[2]}));
  if (cfg.every) {
    const n = Math.max(1, Math.round(period / cfg.every)), amp = cfg.amp || [6, 3];
    for (let i = 0; i < n; i++) {
      const at = (i + .1 + .5 * rnd(seed, i, 3)) * period / n;
      list.push({at, hold: 500 + 700 * rnd(seed, i, 4), to: [(rnd(seed, i, 5) * 2 - 1) * amp[0], (rnd(seed, i, 6) * 2 - 1) * amp[1]]});
    }
  }
  return {period, list};
}
// eyes dart (~80 ms, fast out), hold, dart back
function gazeAt(G, ms) {
  if (!G.period) return [0, 0];
  const x = wrap(ms, G.period), D = 80;
  let g = [0, 0];
  for (const s of G.list) for (const o of [-G.period, 0, G.period]) {
    const d = x - (s.at + o); if (d < 0 || d > s.hold + 2 * D) continue;
    const k = d < D ? EASE.outCubic(d / D) : d < D + s.hold ? 1 : 1 - EASE.cubic((d - D - s.hold) / D);
    g = [g[0] + s.to[0] * k, g[1] + s.to[1] * k];
  }
  return g;
}
// the face kit's own look target for a spec (eyes replace their gaze with a target: give the one that draws the same)
function lookOf(k, spec) {
  if (spec && typeof spec === 'object' && spec.look) return spec.look.slice();
  if (k !== 'eyes') return [0, 0];
  const g = FACES[k].exprOf(spec || 'neutral').gaze || [0, 0], G = Math.min(Math.hypot(g[0], g[1]), 1.45);
  if (G < 1e-6) return [0, 0];
  const s = 9 / Math.sqrt(2.25 - G * G), n = Math.hypot(g[0], g[1]);
  return [g[0] / n * G * s, g[1] / n * G * s];
}
// how open the eyes already are (a blink on shut or arc eyes would draw a squint)
function eyesOpen(k, E) {
  if (k === 'dots') return clamp(Math.min(...[].concat(E.open)), 0, 1);
  return 1 - clamp(Math.max(...[].concat(E.shut || 0)) * 1.6, 0, 1);
}
function faceLayers(p, {gaze, curl, blink, face}) {
  const faceBy = {};
  let open = 1;
  for (const k of Object.keys(FACES)) {
    const spec = p.faceBy && p.faceBy[k] !== undefined ? p.faceBy[k] : p.face;
    const E = FACES[k].exprOf(spec || 'neutral');
    const s = typeof spec === 'string' ? {expr: spec} : spec ? {...spec} : {expr: 'neutral'};
    if (curl) s.curl = clamp((E.curl || 0) + curl, -1, 1);
    if (gaze[0] || gaze[1]) { const l = lookOf(k, spec); s.look = [l[0] + gaze[0], l[1] + gaze[1]]; }
    faceBy[k] = s;
    if (k === face) open = eyesOpen(k, E);
  }
  p.faceBy = faceBy; p.face = faceBy.dots;
  return blink * open;
}

// ================================================================ the frame
/* frameAt(anim, ms, {poses, seed, anims, face}): the pose and render opts at ms. anim: an animation, a compile()d one,
   or a name looked up in o.anims. face: the look's face kit ('dots' default), so a blink is scaled by how open that
   face's eyes already are. Pure and deterministic. */
export function frameAt(animIn, ms, o = {}) {
  const anim = typeof animIn === 'string' ? (o.anims || {})[animIn] : animIn;
  if (!anim) throw new Error('no animation ' + animIn);
  const C = anim.compiled ? anim : compile(anim, o), M = C.M, F = C.follow;
  if (!C.keys.length) return null;
  const q = locate(C, ms), p = basePose(C, q);

  // ---- follow-through and overlap: elbow, wrist and hand angle trail the body; head trails the neck
  const needTaps = (F.arms || F.head || F.hair || F.lift);
  let hairDy = 0;
  if (needTaps) {
    const S = [], LT = [];
    const lift = M.tracks && M.tracks.lift;
    for (let j = 0; j < TAPS; j++) { const t = tapTime(C, ms - j * DT); S.push(rawAt(C, t)); LT.push(lift ? trackAt(lift, t, C) : 0); }
    const filt = (W, f) => { let x = 0, y = 0; for (let j = 0; j < TAPS; j++) { const v = f(S[j], j); x += W[j] * v[0]; y += W[j] * v[1]; } return [x, y]; };
    const filt1 = (W, f) => { let x = 0; for (let j = 0; j < TAPS; j++) x += W[j] * f(S[j], j); return x; };
    // the hop: hands and hair trail the body's lift
    const liftLag = lift ? filt1(C.W.lift, (s, j) => LT[j]) - LT[0] : 0;     // > 0 while rising (they hang back)
    if (F.arms) {
      const A = bySide(p.arms);
      for (const side of ['L', 'R']) {
        const a = A[side], now = S[0].arms[side];
        if (!a || !now || C.gripSide[side] || a.grip) continue;
        const rel = (s, k) => { const x = s.arms[side]; return x ? [x[k][0] - s.neck[0], x[k][1] - s.neck[1]] : [0, 0]; };
        const eF = filt(C.W.e, s => rel(s, 'e')), hF = filt(C.W.h, s => rel(s, 'h'));
        const e0 = rel(S[0], 'e'), h0 = rel(S[0], 'h'), k = F.arms;
        a.e = [a.e[0] + (eF[0] - e0[0]) * k, a.e[1] + (eF[1] - e0[1]) * k + liftLag * .35 * F.lift];
        a.h = [a.h[0] + (hF[0] - h0[0]) * k, a.h[1] + (hF[1] - h0[1]) * k + liftLag * .7 * F.lift];
        if (a.rot !== undefined) {
          // unwrap along the taps (16 ms apart, so each step is small) before filtering: a fast half turn of the hand
          // must not wrap round to the other side
          let acc = 0, prev = now.rot; const D = [];
          for (let j = 0; j < TAPS; j++) { const x = S[j].arms[side]; if (x) { acc += angDiff(prev, x.rot); prev = x.rot; } D.push(acc); }
          const rF = filt1(C.W.rot, (s, j) => D[j]);
          a.rot = a.rot + clamp(rF, -28, 28) * k;   // a flop, never a spin
        }
      }
    }
    if (F.head) {
      const rel = s => [s.head[0] - s.neck[0], s.head[1] - s.neck[1]];
      const hF = filt(C.W.head, rel), h0 = rel(S[0]);
      p.head = [p.head[0] + (hF[0] - h0[0]) * .6 * F.head, p.head[1] + (hF[1] - h0[1]) * .6 * F.head];
      p.tilt = (p.tilt || 0) + (filt1(C.W.head, s => s.tilt) - S[0].tilt) * F.head;
    }
    if (F.hair) {
      // how far the head's height trails where it is (screen px; + = the head is rising faster than the hair follows)
      const hy = (s, j) => s.head[1] - LT[j];
      hairDy = (filt1(C.W.head, hy) - hy(S[0], 0)) * F.hair;
    }
  }

  // ---- procedural tracks. What a whole-figure transform can do goes in `body` (about the feet: free to apply in
  // GNOME, and it keeps held poses bit-identical); the pose keeps only what a transform cannot do.
  const T = M.tracks || {}, body = {sx: 1, sy: 1, tx: 0, ty: 0, rot: 0};
  const lift = trackAt(T.lift, ms, C), squash = trackAt(T.squash, ms, C), sway = trackAt(T.sway, ms, C);
  const bob = trackAt(T.bob, ms, C), wig = trackAt(T.wiggle, ms, C);
  body.ty = -lift + bob;
  body.rot = Math.atan2(sway, PIVOT_H) * 180 / PI;                 // sway px at head height -> a lean about the feet
  body.sx *= 1 + squash * .55; body.sy *= 1 - squash;             // squash (+) and stretch (-), volume roughly kept
  if (squash) {
    // loose hands and elbows only partly follow the squash (drag; raised hands do not jump at an impact)
    const d = q => [(q[0] - PIVOT[0]) * squash * .55, -(q[1] - PIVOT[1]) * squash];
    for (const a of p.arms) {
      if (a.grip) continue;
      const de = d(a.e), dh = d(a.h);
      a.e = [a.e[0] - de[0] * .25, a.e[1] - de[1] * .25]; a.h = [a.h[0] - dh[0] * .55, a.h[1] - dh[1] * .55];
    }
  }
  if (wig) {
    const hz = M.wiggleHz || 7, n = C.loop && C.L ? Math.max(1, Math.round(hz * C.L / 1000)) : hz * C.L / 1000 || 1;
    const ph = 2 * PI * n * (C.L ? ms / C.L : ms / 1000);
    for (const a of p.arms) {
      if (a.grip) continue;
      const sgn = a.side === 'L' ? 1 : -1, w = Math.sin(ph + (a.side === 'L' ? 0 : PI * .5));
      if (a.rot !== undefined) a.rot += wig * w * sgn;
      a.h = rotAbout(a.h, a.e, wig * .35 * w * sgn);
    }
  }

  // ---- breathing: a gentle scale about the feet (body); unless o.bodyOnly, also a small rig-level breath (chest
  // width, shoulders, the head riding a touch late), which makes every frame of a hold unique
  if (M.breathe !== false) {
    const B = M.breathe || {}, amp = B.amp === undefined ? 1 : B.amp;
    const cycles = C.loop && C.L ? Math.max(1, B.cycles || Math.round(C.L / (B.period || 3400))) : C.L / (B.period || 3400);
    const ph = 2 * PI * cycles * (C.L ? wrap(ms, C.L) / C.L : 0);
    // a breath in is a little quicker than the breath out
    const wave = x => Math.sin(x + .28 * Math.sin(x)), b = wave(ph);
    body.sy *= 1 + .0062 * amp * b; body.sx *= 1 + .0035 * amp * b;
    if (!o.bodyOnly) breathe(p, b, wave(ph - .45), amp * .45);
  }

  // ---- face: gaze darts, blink, hair perk from the head's motion (the head squashes with the body transform)
  const gaze = gazeAt(C.glances, ms);
  const curl = Math.round(clamp(-hairDy * .06, -.7, .7) * 100) / 100;
  const blink = faceLayers(p, {gaze, curl, blink: blinkAt(C.blinks, ms), face: o.face || 'dots'});
  roundPose(p);
  for (const k of Object.keys(body)) body[k] = Math.round(body[k] * 1e4) / 1e4 + 0;
  return {pose: p, opts: {blink: Math.round(blink * 1000) / 1000}, body, shadow: shadowOf(p), key: q.i, phase: q.phase};
}
/* durationOf(anim | compiled): ms of one pass. */
export const durationOf = (a, o = {}) => (a.compiled ? a : compile(a, o)).L;

// numbers to 1/1000: drops float noise, so a held pose is bit-identical from frame to frame
function roundPose(x) {
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) x[i] = typeof x[i] === 'number' ? Math.round(x[i] * 1000) / 1000 + 0 : (roundPose(x[i]), x[i]); return x; }
  if (x && typeof x === 'object') for (const k of Object.keys(x)) { const v = x[k]; if (typeof v === 'number') x[k] = Math.round(v * 1000) / 1000 + 0; else roundPose(v); }
  return x;
}
/* shadowOf(pose): the ground shadows as the rig draws them (render opts.noGround leaves them out), in pose units, so a
   player can keep them on the ground while `body` lifts and squashes the figure: the soft shadow {cx, cy, rx, ry} and
   the dark contact under each planted shoe [{x, rx, ry}]. */
export function shadowOf(p) {
  const contacts = [];
  for (const l of p.legs || []) {
    const dir = l.dir || (l.side === 'L' ? -1 : 1), fs = 1.05 + (l.z > 20 ? .04 : 0), ang = l.ang || 0, r = ang * PI / 180;
    const pts = SOLE.map(c => [l.foot[0] + (c[0] * Math.cos(r) - c[1] * Math.sin(r)) * dir * fs, l.foot[1] + (c[0] * Math.sin(r) + c[1] * Math.cos(r)) * fs + SOLE_R * fs]);
    const lo = pts[0][1] >= pts[1][1] ? pts[0] : pts[1];
    const touch = l.ground !== undefined ? l.ground : Math.abs(lo[1] - SOLE_FLOOR) < 2.5;
    if (touch) contacts.push(Math.abs(ang) < 5 ? {x: l.foot[0] + 2, rx: 12, ry: 2.6, foot: l.foot[0]} : {x: lo[0] + (lo[0] > l.foot[0] ? -2 : 2), rx: 7, ry: 2.2, foot: l.foot[0]});
  }
  const xs = contacts.length ? contacts.map(c => c.foot) : (p.legs || []).map(l => l.foot[0]);
  const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : p.spine[p.spine.length - 1][0];
  const R = v => Math.round(v * 100) / 100;
  return {cx: R(cx + 6), cy: GROUND + 1, rx: 52, ry: 8, contacts: contacts.map(c => ({x: R(c.x), rx: c.rx, ry: c.ry}))};
}

/* keyFrameAt(compiled, ms): the old way, as the apps play animations today: each key's pose as drawn, held for the
   key's hold + move, then swapped. No in-betweens, no layers. Returns {pose, opts, key}. */
export function keyFrameAt(animIn, ms, o = {}) {
  const C = animIn.compiled ? animIn : compile(animIn, o);
  const L = C.L, x = L > 0 ? (C.loop ? wrap(ms, L) : clamp(ms, 0, L)) : 0;
  let i = C.keys.length - 1;
  for (let k = 0; k < C.keys.length; k++) if (x < C.keys[k].start + C.keys[k].hold + C.keys[k].move) { i = k; break; }
  return {pose: C.keys[i].pose, opts: {}, body: {sx: 1, sy: 1, tx: 0, ty: 0, rot: 0}, shadow: shadowOf(C.keys[i].pose), key: i};
}
