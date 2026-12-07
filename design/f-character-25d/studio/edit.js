/* Pose editing: the handles a pose exposes and what dragging each one does. No DOM here.
   Coordinates are pose space (canvas 200 x 250, y down). The stage draws handles in view space: when the figure faces
   the other way (side 'R') x is mirrored; toView / fromView convert. */
import {solve} from '../noodle/skeleton.js';
import {W} from '../noodle/kit.js';

export const clone = x => JSON.parse(JSON.stringify(x));
export const r1 = v => Math.round(v * 10) / 10;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const len = a => Math.hypot(a[0], a[1]);
const deg = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
const dirOf = d => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)];

export const toView = (q, side) => (side === 'R' ? [W - q[0], q[1]] : q);
export const fromView = toView;

// the skeleton the rig solves for a pose (shoulder joints, grips' wrists, hips); null if the pose cannot be solved
export function solved(p) { try { return solve(p, null); } catch { return null; } }

const TILT_R = 40, ROT_R = 24;   // how far the head-tilt and hand-direction knobs sit from their joint

/* handles(pose, S) -> [{id, group, kind, p, label, ghost, locked}]
   group: body | arms | legs | extras (the stage's layer toggles). kind: joint | knob | move | pin.
   ghost: a point the rig computes (dragging it pins it). locked: solved by a grip (not draggable). */
export function handles(p, S) {
  const H = [];
  const sp = p.spine || [];
  H.push({id: 'move', group: 'body', kind: 'move', p: [(Math.min(...feet(p)) + Math.max(...feet(p))) / 2, 246], label: 'Whole figure'});
  sp.forEach((q, i) => H.push({id: 'sp' + i, group: 'body', kind: 'joint', p: q, label: i === 0 ? 'Neck' : i === sp.length - 1 ? 'Bottom of the back' : 'Back'}));
  H.push({id: 'head', group: 'body', kind: 'joint', p: p.head, label: 'Head'});
  H.push({id: 'tilt', group: 'body', kind: 'knob', p: add(p.head, rotUp(p.tilt || 0, TILT_R)), from: p.head, label: 'Head tilt'});
  (p.arms || []).forEach((a, i) => {
    const A = S && S.ARMS[i], X = a.side;
    const sh = a.s || (A && A.s);
    if (sh) H.push({id: 's' + X, side: X, group: 'arms', kind: 'joint', p: sh, ghost: !a.s, label: 'Shoulder'});
    H.push({id: 'e' + X, side: X, group: 'arms', kind: 'joint', p: a.e, label: 'Elbow'});
    const h = a.grip ? (A ? A.a.h : a.h) : a.h;
    H.push({id: 'h' + X, side: X, group: 'arms', kind: 'joint', p: h, locked: !!a.grip, label: 'Wrist'});
    if (!a.grip) {
      const rot = a.rot !== undefined ? a.rot : A ? deg(A.C.tan(1)) : 90;
      H.push({id: 'r' + X, side: X, group: 'arms', kind: 'knob', p: add(h, dirOf(rot).map(v => v * ROT_R)), from: h, label: 'Hand direction'});
    }
  });
  (p.legs || []).forEach(l => {
    const X = l.side, hip = l.hip || (S && S.hipAt(X));
    if (hip) H.push({id: 'hip' + X, side: X, group: 'legs', kind: 'joint', p: hip, ghost: !l.hip, label: 'Hip'});
    H.push({id: 'k' + X, side: X, group: 'legs', kind: 'joint', p: l.knee, label: 'Knee'});
    H.push({id: 'f' + X, side: X, group: 'legs', kind: 'joint', p: l.foot, label: 'Foot'});
  });
  (p.props || []).forEach((q, i) => {
    const c = q.p || (q.pts && q.pts.length ? centroid(q.pts) : null);
    if (c) H.push({id: 'pr' + i, group: 'extras', kind: 'joint', p: c, label: PROP_NAMES[q.t] || 'Extra'});
  });
  if (p.chair) H.push({id: 'chair', group: 'extras', kind: 'joint', p: p.chair, label: 'Chair'});
  return H;
}
export const PROP_NAMES = {spark: 'Sparkle', sweat: 'Sweat drop', lines: 'Little lines', arc: 'Arrow', q: 'Question mark'};
const centroid = pts => [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length];
const feet = p => { const xs = (p.legs || []).map(l => l.foot[0]); return xs.length ? xs : [100]; };
const rotUp = (tilt, r) => { const a = (tilt - 90) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };

// the two-bone reach: the middle joint for root -> target with bone lengths l1, l2, bending to the same side as before
function twoBone(root, mid, end, target) {
  const l1 = len(sub(mid, root)), l2 = len(sub(end, mid)), d = sub(target, root), D = len(d);
  if (D < 1e-6 || l1 < 1e-6 || l2 < 1e-6) return mid;
  const side = Math.sign((mid[0] - root[0]) * (end[1] - root[1]) - (mid[1] - root[1]) * (end[0] - root[0])) || 1;
  if (D >= l1 + l2) return add(root, d.map(v => v * l1 / D));              // out of reach: straight, the limb stretches
  const Dc = Math.max(D, Math.abs(l1 - l2) + 1e-3);
  const a = (l1 * l1 - l2 * l2 + Dc * Dc) / (2 * Dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const u = d.map(v => v / D), n = [-u[1], u[0]];
  // the bend goes to the same side of the root-target line as the old one
  return add(add(root, u.map(v => v * a)), n.map(v => v * h * -side));
}

/* drag(pose, S, id, q, start, o) -> a new pose with handle id moved to q (pose space).
   start: {pose, S, q0} at the start of the drag (deltas are taken from it). o.keep: keep limb lengths (wrist and foot
   drags bend the elbow / knee). */
export function drag(start, id, q, o = {}) {
  const p = clone(start.pose), S0 = start.S, d = sub(q, start.q0);
  const mv = v => r1v(add(v, d));
  if (id === 'move') {
    p.spine = p.spine.map(mv); p.head = mv(p.head);
    for (const a of p.arms) { if (a.s) a.s = mv(a.s); a.e = mv(a.e); a.h = mv(a.h); }
    for (const l of p.legs || []) { if (l.hip) l.hip = mv(l.hip); l.knee = mv(l.knee); l.foot = mv(l.foot); }
    for (const r of p.props || []) { if (r.p) r.p = mv(r.p); if (r.pts) r.pts = r.pts.map(mv); }
    if (p.chair) p.chair = mv(p.chair);
    if (p.window) p.window = mv(p.window);
    return p;
  }
  if (id === 'head') { p.head = r1v(q); return p; }
  if (id === 'tilt') { p.tilt = clampR(deg(sub(q, p.head)) + 90, -80, 80); return p; }
  if (id.startsWith('sp')) {
    const i = +id.slice(2); p.spine[i] = r1v(q);
    if (i === 0) p.head = mv(start.pose.head);            // the head rides on the neck
    return p;
  }
  if (id.startsWith('pr')) {
    const r = p.props[+id.slice(2)]; if (!r) return p;
    if (r.p) r.p = r1v(q); else if (r.pts) r.pts = start.pose.props[+id.slice(2)].pts.map(mv);
    return p;
  }
  if (id === 'chair') { p.chair = r1v(q); return p; }
  const side = id.slice(-1), kind = id.slice(0, -1);
  const ai = p.arms.findIndex(a => a.side === side), a = p.arms[ai], A0 = S0 && S0.ARMS[ai];
  const li = (p.legs || []).findIndex(l => l.side === side), l = p.legs && p.legs[li];
  if (kind === 's' && a) { a.s = r1v(q); return p; }
  if (kind === 'e' && a) { a.e = r1v(q); return p; }
  if (kind === 'h' && a && !a.grip) {
    const a0 = start.pose.arms[ai];
    if (o.keep && A0) a.e = r1v(twoBone(a0.s || A0.s, a0.e, a0.h, q));
    a.h = r1v(q); return p;
  }
  if (kind === 'r' && a) {
    const h = a.h; p.arms[ai].rot = Math.round(deg(sub(q, h))); return p;
  }
  if (kind === 'hip' && l) { l.hip = r1v(q); return p; }
  if (kind === 'k' && l) { l.knee = r1v(q); return p; }
  if (kind === 'f' && l) {
    const l0 = start.pose.legs[li];
    if (o.keep && S0) l.knee = r1v(twoBone(l0.hip || S0.hipAt(side), l0.knee, l0.foot, q));
    l.foot = r1v(q); return p;
  }
  return p;
}
const r1v = v => [r1(v[0]), r1(v[1])];
const clampR = (v, a, b) => Math.round(Math.max(a, Math.min(b, ((v + 540) % 360) - 180)));

// read / write a handle's position (the numeric fields beside the handles)
export function handlePos(p, S, id) { const h = handles(p, S).find(x => x.id === id); return h ? h.p : null; }

/* A grip is added with sensible numbers and removed leaving the wrist where the grip had put it. */
export function setGrip(p, S, side, kind) {
  const ai = p.arms.findIndex(a => a.side === side), a = p.arms[ai], other = side === 'L' ? 'R' : 'L';
  if (!a) return p;
  if (!kind) {
    if (a.grip && S) { const A = S.ARMS[ai]; a.h = r1v(A.a.h); if (a.rot === undefined || !a.grip.tap) a.rot = Math.round(A.a.rot); if (!a.grip.tap) a.flip = A.a.flip; if (!a.hand) a.hand = A.a.hand; }
    delete a.grip; return p;
  }
  if (kind === 'arm') a.grip = {arm: other, t: .42, thumb: 1};
  if (kind === 'hand') { a.grip = {hand: other, at: 13, ang: 10, thumb: 1}; a.hand = a.hand || 'pull'; }
  if (kind === 'tap') { a.grip = {tap: other, t: .78, off: [8, 2]}; a.hand = 'point'; if (a.rot === undefined) a.rot = side === 'R' ? 186 : -6; }
  return p;
}
