/* Noodle's demo animations: the studio's keyframe format ({name, loop, keys: [{pose, mirror, hold, move, ease, at}]})
   plus a `motion` block for the layers in motion.js (breathing, blink, gaze, follow-through, tracks). Pure data and a
   few pose helpers; extra poses are edited copies of the rig's own poses (the rig is never changed).

   ANIMS = {idle, idleLite, wave, reach, celebrate}; each also carries `title` and `blurb` for a demo caption, optionally
   `viewBox` (render opts: room for a hop) and `still` (ms of the frame shown for reduced motion). */
import {POSES, tween} from '../f-character-25d/noodle/index.js';

const clone = x => JSON.parse(JSON.stringify(x));
const P = name => clone(POSES[name]);
const rotAbout = (p, c, deg) => { const r = deg * Math.PI / 180, x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]; };
const arm = (p, side) => p.arms.find(a => a.side === side);
const add = (q, d) => [q[0] + d[0], q[1] + d[1]];
// the forearm swung about the elbow by deg (+ = clockwise on screen); the hand turns with it
function swing(p, side, deg) { const a = arm(p, side); a.h = rotAbout(a.h, a.e, deg); if (a.rot !== undefined) a.rot += deg; return p; }

// ---------------------------------------------------------------- extra poses
// idle: the weight drifts a little towards the free leg and back, head and shoulders counter
const neutral = P('neutral');
const settle = (() => {
  const p = P('neutral');
  p.spine = [[99.6, 66.4], [101.2, 96.3], [100.6, 130], [100, 160]]; p.head = [98.4, 43.6]; p.tilt = -.5; p.turn = .17;
  p.pelvis = {tilt: 1.6}; p.shoulders = {tilt: -.6};
  arm(p, 'L').e = [64.8, 116.6]; arm(p, 'L').h = [69.4, 147.6];
  arm(p, 'R').e = [136.8, 114.6]; arm(p, 'R').h = [129.8, 145.8];
  return p;
})();

// wave: the anticipation (a dip and a lean away, the waving arm drawn down and back) and two swing extremes
const waveAntic = (() => {
  const p = P('neutral');
  p.spine = [[99, 68.5], [101, 97.5], [101, 130.5], [100, 160]]; p.head = [96.5, 46.5]; p.tilt = -8; p.turn = .18; p.pitch = .06;
  arm(p, 'R').e = [141, 119]; arm(p, 'R').h = [138, 151]; arm(p, 'R').rot = 88;
  p.face = {mix: ['neutral', 'fresh', .25]};
  return p;
})();
const waveMid = (() => { const p = P('wave'); p.props = []; return p; })();   // the motion itself replaces the motion lines
const waveA = swing(clone(waveMid), 'R', -7);   // -11 took the glove onto the side of the head
const waveB = (() => { const p = swing(clone(waveMid), 'R', 17); p.tilt = 10; p.head = add(p.head, [.8, 0]); return p; })();
// the drop after the wave: the forearm part way down with the hand already limp (back of the hand, fingers down), so
// the glove does not pass through flat and palm up on the way down (it read as presenting something)
const waveDrop = (() => {
  const p = tween(waveMid, neutral, .4);
  Object.assign(arm(p, 'R'), {e: [149, 104], h: [164, 136], hand: 'relax', rot: 110, flip: -1, turn: -50});
  return p;
})();

// celebrate: the crouch before the hop (arms swung back, chin down); the squash itself is the motion layer's
const crouch = (() => {
  const p = P('neutral');
  p.spine = [[100.5, 69], [101.5, 97.5], [101, 130.5], [100, 160]]; p.head = [100, 47]; p.tilt = -1; p.turn = .1; p.pitch = .14;
  p.pelvis = {tilt: 0}; p.shoulders = {tilt: 0};
  Object.assign(arm(p, 'L'), {e: [70, 119], h: [60, 146], rot: 116});
  Object.assign(arm(p, 'R'), {e: [134, 118], h: [143, 145], rot: 66});
  p.face = {mix: ['neutral', 'fresh', .5]};
  return p;
})();
const brk = P('brk');

// ---------------------------------------------------------------- the animations
export const ANIMS = {
  // standing at rest: breathing, a slow weight shift, blinks and one glance away. 5.6 s, seamless.
  idle: {
    name: 'idle', loop: true, title: 'Idle', blurb: 'Breathing, a slow weight shift, blinks and a glance.',
    keys: [
      {pose: neutral, hold: 900, move: 1900, ease: 'sine'},
      {pose: settle, hold: 900, move: 1900, ease: 'sine'},
    ],
    motion: {
      breathe: {cycles: 2, amp: 1.4},
      blink: {every: 2700, double: .35},
      gaze: {glances: [[3300, 950, [9, -1.5]]]},
      tracks: {sway: [[0, 0, 'sine'], [2800, .9, 'sine']]},
    },
  },

  // the same idle for a budget of drawings (GNOME keeps every unique frame in GPU memory): one held pose; breathing
  // and sway are the body transform, so the only new drawings are the blinks and the glance
  idleLite: {
    name: 'idleLite', loop: true, title: 'Idle (lite)', blurb: 'One held pose: breathing and sway as a transform, blinks, a glance.',
    keys: [{pose: neutral, hold: 5600, move: 0}],
    motion: {
      breathe: {cycles: 2, amp: 1.4},
      blink: {every: 2700, double: .35},
      gaze: {glances: [[3300, 950, [9, -1.5]]]},
      tracks: {sway: [[0, 0, 'sine'], [2800, 1.4, 'sine']]},
    },
  },

  // a greeting: dip and lean away (anticipation), the arm swings up past the pose and settles (ease-out-back), the
  // forearm swings about the elbow while the hand trails it (follow-through), then the arm drops back with a settle
  wave: {
    name: 'wave', loop: true, title: 'Wave', still: 3050, blurb: 'Anticipation, follow-through, and a hand that trails the forearm.',
    keys: [
      {pose: neutral, hold: 700, move: 240, ease: 'cubic'},
      {pose: waveAntic, hold: 60, move: 420, ease: 'outCubic', at: .3},
      {pose: waveMid, hold: 0, move: 150, ease: 'sine'},
      {pose: waveB, hold: 0, move: 290, ease: 'sine'},
      {pose: waveA, hold: 0, move: 290, ease: 'sine'},
      {pose: waveB, hold: 0, move: 290, ease: 'sine'},
      {pose: waveA, hold: 0, move: 290, ease: 'sine'},
      {pose: waveB, hold: 0, move: 200, ease: 'sine'},
      {pose: waveMid, hold: 260, move: 260, ease: 'in', at: .3},
      {pose: waveDrop, hold: 0, move: 360, ease: 'out'},
    ],
    motion: {breathe: {cycles: 1, amp: .8}, blink: {every: 3600, double: 0}},
  },

  // the guided overhead reach shown during a break: arms out, up (heels lift), hold with deep breaths and a gentle
  // sway, back down. 6.35 s, seamless.
  reach: {
    // headroom for the gloves overhead (they reach y -18); the default frame's shape, ground at 250
    name: 'reach', loop: true, title: 'Overhead reach', still: 3000, viewBox: '-6 -26 212 276', blurb: 'The break stretch: up, hold and breathe, back down.',
    keys: [
      {pose: neutral, hold: 700, move: 800, ease: 'cubic'},
      {pose: 'reachMid', hold: 150, move: 1000, ease: 'outCubic'},
      {pose: 'reach', hold: 2000, move: 700, ease: 'cubic'},
      {pose: 'reachMid', hold: 100, move: 900, ease: 'cubic'},
    ],
    motion: {
      breathe: {cycles: 2, amp: 1.6},
      blink: {every: 3000, double: .2},
      tracks: {sway: [[2650, 0, 'sine'], [3300, 2.4, 'sine'], [3950, -2.4, 'sine'], [4600, 0, 'linear']]},
    },
  },

  // a hop: crouch (squash, anticipation), launch (stretch), the air, land on one foot (squash), settle, jazz hands
  // shimmering, back to rest. 3.2 s, seamless.
  celebrate: {
    // the gloves reach y -54 at the top of the hop: headroom to -62, same shape as before (ground at 250)
    name: 'celebrate', loop: true, title: 'Celebrate', viewBox: '-5 -62 214 312', still: 2280, blurb: 'Squash, stretch, a hop and a landing, jazz hands.',
    keys: [
      {pose: neutral, hold: 300, move: 260, ease: 'cubic'},
      {pose: crouch, hold: 80, move: 250, ease: 'outCubic', at: .25},
      {pose: brk, hold: 1440, move: 550, ease: 'cubic'},
      {pose: neutral, hold: 350, move: 0},
    ],
    motion: {
      breathe: {cycles: 1, amp: .7},
      blink: {every: 3200, double: 0},
      tracks: {
        lift: [[0, 0, 'linear'], [665, 0, 'outCubic'], [855, 26, 'inCubic'], [1015, 0, 'linear']],
        squash: [[0, 0, 'linear'], [300, 0, 'cubic'], [560, .13, 'linear'], [640, .13, 'cubic'], [735, -.11, 'cubic'],
                 [860, -.02, 'inCubic'], [975, -.06, 'outCubic'], [1035, .11, 'cubic'], [1130, -.03, 'cubic'],
                 [1230, .015, 'cubic'], [1310, 0, 'linear']],
        wiggle: [[0, 0, 'linear'], [900, 0, 'cubic'], [1100, 11, 'linear'], [2150, 11, 'cubic'], [2350, 0, 'linear']],
      },
      wiggleHz: 6,
    },
  },
};
export const POSES_EXTRA = {settle, waveAntic, waveA, waveB, waveMid, crouch};
