/* Noodle poses. The two-hand grips: wrist, shoulder (the 'grip' arm field).
   Pure data: plain objects, built with the arm() / leg() helpers. Field reference: ../README.md ("Pose").
   face: an expression for any face kit; faceBy: {dots, eyes}: per-face overrides (parameter names differ per face). */
import {arm, leg} from '../pose.js';

export default {
  // near profile, facing right. The far arm goes straight forward at shoulder height, the hand bent back (fingers up,
  // palm away); the near hand hooks over its fingertips from the palm side and pulls back. Leaning back, eyes squeezed.
  wrist: {spine: [[78, 68], [78, 107], [86, 160]], head: [72, 45], tilt: -8, turn: .7, pitch: .02, bodyW: .96,
  shoulders: {tilt: 3}, pelvis: {tilt: -4},
  arms: [
    arm('R', [84, 82], [120, 84], [154, 84], {hand: 'stretch', view: 'palm', turn: 40, rot: -86, flip: -1, cuff: 1, z: 8, size: 1.14, cap: false}),
    arm('L', null, [106, 114], [0, 0], {hand: 'pull', z: 50, size: .96, cuff: .7, grip: {hand: 'R', at: 13, ang: 10, k: [18, 4], thumb: 1}}),
  ],
  legs: [leg('L', [76, 200], [68, 233], {ang: 0}), leg('R', [102, 198], [112, 233], {snap: true})],
  face: 'strain', faceBy: {eyes: {expr: 'strain', shut: [1, 0], look: [12, 2], mouthW: 3.6, marks: ['sweat']}},   // a wince: one eye shut, one peeking at the wrist
  props: [{t: 'arc', pts: [[184, 44], [176, 34], [162, 34]], c: '#7ef0c4', arrow: true}]},
  // three-quarter view, turned away. The far arm crosses the chest at shoulder height, straight; the near hand comes up
  // from below and wraps the upper arm just above the elbow. The stretched shoulder stays down.
  shoulder: {spine: [[101, 67], [100, 106], [101, 160]], head: [104, 43], tilt: 5, turn: -.42,
  shoulders: {tilt: -2}, pelvis: {tilt: 2},
  arms: [
    arm('R', null, [76, 90], [42, 88], {hand: 'flat', rot: 176, flip: 1, z: 48, drop: 2, size: 1.02}),
    arm('L', null, [68, 134], [0, 0], {z: 46, grip: {arm: 'R', t: .42, thumb: 1, lean: -8}}),
  ],
  legs: [leg('L', [92, 200], [88, 233]), leg('R', [111, 199], [116, 233])],
  face: 'strain',
  props: [{t: 'arc', pts: [[30, 112], [44, 120], [58, 116]], c: '#7ef0c4', arrow: true}]},
};
