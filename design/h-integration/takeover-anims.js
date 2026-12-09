/* The break's stretches as animations, for the break screen proposal (takeover.html). Same format as
   ../g-animation/anims.js (the studio's keys plus a `motion` block for ../g-animation/motion.js), built only from the
   rig's own poses; nothing in the rig or the animation proposal is changed.

   STRETCH_ANIMS = {standUp, sideLean, crossArm, neckTilt, lookFar, sitIdle, shush, tapWatch, hips, panic}
   ALL_ANIMS     = the animation proposal's ANIMS plus these. */
import {POSES} from '../f-character-25d/noodle/index.js';
import {ANIMS} from '../g-animation/anims.js';

const clone = x => JSON.parse(JSON.stringify(x));
const P = name => clone(POSES[name]);

// standing up out of the chair: the chair stays where it was in the seated pose, so it does not jump
const seated = P('seated');
const standing = (() => { const p = P('standing'); p.chair = seated.chair.slice(); return p; })();
const half = (() => { const p = P('seated'); p.face = 'neutral'; return p; })();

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
    keys: [
      {pose: 'neutral', hold: 300, move: 1100, ease: 'sine'},
      {pose: 'side', hold: 1500, move: 1100, ease: 'sine'},
      {pose: 'neutral', hold: 300, move: 1100, ease: 'sine'},
      {pose: 'side', mirror: true, hold: 1500, move: 1100, ease: 'sine'},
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
