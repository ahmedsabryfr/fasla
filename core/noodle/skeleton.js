/* Pose solving: from pose data to the figure's skeleton in pose space (canvas 200 x 250, ground y = 240).
   The spine curve, the pelvis line and hips, the shoulder line and the arm joints (a raised arm carries its shoulder up
   and in), each arm's curve, and the grips (a hand placed from the arm or hand it holds). No drawing here. */
import {f, add, sub, mul, len, nrm, dot, rotv, clamp, curve, prof, acrossAng, angDiff, sm} from './kit.js';
import * as Hands from './hands.js';

// body measures (px): head radius, torso width, leg width, outline width, glove scale
export const DIM = {R: 25, W: 36, armW: 10.5, legW: 13, ow: 2.7, glove: 1.16};
/* The body: soft shoulders (the shoulders round's choice).
   sT, sW     where the shoulder joint sits: along the spine (0..1) and out from it (px)
   arm        the arm's diameter along its length: a tapered rubber hose, fat at the shoulder
   ball       radius of the shoulder mass that is part of the torso's own outline
   neck       half width of the body under the head
   U, Dn      how far the shoulder's swell runs up towards the neck and down the flank (px)
   lift, tuck how far a raised arm carries its shoulder up and in (px) */
export const BODY = {sT: .105, sW: 16.5, arm: [[0, 15], [.22, 13.6], [.5, 11.8], [1, 9.6]], ball: 8, neck: 13.5, U: 17, Dn: 22, lift: 6.5, tuck: 3};
export const ROOT_IN = 12;   // how far inside the body a side arm's root starts (px)

const deg = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;

/* p: pose (already mirrored if wanted); top: the resolved garment top or null (its sleeves widen the limbs a grip wraps);
   lod: 'small' scales gloves up. Returns the skeleton S used by body.js and render.js. */
export function solve(p, top, lod) {
  const D = DIM, M = BODY;
  const spine = curve(p.spine);
  const yaw = (p.turn || 0) * .75, pitch = p.pitch || 0;
  const bw = p.bodyW || 1, TW = D.W * bw;
  const across = t => { const g = spine.tan(t); return [g[1], -g[0]]; };   // unit vector across the torso, towards screen right

  // ---------- the pelvis: hips on a line through the spine's end, tilted by the pose (or square to the spine)
  const pv = p.pelvis || {}, tilted = pv.tilt !== undefined && pv.tilt !== null;
  const pEnd = spine.at(1), pAng = tilted ? pv.tilt : acrossAng(spine, 1);
  const pa = rotv([1, 0], pAng), pd = [-pa[1], pa[0]];
  const hipAt = side => add(add(pEnd, mul(pa, (side === 'L' ? -1 : 1) * (pv.w || 7.5) * bw)), mul(pd, pv.drop === undefined ? 6 : pv.drop));
  // a garment edge at spine t takes this much of the pelvis tilt (seat and long hems all of it, a tee hem some)
  const hemAng = (t, k) => tilted ? acrossAng(spine, t) + angDiff(pAng, acrossAng(spine, t)) * k : undefined;

  // ---------- the shoulders: a line across the spine at t, square to it unless the pose tilts it. A pose's shoulders.t / .w
  // are offsets from the old defaults (.2 and 13.5)
  const sh = p.shoulders || {}, sT = M.sT + ((sh.t === undefined ? .2 : sh.t) - .2);
  const sAng = sh.tilt !== undefined && sh.tilt !== null ? sh.tilt : acrossAng(spine, sT);
  const sa = rotv([1, 0], sAng), sd = [-sa[1], sa[0]], sW = (M.sW + (sh.w || 13.5) - 13.5) * bw, gS = spine.tan(sT);
  const armW = prof(M.arm);                                             // the arm's diameter along it
  const baseHw = () => TW / 2;                                          // the torso's half width along the spine
  // side: grows out of the torso's flank (the usual arm). front: lies over the chest. far: comes from behind the body.
  const kindOf = a => a.z >= 30 ? 'front' : (a.cap !== undefined ? a.cap : a.z >= 10) ? 'side' : 'far';
  const project = q => { let bt = 0, bd = 1e9; for (let i = -8; i <= 36; i++) { const t = i / 80, d = len(sub(q, spine.at(t))); if (d < bd) { bd = d; bt = t; } } return bt; };
  // a glove's frame: hand rotation, thumb side, size and how far the cuff bends with the forearm
  const gloveFrame = (a, C) => {
    const fa = deg(C.tan(1)), rot = a.rot !== undefined ? a.rot : fa;
    return {rot, flip: a.flip !== undefined ? a.flip : (a.side === 'L' ? 1 : -1), sc: D.glove * (a.size || 1) * (lod === 'small' ? 1.16 : 1), dlt: clamp(angDiff(fa, rot), -80, 80) * (a.cuff !== undefined ? a.cuff : a.grip ? .3 : .75)};
  };
  // outer radius of a limb at t, sleeve included (no outline)
  const limbR = t => armW(t) / 2 + (top && top.sleeve && t <= top.sleeve.t1 + .01 ? prof(top.sleeve.hw)(t) : 0);
  // the joint: on the shoulder line (or where the pose puts it), then carried up and in by a raised arm
  const ARMS = p.arms.map(a => {
    const sx = a.side === 'L' ? -1 : 1, out = mul(sa, sx);
    let J = a.s ? a.s.slice() : add(spine.at(sT), mul(out, sW)), raise = 0;
    if (a.drop) J = add(J, mul(sd, a.drop));
    if (!a.s && a.e && a.lift !== false) {
      const c = dot(nrm(sub(a.e, J)), gS);            // 1 hanging, 0 level, -1 overhead
      raise = sm((.3 - c) / 1.15);
      J = add(J, add(mul(gS, -M.lift * raise), mul(out, -M.tuck * raise)));
    }
    const tJ = project(J), lat = dot(sub(J, spine.at(tJ)), across(tJ)) * sx;
    // joined: the arm's root is part of the torso's own form (see the union in body.js). Every side arm, and a front arm
    // that leaves the shoulder outwards (hands on the head, a visor): only its far end is in front of anything. Not a
    // forearm folded flat back up the upper arm, its hand back at its own shoulder (a watch held up): that arm lies over
    // its whole root, and the union would show the upper arm through it as a loose patch of cloth
    const folded = a.e && a.h && len(sub(a.h, J)) < .25 * len(sub(a.e, J));
    const kind = kindOf(a), join = kind === 'side' || (kind === 'front' && !a.s && a.e && a.join !== false && !folded && dot(nrm(sub(a.e, J)), out) > .25 && lat > baseHw(tJ) - 8);
    return {a: {...a}, s: J, sx, out, kind, join, raise, tJ, lat, folded};
  });
  for (const A of ARMS) if (!A.a.grip) A.C = curve([A.s, A.a.e, A.a.h]);
  // grip arms are solved after the arm or hand they hold: the wrist is placed from the target, not from the data
  for (const A of ARMS) {
    const a = A.a, g = a.grip, T = g && ARMS.find(x => x !== A && x.C && x.a.side === (g.arm || g.hand || g.tap));
    if (!T) { A.C = curve([A.s, a.e, a.h]); continue; }
    const sc = D.glove * (a.size || 1) * (lod === 'small' ? 1.16 : 1);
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
      // of the hand to us. The fingers bend over its far edge and go behind it, the thumb goes behind on the near side.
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
  return {p, M, spine, yaw, pitch, bw, TW, across, tilted, pAng, hipAt, hemAng, sT, sa, sd, sW, gS, armW, baseHw, limbR, gloveFrame, ARMS};
}
