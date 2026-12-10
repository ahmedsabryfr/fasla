/* The break's stretches as animations, for the break screen proposal (takeover.html). Same format as
   ../g-animation/anims.js (the studio's keys plus a `motion` block for ../g-animation/motion.js), built only from the
   rig's own poses; nothing in the rig or the animation proposal is changed.

   STRETCH_ANIMS = {standUp, sideLean, crossArm, neckTilt, lookFar, sitIdle, shush, tapWatch, hips, panic}
   ALL_ANIMS     = the animation proposal's ANIMS plus these. */
import {POSES, tween, mirror} from '../f-character-25d/noodle/index.js';
import {ANIMS} from '../g-animation/anims.js';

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

// the side lean's way up: the arm rises out at the side to overhead while the body starts to lean. Straight from the
// rig's neutral to its `side` pose, the hand's path ran through the chest and the head (the arm vanished behind the body
// and came out on the far side of the head)
const sideMid = (() => {
  const p = tween(POSES.neutral, POSES.side, .45), R = p.arms.find(a => a.side === 'R');
  Object.assign(R, {e: [134, 60], h: [126, 29], rot: 258, hand: 'open', view: 'palm', flip: 1, turn: 10}); delete R.drop;
  return p;
})();
const sideMidM = mirror(sideMid);

export const STRETCH_ANIMS = {
  standUp: {
    name: 'standUp', loop: true, title: 'Stand up', still: 3400, viewBox: '14 -14 200 260',
    keys: [
      {pose: half, hold: 900, move: 900, ease: 'cubic', at: .45},
      {pose: standing, hold: 2600, move: 900, ease: 'cubic', at: .55},
    ],
    motion: {breathe: {cycles: 2, amp: 1.2}, blink: {every: 2600, double: .2}},
  },
  sideLean: {
    name: 'sideLean', loop: true, title: 'Lean left, lean right', still: 1900,
    // each move goes through sideMid: ease in to it, out of it, so it does not stop there
    keys: [
      {pose: 'neutral', hold: 300, move: 520, ease: 'in'},
      {pose: sideMid, hold: 0, move: 580, ease: 'out'},
      {pose: 'side', hold: 1500, move: 580, ease: 'in'},
      {pose: sideMid, hold: 0, move: 520, ease: 'out'},
      {pose: 'neutral', hold: 300, move: 520, ease: 'in'},
      {pose: sideMidM, hold: 0, move: 580, ease: 'out'},
      {pose: 'side', mirror: true, hold: 1500, move: 580, ease: 'in'},
      {pose: sideMidM, hold: 0, move: 520, ease: 'out'},
    ],
    motion: {breathe: {cycles: 3, amp: 1.4}, blink: {every: 3100, double: .2}},
  },
  // the rig's `shoulder` pose is an arm pulled across the chest: one side, then the other
  crossArm: {
    name: 'crossArm', loop: true, title: 'Arm across your chest', still: 2200,
    keys: [
      {pose: 'neutral', hold: 300, move: 900, ease: 'sine'},
      {pose: 'shoulder', hold: 1800, move: 900, ease: 'sine'},
      {pose: 'neutral', hold: 300, move: 900, ease: 'sine'},
      {pose: 'shoulder', mirror: true, hold: 1800, move: 900, ease: 'sine'},
    ],
    motion: {breathe: {cycles: 3, amp: 1.2}, blink: {every: 2800, double: 0}},
  },
  neckTilt: {
    name: 'neckTilt', loop: true, title: 'Neck, slowly', still: 1600,
    keys: [
      {pose: 'neck', hold: 1500, move: 1300, ease: 'sine'},
      {pose: 'neckDown', hold: 1500, move: 1300, ease: 'sine'},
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
    keys: [{pose: 'watch', hold: 4200, move: 0}],
    motion: {breathe: {cycles: 2, amp: 1.1}, blink: {every: 2100, double: 0}},
  },
  hips: {
    name: 'hips', loop: true, title: 'Hands on hips', still: 0,
    keys: [{pose: 'hip', hold: 5200, move: 0}],
    motion: {breathe: {cycles: 2, amp: 1.2}, blink: {every: 3600, double: 0}},
  },
  panic: {
    name: 'panic', loop: true, title: 'Panic', still: 0,
    keys: [{pose: 'late', hold: 1200, move: 0}],
    motion: {breathe: {cycles: 6, amp: 2.2}, blink: false,
      tracks: {sway: [[0, 0, 'linear'], [100, .9, 'linear'], [200, -.9, 'linear'], [300, .7, 'linear'], [400, -.7, 'linear'], [500, 0, 'linear']]}},
  },
};

export const ALL_ANIMS = {...ANIMS, ...STRETCH_ANIMS};
