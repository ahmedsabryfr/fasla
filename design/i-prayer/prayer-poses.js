/* Noodle around prayer: the new poses, tray faces, props and motion for the prayer proposal (index.html).
   Pure data in the rig's own formats (../../core/noodle/README.md, "Pose"). Nothing in core/ is changed: if the proposal
   is accepted these move to core/noodle/poses/prayer.js.

   What he never does here: bow, kneel, prostrate, raise both hands, cup his hands, fold his hands on his chest,
   close his eyes in a held pose. Every pose below is a plain standing stance a person waiting in a hallway could have. */
import {arm, leg} from '../../core/noodle/pose.js';

// a calm face: no brows raised, a small closed smile, no marks
const calm = {dots: {expr: 'neutral', smile: 1.05, mw: 2.3, by: -6.7, bc: .5, blush: .85, marks: []}, eyes: 'neutral'};

export const PRAYER_POSES = {
  // "Dhuhr in 10 minutes": turned a little toward the card, one open hand low, showing it. No finger, no watch.
  soon: {spine: [[100, 66], [100, 98], [101, 130], [102, 160]], head: [98, 43], tilt: -4, turn: -.28,
    pelvis: {tilt: 3}, shoulders: {tilt: -2},
    arms: [arm('L', null, [62, 108], [42, 126], {hand: 'open', view: 'palm', rot: 158, flip: -1}),
           arm('R', null, [137, 115], [132, 146], {hand: 'relax', rot: 84, flip: -1, turn: -50, drop: 1})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [113, 200], [118, 232], {ang: 8, snap: true})],
    face: 'neutral', faceBy: {dots: {expr: 'neutral', smile: 1.2, mw: 2.4, by: -7, bc: .6, marks: [], look: [-14, 3]}, eyes: {expr: 'neutral', look: [-9, 2]}}},

  // the moment, direction A "Still": he stops. Feet together, straight spine, arms loose at his sides, eyes open and soft.
  still: {spine: [[100, 64], [100, 96], [100, 130], [100, 160]], head: [100, 41], tilt: 0, turn: .1,
    pelvis: {tilt: 0}, shoulders: {tilt: 0},
    arms: [arm('L', null, [71, 116], [73, 148], {hand: 'relax', rot: 96, flip: 1, turn: -50}),
           arm('R', null, [130, 116], [128, 148], {hand: 'relax', rot: 84, flip: -1, turn: -50})],
    legs: [leg('L', [92, 200], [91, 233]), leg('R', [109, 200], [110, 233])],
    face: 'neutral', faceBy: {dots: {...calm.dots, lidT: .14, lidTC: .2}, eyes: 'neutral'}},

  // the moment, direction B "Lantern": the same stillness, one hand holding a small lamp at his side
  lantern: {spine: [[100, 64], [100, 96], [100, 130], [100, 160]], head: [101, 41], tilt: 4, turn: .3, pitch: .1,
    pelvis: {tilt: 0}, shoulders: {tilt: 1},
    arms: [arm('L', null, [71, 116], [73, 148], {hand: 'relax', rot: 96, flip: 1, turn: -50}),
           arm('R', null, [140, 108], [154, 130], {hand: 'grip', rot: 72, flip: -1, z: 13})],
    legs: [leg('L', [92, 200], [91, 233]), leg('R', [109, 200], [110, 233])],
    face: 'neutral', faceBy: {dots: {...calm.dots, look: [16, 14]}, eyes: {expr: 'neutral', look: [8, 8]}}},

  // waiting while you are away (also direction C, "Steps aside"): hands behind his back, weight on one leg,
  // looking off the other way. He is plainly not working and not asking for anything.
  wait: {spine: [[102, 66], [101, 98], [100, 130], [99, 160]], head: [105, 43], tilt: 4, turn: .62, pitch: -.06,
    pelvis: {tilt: -3}, shoulders: {tilt: 2},
    arms: [arm('L', null, [76, 118], [93, 150], {hand: 'relax', rot: 20, flip: 1, z: 8}),
           arm('R', null, [127, 118], [108, 151], {hand: 'relax', rot: 160, flip: -1, z: 9})],
    legs: [leg('L', [90, 200], [84, 232], {ang: 6, snap: true}), leg('R', [110, 200], [112, 233])],
    face: 'neutral', faceBy: {dots: {...calm.dots, look: [18, -6]}, eyes: {expr: 'neutral', look: [12, -4]}}},

  // welcome back: a small wave at shoulder height. Glad, not a party.
  back: {spine: [[100, 66], [99, 98], [100, 130], [102, 160]], head: [100, 43], tilt: 5, turn: .12,
    pelvis: {tilt: 4}, shoulders: {tilt: -4},
    arms: [arm('L', null, [67, 117], [72, 148], {hand: 'relax', rot: 98, flip: 1, turn: -50}),
           arm('R', null, [148, 104], [156, 72], {hand: 'wave', rot: -76, flip: 1})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [114, 199], [121, 230], {ang: 12, snap: true})],
    face: 'fresh', faceBy: {dots: {expr: 'fresh', marks: [], mo: 1.5, tongue: 0, teeth: 0, mw: 2.8}, eyes: {expr: 'fresh', marks: []}}},
};

/* Tray / top bar faces (16 to 24 px), in the dots kit's TRAY format ({expr, tilt}). The big-eyes kit has other
   parameter names, so it uses its nearest built-in state. */
const NB = {bw: 0};
export const PRAYER_TRAY = {
  soon:  {dots: {expr: {expr: 'neutral', ...NB, smile: 1.3, gaze: [-8, -2]}}, eyes: 'fresh'},
  still: {dots: {expr: {expr: 'neutral', ...NB, smile: 1.1, lidT: .16, lidTC: .2}}, eyes: 'fresh'},
  wait:  {dots: {expr: {expr: 'neutral', ...NB, smile: 1, gaze: [9, -3]}, tilt: 6}, eyes: 'away'},
  back:  {dots: {expr: {expr: 'fresh', ...NB, marks: [], mo: 1.4, tongue: 0, teeth: 0}}, eyes: 'fresh'},
};

/* The lantern for direction B, drawn in rig units and hung from a wrist. Flat shapes in the rig's line colour, so it
   sits with the character. `glow` 0..1 is the light (animated by the page). */
const OUT = '#40150f';
export function lanternSvg(wrist, glow = 1, tint = '#c3b8ff') {
  const x = wrist[0] + 2, y = wrist[1] + 9, g = Math.max(0, Math.min(1, glow));
  const id = 'lg' + Math.round(x * 10) + '_' + Math.round(y * 10) + '_' + Math.round(g * 100);
  return `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#fff4cf" stop-opacity="${(.5 * g + .12).toFixed(3)}"/><stop offset=".45" stop-color="${tint}" stop-opacity="${(.26 * g + .06).toFixed(3)}"/><stop offset="1" stop-color="${tint}" stop-opacity="0"/></radialGradient></defs>` +
    `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(1.3)">` +
    `<circle cx="0" cy="29" r="${(30 + 12 * g).toFixed(1)}" fill="url(#${id})"/>` +
    `<path d="M-5 6 Q0 -3 5 6" fill="none" stroke="${OUT}" stroke-width="2.6" stroke-linecap="round"/>` +
    `<path d="M-7 12 L-5 6 L5 6 L7 12Z" fill="#e9a94e" stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path d="M-9 12 L9 12 L7 44 L-7 44Z" fill="#fff4cf" stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path d="M-9 12 L9 12 L7 44 L-7 44Z" fill="#ffc95c" opacity="${(.25 + .55 * g).toFixed(3)}"/>` +
    `<path d="M-3 12 L-2.4 44 M3 12 L2.4 44" stroke="${OUT}" stroke-width="1.5" opacity=".55"/>` +
    `<path d="M0 34 Q-4 28 0 21 Q4 28 0 34Z" fill="#ff8a3c" opacity="${(.5 + .5 * g).toFixed(3)}"/>` +
    `<path d="M-9 44 L9 44 L6 50 L-6 50Z" fill="#e9a94e" stroke="${OUT}" stroke-width="2.4" stroke-linejoin="round"/>` +
    `</g>`;
}

/* Motion, as plain numbers the apps can read the same way core/motion.js is read.
   settle: from whatever he was doing to the still pose (one move, no overshoot).
   breathe: slower and smaller than the idle breath (core/motion.js breathe is 1600 ms, 1.02 x .975).
   light: the sky light behind him swells once and stays. */
export const PRAYER_MOTION = {
  settle: {ms: 1100, ease: 'EASE_IN_OUT_SINE'},
  breathe: {ms: 3400, ease: 'EASE_IN_OUT_SINE', scaleX: 1.008, scaleY: .988},
  light: {ms: 2600, ease: 'EASE_OUT_CUBIC', from: .15, to: 1, once: true},
  blink: {everyMs: 4200, jitterMs: 2600, shutMs: 140},
};
