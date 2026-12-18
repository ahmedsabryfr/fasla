/* Pose helpers: the arm() / leg() builders the pose files use, mirror(), and lerpPose() for in-betweens.
   A pose is plain data (README.md, "Pose"). Canvas 200 x 250, ground at y = 240, light top left. */
import {W, curve, lerp as lerp2} from './kit.js';
import * as Hands from './hands.js';

export const SPINE0 = [[100, 64], [99, 104], [101, 160]];
export const arm = (side, s, e, h, o = {}) => ({side, ...(s ? {s} : {}), e, h, z: side === 'L' ? 12 : 13, ...o});
export const leg = (side, knee, foot, o = {}) => ({side, knee, foot, dir: side === 'L' ? -1 : 1, z: side === 'L' ? 20 : 21, ...o});
export const legs = (dx = 0) => [
  {side: 'L', hip: [93 + dx, 166], knee: [91 + dx, 200], foot: [88 + dx, 233], dir: -1, z: 20},
  {side: 'R', hip: [108 + dx, 166], knee: [110 + dx, 200], foot: [113 + dx, 233], dir: 1, z: 21}];

// ---------- mirroring: flip the joints left to right, keep the light. The face is flipped when it is drawn (the pose
// carries mirrored: true), so asymmetric expressions, the gaze and one-sided marks mirror with the body.
export function mirror(p) {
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
  r.props = (p.props || []).map(q => ({...q, p: q.p ? mx(q.p) : undefined, pts: q.pts ? q.pts.map(mx) : undefined, r: q.r ? -q.r : q.r}));
  return r;
}

// ---------- in-betweens
const num = v => typeof v === 'number';
const angLerp = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;
// signs and depths that must not pass through the values between them: switch at .5
const SWITCH = new Set(['flip', 'dir', 'thumb', 'from']);
// generic: numbers lerp, arrays of the same length lerp item by item, objects key by key; anything else (strings,
// booleans, a key only one side has) switches at t = .5
function mixAny(a, b, t, key) {
  if (a === undefined) return t < .5 ? undefined : b;
  if (b === undefined) return t < .5 ? a : undefined;
  if (num(a) && num(b)) return SWITCH.has(key) ? (t < .5 ? a : b) : key === 'rot' ? angLerp(a, b, t) : a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length ? a.map((v, i) => mixAny(v, b[i], t)) : (t < .5 ? a : b);
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const r = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const v = mixAny(a[k], b[k], t, k); if (v !== undefined) r[k] = v; }
    return r;
  }
  return t < .5 ? a : b;
}
// a spine as n joints evenly spaced along its curve (so spines with 3 and 5 joints can blend)
const resample = (pts, n) => { if (pts.length === n) return pts; const C = curve(pts); return Array.from({length: n}, (_, i) => C.at(i / (n - 1))); };
// a hand as numbers: shape curls, spread and thumb resolved, so two shapes blend joint by joint
const handNums = a => { const S = Hands.resolve(a); return {h: {shape: S.name, c: S.c.map(c => typeof c === 'number' ? [c, c * 1.1, c * .7] : c), s: S.s, t: S.t}, view: S.view, turn: S.turn, pitch: S.pitch}; };
// a face spec as a mix of the two; looks lerp when both have one
const lookOf = s => s && typeof s === 'object' && s.look ? s.look : null;
const noLook = s => { if (!s || typeof s !== 'object' || !s.look) return s; const {look, ...r} = s; return r; };
function mixFace(a, b, t) {
  if (a === undefined || b === undefined || t <= 0) return t < .5 || b === undefined ? a : b;
  if (t >= 1) return b;
  const la = lookOf(a), lb = lookOf(b), look = la && lb ? lerp2(la, lb, t) : t < .5 ? la : lb;
  return {mix: [noLook(a) || 'neutral', noLook(b) || 'neutral', t], ...(look ? {look} : {})};
}
const bySide = list => Object.fromEntries((list || []).map(x => [x.side, x]));

/* lerpPose(a, b, t): the pose t of the way from a to b (names are not resolved here: pass pose objects).
   Joints, angles and numbers lerp; spines are resampled to the same joint count; arms and legs are matched by side;
   hands blend curl by curl (view switches at .5); faces become {mix: [a, b, t]} for every face kit; props, chair,
   window, grips' targets and other strings switch at .5. t = 0 and 1 return copies of a and b. */
export function lerpPose(a, b, t) {
  if (t <= 0) return JSON.parse(JSON.stringify(a));
  if (t >= 1) return JSON.parse(JSON.stringify(b));
  const n = Math.max(a.spine.length, b.spine.length);
  const r = mixAny({...a, spine: undefined, arms: undefined, legs: undefined, face: undefined, faceBy: undefined, props: undefined},
                   {...b, spine: undefined, arms: undefined, legs: undefined, face: undefined, faceBy: undefined, props: undefined}, t);
  r.spine = resample(a.spine, n).map((q, i) => lerp2(q, resample(b.spine, n)[i], t));
  const A = bySide(a.arms), B = bySide(b.arms);
  r.arms = ['L', 'R'].filter(s => A[s] || B[s]).map(s => {
    if (!A[s] || !B[s]) return JSON.parse(JSON.stringify(A[s] || B[s]));
    const m = mixAny({...A[s], hand: undefined}, {...B[s], hand: undefined}, t);
    const ha = handNums(A[s]), hb = handNums(B[s]);
    m.hand = {...mixAny(ha.h, hb.h, t), shape: t < .5 ? ha.h.shape : hb.h.shape};
    // the resolved view, turn and pitch (a shape may carry its own) go on the arm, so they blend too
    Object.assign(m, {view: t < .5 ? ha.view : hb.view, turn: ha.turn + (hb.turn - ha.turn) * t, pitch: ha.pitch + (hb.pitch - ha.pitch) * t});
    return m;
  });
  const La = bySide(a.legs), Lb = bySide(b.legs);
  r.legs = ['L', 'R'].filter(s => La[s] || Lb[s]).map(s => La[s] && Lb[s] ? mixAny(La[s], Lb[s], t) : JSON.parse(JSON.stringify(La[s] || Lb[s])));
  r.face = mixFace(a.face, b.face, t);
  if (a.faceBy || b.faceBy) {
    r.faceBy = {};
    for (const k of new Set([...Object.keys(a.faceBy || {}), ...Object.keys(b.faceBy || {})]))
      r.faceBy[k] = mixFace((a.faceBy || {})[k] || a.face, (b.faceBy || {})[k] || b.face, t);
  }
  r.props = JSON.parse(JSON.stringify((t < .5 ? a : b).props || []));
  return r;
}
