/* The break's stretches as animations, for the break screen proposal (takeover.html). Same format as
   ../g-animation/anims.js (the studio's keys plus a `motion` block for ../g-animation/motion.js), built only from the
   rig's own poses; nothing in the rig or the animation proposal is changed.

   STRETCH_ANIMS = {standUp, sideLean, crossArm, neckTilt, lookFar, sitIdle, shush, tapWatch, hips, panic}
   ALL_ANIMS     = the animation proposal's ANIMS plus these. */
import {POSES, tween, mirror} from '../f-character-25d/noodle/index.js';
import {ANIMS} from '../g-animation/anims.js';
import {solve} from '../f-character-25d/noodle/skeleton.js';

const clone = x => JSON.parse(JSON.stringify(x));
const P = name => clone(POSES[name]);

// standing up out of the chair: the chair stays where it was in the seated pose, so it does not jump
const seated = P('seated');
// the back foot pushes off toe-right (heel up) instead of the rig pose's toe-left, so the foot does not flip over
// during the move (a toe direction cannot blend)
// The back leg stays in front of the seat (z 28 as when seated; at the rig's 22 the seat plank jumped over the thigh
// halfway up), and the far arm stays a far arm (z under 10 as when seated; crossing 10 swapped its sleeve drawing).
const standing = (() => {
  const p = P('standing'); p.chair = seated.chair.slice();
  Object.assign(p.legs.find(l => l.side === 'L'), {dir: 1, ang: -40, z: 28});
  p.arms.find(a => a.side === 'R').z = 9.9;
  return p;
})();
const half = (() => { const p = P('seated'); p.face = 'neutral'; return p; })();
// the push-off, on the way up and on the way down: the chest leans forward over the knees (head over the feet), the
// hips just leave the seat, the hands push on the knees, the feet stay where they were. Straight from seated to
// standing he floated up, upright, the hips sliding along the seat.
const lean = (() => {
  const p = tween(half, standing, .3);
  p.spine = [[144, 110], [122, 141], [106, 176]]; p.head = [158, 90]; p.tilt = 10;
  p.legs = [{side: 'R', knee: [147, 183], foot: [146, 233], dir: 1, z: 22}, {side: 'L', knee: [139, 188], foot: [137, 233], dir: 1, z: 28}];
  for (const a of p.arms) delete a.s;
  Object.assign(p.arms.find(a => a.side === 'R'), {e: [135.5, 155.9], h: [152, 176], hand: 'rest', rot: 72});
  Object.assign(p.arms.find(a => a.side === 'L'), {e: [134.4, 143.6], h: [143, 182], hand: 'rest', rot: 20});
  return p;
})();

// an arm laid out from its own shoulder: the upper arm at ua deg (on screen: 0 = out to screen right, 90 = down, -90 =
// up), the forearm turned on from it by bend deg, the lengths kept. Keys made this way sweep the arm round the shoulder;
// two keys with the arm far apart (hanging, overhead) lerp the elbow and wrist in a straight line through the shoulder
// and the arm folds to a stub on the way.
function armFrom(p, side, ua, bend, U = 42, F = 40) {
  const a = p.arms.find(x => x.side === side), r1 = ua * Math.PI / 180, r2 = (ua + bend) * Math.PI / 180;
  // the rig carries a raised arm's shoulder up and in (skeleton.js): settle it a few times
  for (let i = 0; i < 4; i++) {
    const J = solve(p, null).ARMS.find(A => A.a.side === side).s;
    a.e = [J[0] + U * Math.cos(r1), J[1] + U * Math.sin(r1)];
    a.h = [a.e[0] + F * Math.cos(r2), a.e[1] + F * Math.sin(r2)];
  }
  a.rot = ua + bend;
  return p;
}
// the stretches' `relief` face without its breath puff: with the head tilted over, the puff by the cheek sat against
// the shoulder like a stray blob. Same expression otherwise, both face kits.
const noPuff = p => {
  p.faceBy = {...(p.faceBy || {}), dots: {expr: 'relief', marks: []}, eyes: {expr: 'relief', marks: []}};
  return p;
};
const sideP = noPuff(P('side')), neckDownP = noPuff(P('neckDown'));
// the hand on the head: the rig's `neck` has the elbow just outside the head on the left, so the upper arm showed
// only as a lump behind the head (a second head). Here the elbow is tucked in behind the head: the arm goes up behind
// it and only the forearm comes out over the top to the hand (the hand, its turn and its place are the rig's).
const neckP = (() => {
  const p = noPuff(P('neck'));
  p.arms.find(a => a.side === 'L').e = [80, 45];
  return p;
})();

// the side lean's way up: the arm swings out at the side (level with the shoulder) and on up overhead while the body
// starts to lean, then over into the rig's `side` (upper arm at -97 deg). Two in-betweens, ~53 deg of arm apart, so the
// arm keeps its length all the way (one in-between let it fold to a glove at the shoulder, and before that the hand's
// path from neutral ran through the chest and the head)
const sideKey = (body, ua, bend) => {
  const p = armFrom(tween(POSES.neutral, sideP, body), 'R', ua, bend), R = p.arms.find(a => a.side === 'R');
  Object.assign(R, {hand: 'open', view: 'palm', flip: 1}); delete R.drop; delete R.turn;
  return p;
};
// sideOut a little above level and sideMid more bent, so the glove stays inside the frame on its way up (straight
// out level it left the frame at the side, and the overhead in-between took it over the top)
const sideOut = sideKey(.2, -28, -14), sideMid = sideKey(.55, -42, -82);
const sideOutM = mirror(sideOut), sideMidM = mirror(sideMid);

// the neck stretch's way down: the hand on the head lifts off over the top, circles out round the left side (the elbow
// leading, then dropping to the side while the forearm swings down outside) and on into the rig's `neckDown`; the way
// up is the same path backwards. Straight from `neck`, the glove slid down across the face. Four in-betweens, the
// forearm turning at most ~60 deg between keys so it keeps its length; the arm lengths run from `neck`'s to
// `neckDown`'s. (body tween, upper arm deg, forearm deg (screen), upper arm length, forearm length)
const neckKey = (k, ua, fa, U, F) => armFrom(tween(neckP, neckDownP, k), 'L', ua, fa - ua, U, F);
const neck1 = neckKey(.2, -148, -60, 50, 52), neck2 = neckKey(.4, 145, -112, 45, 43),
  neck3 = neckKey(.6, 122, 172, 43, 39), neck4 = neckKey(.8, 112, 125, 42, 36);

// hands on hips: the rig's `hip` (also the teaser's and the apps' still) has one fist in front of the groin and the
// other arm hanging; here both elbows go out to the sides and both fists sit on the hip bones, at the waist's edges
const hips = (() => {
  const p = P('hip');
  armFrom(p, 'L', 130, -66, 46, 32); armFrom(p, 'R', 46, 70, 46, 32);
  Object.assign(p.arms.find(a => a.side === 'L'), {hand: 'fist', rot: 30, flip: 1, z: 12, handZ: 31});
  const R = Object.assign(p.arms.find(a => a.side === 'R'), {hand: 'fist', rot: 150, flip: -1, z: 13, handZ: 31});
  delete R.turn;
  return p;
})();

// tapping the watch: the rig's `watch` with the fingertip lifted off the watch face, the forearm turned ~9 deg up
// round its elbow (the fingertip ~8 units up, the hand turning with the forearm). The wrist is still solved from the
// fingertip (the `tap` grip), so the arm keeps its length.
const tapUp = (() => {
  const p = P('watch'), R = p.arms.find(a => a.side === 'R');
  R.grip.off = [9, -6.5]; R.rot = 195;
  return p;
})();

// the arm across the chest, on the way in: two in-betweens a third and two thirds of the way. The crossing arm swings
// round its shoulder (upper arm 62 -> 96 -> 130 -> 164 deg) and the holding arm's elbow swings out (upper arm 116 -> 128
// deg) while its forearm turns up round the elbow (81 -> 43 -> 5 -> -34 deg), the hand turning with it and rolling onto
// its edge (turn 0 -> 40), so it lands as the shoulder pose's fist round the arm. Straight from neutral, the holding hand
// slid up through its own elbow (the forearm folded to a stub) and the crossing arm's upper arm shrank to two thirds. The end numbers are the rig's `shoulder` pose (keep them in step with it).
const crossKey = k => {
  const p = tween(POSES.neutral, POSES.shoulder, k), m = (a, b) => a + (b - a) * k;
  delete p.arms.find(a => a.side === 'L').grip;
  armFrom(p, 'R', m(62, 164), m(41, 19), 42.8, m(31.8, 34.1));
  armFrom(p, 'L', m(116, 128.4), m(81, -33.5) - m(116, 128.4), m(43.8, 51.9), m(31.4, 28.4));
  Object.assign(p.arms.find(a => a.side === 'R'), {z: 48, rot: m(82, 176)});
  Object.assign(p.arms.find(a => a.side === 'L'), {z: 46, rot: m(100, -58.8), turn: m(0, 40)});
  return p;
};
const cross1 = crossKey(1 / 3), cross2 = crossKey(2 / 3), cross1M = mirror(cross1), cross2M = mirror(cross2);

export const STRETCH_ANIMS = {
  standUp: {
    name: 'standUp', loop: true, title: 'Stand up', still: 3400, viewBox: '14 -14 200 260',
    keys: [
      // each 900 ms move goes through the lean: ease in to it, ease out of it
      {pose: half, hold: 900, move: 420, ease: 'in', at: .45},
      {pose: lean, hold: 0, move: 480, ease: 'out', at: .3},
      {pose: standing, hold: 2600, move: 480, ease: 'in', at: .7},
      {pose: lean, hold: 0, move: 420, ease: 'out', at: .55},
    ],
    motion: {breathe: {cycles: 2, amp: 1.2}, blink: {every: 2600, double: .2}},
  },
  sideLean: {
    // the frame has headroom (and the default's shape, ground at 250): the rig's `side` itself reaches over y -12
    name: 'sideLean', loop: true, title: 'Lean left, lean right', still: 1900, viewBox: '-8 -33 216 283',
    // up: ease in to the swing, through the two in-betweens at one speed (the times are in proportion to the arm's
    // turn, ~54, 53, 52 deg), ease out into the hold; down the same way back. 8 s a pass, as before
    keys: [
      {pose: 'neutral', hold: 300, move: 450, ease: 'in'},
      {pose: sideOut, hold: 0, move: 220, ease: 'linear'},
      {pose: sideMid, hold: 0, move: 430, ease: 'out'},
      {pose: sideP, hold: 1500, move: 430, ease: 'in'},
      {pose: sideMid, hold: 0, move: 220, ease: 'linear'},
      {pose: sideOut, hold: 0, move: 450, ease: 'out'},
      {pose: 'neutral', hold: 300, move: 450, ease: 'in'},
      {pose: sideOutM, hold: 0, move: 220, ease: 'linear'},
      {pose: sideMidM, hold: 0, move: 430, ease: 'out'},
      {pose: sideP, mirror: true, hold: 1500, move: 430, ease: 'in'},
      {pose: sideMidM, hold: 0, move: 220, ease: 'linear'},
      {pose: sideOutM, hold: 0, move: 450, ease: 'out'},
    ],
    motion: {breathe: {cycles: 3, amp: 1.4}, blink: {every: 3100, double: .2}},
  },
  // the rig's `shoulder` pose is an arm pulled across the chest: one side, then the other
  crossArm: {
    name: 'crossArm', loop: true, title: 'Arm across your chest', still: 2200,
    // each 900 ms move goes through the two in-betweens: ease in, one speed through them, ease out (360 + 180 + 360)
    keys: [
      {pose: 'neutral', hold: 300, move: 360, ease: 'in'},
      {pose: cross1, hold: 0, move: 180, ease: 'linear'},
      {pose: cross2, hold: 0, move: 360, ease: 'out'},
      {pose: 'shoulder', hold: 1800, move: 360, ease: 'in'},
      {pose: cross2, hold: 0, move: 180, ease: 'linear'},
      {pose: cross1, hold: 0, move: 360, ease: 'out'},
      {pose: 'neutral', hold: 300, move: 360, ease: 'in'},
      {pose: cross1M, hold: 0, move: 180, ease: 'linear'},
      {pose: cross2M, hold: 0, move: 360, ease: 'out'},
      {pose: 'shoulder', mirror: true, hold: 1800, move: 360, ease: 'in'},
      {pose: cross2M, hold: 0, move: 180, ease: 'linear'},
      {pose: cross1M, hold: 0, move: 360, ease: 'out'},
    ],
    motion: {breathe: {cycles: 3, amp: 1.2}, blink: {every: 2800, double: 0}},
  },
  neckTilt: {
    name: 'neckTilt', loop: true, title: 'Neck, slowly', still: 1600,
    // each 1300 ms move goes round the four in-betweens: ease in, one speed, ease out
    keys: [
      {pose: neckP, hold: 1500, move: 330, ease: 'in'},
      {pose: neck1, hold: 0, move: 260, ease: 'linear'},
      {pose: neck2, hold: 0, move: 230, ease: 'linear'},
      {pose: neck3, hold: 0, move: 200, ease: 'linear'},
      {pose: neck4, hold: 0, move: 280, ease: 'out'},
      {pose: neckDownP, hold: 1500, move: 280, ease: 'in'},
      {pose: neck4, hold: 0, move: 200, ease: 'linear'},
      {pose: neck3, hold: 0, move: 230, ease: 'linear'},
      {pose: neck2, hold: 0, move: 260, ease: 'linear'},
      {pose: neck1, hold: 0, move: 330, ease: 'out'},
    ],
    motion: {breathe: {cycles: 2, amp: 1.3}, blink: {every: 3300, double: 0}},
  },
  lookFar: {
    name: 'lookFar', loop: true, title: 'Look far away', still: 1000,
    keys: [{pose: 'look', hold: 5200, move: 0}],
    motion: {breathe: {cycles: 2, amp: 1.2}, blink: {every: 2400, double: .3},
      tracks: {sway: [[0, 0, 'sine'], [2600, 1.2, 'sine']]}},
  },
  sitIdle: {
    name: 'sitIdle', loop: true, title: 'Sitting', still: 0,
    keys: [{pose: 'seated', hold: 5000, move: 0}],
    motion: {breathe: {cycles: 2, amp: 1.2}, blink: {every: 2900, double: .3}},
  },
  shush: {
    name: 'shush', loop: true, title: 'Shush', still: 0,
    keys: [{pose: 'held', hold: 4800, move: 0}],
    motion: {breathe: {cycles: 2, amp: 1.1}, blink: {every: 2600, double: 0}},
  },
  tapWatch: {
    name: 'tapWatch', loop: true, title: 'Tapping the watch', still: 0,
    // three quick taps (160 ms each: up 60 easing out, 20 at the top, down 50 easing in, 30 on the face), then a pause
    keys: [
      {pose: 'watch', hold: 1720, move: 60, ease: 'out'},
      {pose: tapUp, hold: 20, move: 50, ease: 'in'},
      {pose: 'watch', hold: 30, move: 60, ease: 'out'},
      {pose: tapUp, hold: 20, move: 50, ease: 'in'},
      {pose: 'watch', hold: 30, move: 60, ease: 'out'},
      {pose: tapUp, hold: 20, move: 50, ease: 'in'},
    ],
    motion: {breathe: {cycles: 1, amp: 1.1}, blink: {every: 2100, double: 0}},
  },
  hips: {
    name: 'hips', loop: true, title: 'Hands on hips', still: 0,
    keys: [{pose: hips, hold: 5200, move: 0}],
    motion: {breathe: {cycles: 2, amp: 1.2}, blink: {every: 3600, double: 0}},
  },
  panic: {
    name: 'panic', loop: true, title: 'Panic', still: 0,
    keys: [{pose: 'late', hold: 1200, move: 0}],
    motion: {breathe: {cycles: 6, amp: 2.2}, blink: false,
      // an uneven jitter over the whole loop (it wraps from the last point back to 0 at 1200, so no seam)
      tracks: {sway: [[0, 0, 'linear'], [90, .9, 'linear'], [190, -.7, 'linear'], [300, .8, 'linear'], [390, -.9, 'linear'],
                      [500, .6, 'linear'], [600, -.8, 'linear'], [690, .9, 'linear'], [800, -.6, 'linear'], [900, .8, 'linear'],
                      [1000, -.9, 'linear'], [1100, .6, 'linear']]}},
  },
};

export const ALL_ANIMS = {...ANIMS, ...STRETCH_ANIMS};
