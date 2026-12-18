/* Animations: keyframes, timing and smooth in-betweens. Pure data and pure functions (no DOM, no Node APIs, no module
   state), so the studio, the sheet and any app play an animation the same way.

   An animation (what Noodle Studio saves in noodle/user/animations.json):
     {name, loop: true | false, keys: [key, ...]}
     key: {pose: 'name' | {pose object}, mirror: bool, hold: ms, move: ms, ease: EASINGS key, at: SWITCH_AT key | 0..1}
       hold  how long the key's pose is held
       move  how long the move to the next key takes (the last key moves back to the first when loop is on)
       ease  the move's timing curve
       at    when the things that cannot slide (hand shapes' names, back / palm, extras, the chair, facing, marks on the
             face) swap over during the move: 'start', 'middle' (default) or 'end', or a number 0..1

   tween(a, b, t, {at}) is lerpPose made safe for animation:
     - a field only one pose sets (tilt, a pinned shoulder, a pelvis tilt, a hip, a wrist rot, ...) is filled on the
       other with the value the rig would use for it anyway, so it slides instead of jumping at t = .5
     - discrete things swap at `at` instead of .5; a hand going from back to palm rolls through edge-on and swaps there
     - a grip that only one of the two poses has holds only on its own key: the wrist slides to (or from) the place the
       grip puts it, so it lands without a jump
     - the gaze slides on both faces (the big-eyes face replaces its gaze with a look target: the other side gets the
       look target that draws the same gaze)
     - t = 0 and t = 1 return copies of a and b exactly as given */
import {POSES} from './poses/index.js';
import {FACES} from './faces/index.js';
import {solve} from './skeleton.js';
import {mirror, lerpPose} from './pose.js';
import {resolve as resolveHandRaw} from './hands.js';

export const EASINGS = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  in: t => t * t,
  out: t => 1 - (1 - t) * (1 - t),
  step: t => (t < 1 ? 0 : 1),
};
export const SWITCH_AT = {start: 0, middle: .5, end: 1};

const clone = x => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const deg = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
const bySide = list => Object.fromEntries((list || []).map(x => [x.side, x]));
const lerpN = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- filling what one pose leaves out
const fill = (o, k, v) => { if (o[k] === undefined) o[k] = v; };
// fields whose missing value the rig treats as a constant: always safe to fill
function fillNeutral(p) {
  fill(p, 'tilt', 0); fill(p, 'turn', 0); fill(p, 'pitch', 0); fill(p, 'bodyW', 1); fill(p, 'blink', 0);
  p.pelvis = {...(p.pelvis || {})}; fill(p.pelvis, 'w', 7.5); fill(p.pelvis, 'drop', 6);
  p.shoulders = {...(p.shoulders || {})}; fill(p.shoulders, 't', .2); fill(p.shoulders, 'w', 13.5);
  for (const a of p.arms) { fill(a, 'drop', 0); fill(a, 'size', 1); }
  for (const l of p.legs || []) { fill(l, 'ang', 0); fill(l, 'dir', l.side === 'L' ? -1 : 1); }
}
// a grip arm's solved wrist, direction, thumb side, depth and hand written back into its data (all ignored while the grip
// holds, so the drawing does not change), so the arm can slide when the grip lets go
function bakeGrips(p, S) {
  S.ARMS.forEach((A, i) => {
    const a = p.arms[i], g = a.grip; if (!g) return;
    a.h = A.a.h.slice(); a.z = A.a.z; a.hand = a.hand || A.a.hand || 'grip';
    if (!g.tap) { a.rot = A.a.rot; a.flip = A.a.flip; if (A.a.cuff !== undefined) a.cuff = A.a.cuff; }
  });
}
// fields one pose sets and the other leaves to the rig: give the other the value the rig computes for it
function fillOneSided(p, q, S) {
  const pv = p.pelvis, qv = q.pelvis;
  if (pv.tilt === undefined && qv.tilt !== undefined) pv.tilt = S.pAng;
  const ps = p.shoulders, qs = q.shoulders;
  if (ps.tilt === undefined && qs.tilt !== undefined) ps.tilt = deg(S.sa);
  const QA = bySide(q.arms);
  S.ARMS.forEach((A, i) => {
    const a = p.arms[i], b = QA[a.side]; if (!b) return;
    if (!a.s && b.s) a.s = A.s.slice();
    if (a.rot === undefined && b.rot !== undefined && !(a.grip && a.grip.tap)) a.rot = deg(A.C.tan(1));
    if (a.flip === undefined && b.flip !== undefined && !(a.grip && a.grip.tap)) a.flip = a.side === 'L' ? 1 : -1;
    if (a.cuff === undefined && b.cuff !== undefined) a.cuff = a.grip ? .3 : .75;
  });
  const QL = bySide(q.legs);
  for (const l of p.legs || []) { const m = QL[l.side]; if (m && !l.hip && m.hip) l.hip = S.hipAt(l.side); }
}
function normalizePair(a0, b0) {
  const a = clone(a0), b = clone(b0);
  fillNeutral(a); fillNeutral(b);
  const Sa = solve(a, null), Sb = solve(b, null);
  bakeGrips(a, Sa); bakeGrips(b, Sb);
  fillOneSided(a, b, Sa); fillOneSided(b, a, Sb);
  return [a, b];
}

// ---------------------------------------------------------------- discrete things from one side
// keys that are numbers but must not slide (signs and choices)
const SWITCHK = new Set(['flip', 'dir', 'thumb', 'from']);
const numArr = v => Array.isArray(v) && v.every(x => typeof x === 'number');
// x with everything that cannot slide taken from d (continuous values stay x's, lerpPose slides them)
function overlay(x, d, key) {
  if (typeof x === 'number' && typeof d === 'number') return SWITCHK.has(key) ? d : x;
  if (numArr(x) && numArr(d) && x.length === d.length) return x.slice();
  if (Array.isArray(x) && Array.isArray(d) && x.length === d.length) return x.map((v, i) => overlay(v, d[i]));
  if (isObj(x) && isObj(d)) {
    const r = {};
    for (const k of Object.keys(d)) if (d[k] !== undefined) r[k] = x[k] !== undefined ? overlay(x[k], d[k], k) : clone(d[k]);
    return r;
  }
  return clone(d);
}
const KEEP = ['spine', 'arms', 'legs', 'face', 'faceBy'];
const ARM_KEEP = ['hand', 'view', 'turn', 'pitch', 'grip'];
function overlayPose(x, d, gripOff) {
  const r = overlay(Object.fromEntries(Object.entries(x).filter(([k]) => !KEEP.includes(k))),
                    Object.fromEntries(Object.entries(d).filter(([k]) => !KEEP.includes(k))));
  r.spine = x.spine; r.face = x.face; if (x.faceBy) r.faceBy = x.faceBy;
  const D = bySide(d.arms);
  r.arms = x.arms.map(a => {
    const b = D[a.side]; if (!b) return a;
    const strip = o => Object.fromEntries(Object.entries(o).filter(([k]) => !ARM_KEEP.includes(k)));
    const m = overlay(strip(a), strip(b));
    for (const k of ARM_KEEP) if (a[k] !== undefined) m[k] = a[k];
    // grips: both sides hold the same way -> the grip's numbers slide; held by one key only -> no grip in between
    if (gripOff[a.side]) delete m.grip;
    else if (a.grip && b.grip) m.grip = overlay(a.grip, b.grip);
    return m;
  });
  const DL = bySide(d.legs);
  r.legs = (x.legs || []).map(l => (DL[l.side] ? overlay(l, DL[l.side]) : l));
  return r;
}

// ---------------------------------------------------------------- faces
// how a face kit uses a look target: 'add' (dots: adds to the expression's gaze) or 'replace' (eyes: replaces it)
const LOOK_MODE = {dots: 'add', eyes: 'replace'};
const specFor = (p, k) => (p.faceBy && p.faceBy[k] !== undefined ? p.faceBy[k] : p.face);
const lookIn = s => (s && typeof s === 'object' && s.look ? s.look : null);
const noLook = s => { if (!s || typeof s !== 'object' || !s.look) return s; const {look, ...r} = s; return r; };
function lookEq(k, spec, mirrored) {
  const l = lookIn(spec); if (l) return l.slice();
  if (LOOK_MODE[k] !== 'replace') return [0, 0];
  // eyes: the look target that draws the expression's own gaze (the face draws gaze = look * 1.5 / hypot(look, 9))
  const g = FACES[k].exprOf(spec || 'neutral').gaze || [0, 0], G = Math.min(Math.hypot(g[0], g[1]), 1.45);
  if (G < 1e-6) return [0, 0];
  const s = 9 / Math.sqrt(2.25 - G * G), n = Math.hypot(g[0], g[1]);
  return [g[0] / n * G * s, g[1] / n * G * s];
}
// a face kit's discrete parameters (marks, kinds) from one spec
function discreteOf(k, spec) {
  const E = FACES[k].exprOf(spec || 'neutral'), r = {};
  for (const [n, v] of Object.entries(E)) if (n !== 'look' && typeof v !== 'number' && !numArr(v)) r[n] = clone(v);
  return r;
}
function tweenFaces(a, b, t, d) {
  const faceBy = {};
  for (const k of Object.keys(FACES)) {
    const sa = specFor(a, k), sb = specFor(b, k);
    if (sa === undefined && sb === undefined) continue;
    const la = lookEq(k, sa), lb = lookEq(k, sb);
    faceBy[k] = {mix: [noLook(sa) || 'neutral', noLook(sb) || 'neutral', t], ...discreteOf(k, specFor(d, k)), look: [lerpN(la[0], lb[0], t), lerpN(la[1], lb[1], t)]};
  }
  return faceBy;
}

// ---------------------------------------------------------------- the in-between
/* tween(a, b, t, {at}): the pose t (0..1, already eased) of the way from a to b. Pose objects (not names). */
export function tween(a, b, t, o = {}) {
  if (t <= 0) return clone(a);
  if (t >= 1) return clone(b);
  const s = typeof o.at === 'number' ? o.at : SWITCH_AT[o.at] !== undefined ? SWITCH_AT[o.at] : .5;
  const d = t < s ? a : b;
  const [na, nb] = normalizePair(a, b);
  const nd = t < s ? na : nb;
  // a grip only one of the two keys has: off for the whole move
  const A = bySide(a.arms), B = bySide(b.arms), gripOff = {};
  for (const side of ['L', 'R']) if (A[side] && B[side] && !!A[side].grip !== !!B[side].grip) gripOff[side] = true;
  // lerpPose switches discrete things at .5: hand it two poses that already agree on them
  const r = lerpPose(overlayPose(na, nd, gripOff), overlayPose(nb, nd, gripOff), t);
  // back <-> palm: roll the hand to edge-on, swap the side at the switch point, roll on to the new turn
  const RA = bySide(na.arms), RB = bySide(nb.arms);
  for (const m of r.arms) {
    const x = RA[m.side], y = RB[m.side]; if (!x || !y) continue;
    const rx = resolveHand(x), ry = resolveHand(y);
    if (rx.view === ry.view || s <= 0 || s >= 1) continue;
    const edge = rx.turn >= 0 ? 90 : -90;
    if (t < s) { m.view = rx.view; m.turn = lerpN(rx.turn, edge, t / s); }
    else { m.view = ry.view; m.turn = lerpN(-edge, ry.turn, (t - s) / (1 - s)); }
  }
  // keep a's arm and leg order (lerpPose lists them L, R; the drawing order of equal depths follows the list)
  const ord = (list, ref) => (ref || []).map(x => list.find(y => y.side === x.side)).filter(Boolean).concat(list.filter(y => !(ref || []).some(x => x.side === y.side)));
  r.arms = ord(r.arms, a.arms); r.legs = ord(r.legs, a.legs);
  // faces: one blended spec per face kit, gaze sliding, marks from the side that is showing
  r.faceBy = tweenFaces(a, b, t, d);
  r.face = r.faceBy.dots || Object.values(r.faceBy)[0];
  return r;
}
// the hand's view and turn as the rig resolves them (the arm's own, else its shape's)
const resolveHand = a => { const R = resolveHandRaw(a); return {view: R.view, turn: R.turn}; };

// ---------------------------------------------------------------- timing
const keyHold = k => Math.max(0, +k.hold || 0);
const keyMove = k => Math.max(0, +k.move || 0);
/* animDuration(anim): total ms of one pass (holds, plus moves; the last key's move only when it loops). */
export function animDuration(anim) {
  const K = anim.keys || [];
  return K.reduce((s, k, i) => s + keyHold(k) + (i < K.length - 1 || anim.loop ? keyMove(k) : 0), 0);
}
/* resolveKeyPose(key, poses): the key's pose object (a copy), mirrored if the key says so. poses: the registry to look
   names up in (default POSES; pass {...POSES, ...userPoses} for saved poses). */
export function resolveKeyPose(key, poses = POSES) {
  const p = typeof key.pose === 'string' ? poses[key.pose] : key.pose;
  if (!p) throw new Error('no pose ' + key.pose);
  return key.mirror ? mirror(p) : clone(p);
}
/* sampleAnim(anim, ms, poses): {pose, key, phase: 'hold' | 'move', t} at time ms (wrapped when it loops, clamped when
   not). */
export function sampleAnim(anim, ms, poses = POSES) {
  const K = anim.keys || [];
  if (!K.length) return null;
  const total = animDuration(anim);
  let x = total > 0 ? (anim.loop ? ((ms % total) + total) % total : Math.min(Math.max(ms, 0), total)) : 0;
  for (let i = 0; i < K.length; i++) {
    const k = K[i], h = keyHold(k), last = i === K.length - 1, mv = !last || anim.loop ? keyMove(k) : 0;
    if (x < h || (last && !anim.loop)) return {pose: resolveKeyPose(k, poses), key: i, phase: 'hold', t: 0};
    x -= h;
    if (x < mv) {
      const n = K[(i + 1) % K.length], u = x / mv, e = (EASINGS[k.ease] || EASINGS.smooth)(u);
      return {pose: tween(resolveKeyPose(k, poses), resolveKeyPose(n, poses), e, {at: k.at}), key: i, phase: 'move', t: u};
    }
    x -= mv;
  }
  return {pose: resolveKeyPose(K[0], poses), key: 0, phase: 'hold', t: 0};
}
/* animFrames(anim, fps, poses): the animation as a list of still frames [{pose, ms}] at fps; frames that would be the
   same drawing in a row are merged into one longer frame (holds become one frame). The ms add up to animDuration. */
export function animFrames(anim, fps = 12, poses = POSES) {
  const total = animDuration(anim), out = [];
  if (!(anim.keys || []).length) return out;
  if (total <= 0) return [{pose: resolveKeyPose(anim.keys[0], poses), ms: 0}];
  const n = Math.max(1, Math.ceil(total * fps / 1000 - 1e-9));
  let prev = null;
  for (let i = 0; i < n; i++) {
    const t0 = Math.round(i * 1000 / fps), t1 = i === n - 1 ? total : Math.round((i + 1) * 1000 / fps);
    const pose = sampleAnim(anim, t0, poses).pose, key = JSON.stringify(pose);
    if (prev && prev.key === key) { prev.ms += t1 - t0; continue; }
    prev = {pose, ms: t1 - t0, key}; out.push(prev);
  }
  return out.map(({pose, ms}) => ({pose, ms}));
}
