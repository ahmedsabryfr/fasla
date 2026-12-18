/* Noodle poses: the two-hand grips: wrist, shoulder.
   Pure data. Field reference: the header of ../rig.js ("pose data schema"); grips: the "grip" arm field.
   Browser: load after rig.js with a plain <script>; it registers on window.NoodleRig.
   Node: rig.js requires this file and calls the exported function with its API. */
(function (root, register) {
  if (typeof module === 'object' && module.exports) module.exports = register;
  else register(root.NoodleRig);
})(typeof self !== 'undefined' ? self : this, function (R) {
'use strict';
const {arm, leg} = R;
R.addPoses({
  // near profile, facing right. The far arm goes straight forward at shoulder height, the hand bent back (fingers up,
  // palm away); the near hand hooks over its fingertips from the palm side and pulls back. Leaning back, eyes squeezed.
  wrist: {spine: [[89, 68], [90, 107], [98, 160]], head: [83, 45], tilt: -8, turn: .7, pitch: .02, bodyW: .96,
  shoulders: {tilt: 3}, pelvis: {tilt: -4},
  arms: [
    arm('R', null, [128, 85], [152, 84], {hand: 'stop', rot: -96, flip: 1, squash: .7, cuff: .45, z: 8, size: 1.04, cap: false}),
    arm('L', null, [140, 115], [0, 0], {z: 50, size: 1.02, cuff: .9, grip: {hand: 'R', at: 26, ang: 40, k: [28, 5]}}),
  ],
  legs: [leg('L', [88, 200], [80, 233], {ang: 0}), leg('R', [114, 198], [124, 233], {snap: true})],
  face: {eyes: 'squeeze', mouth: 'grit', brows: 'focus'},
  props: [{t: 'arc', pts: [[168, 24], [158, 20], [146, 26]], c: '#7ef0c4', arrow: true}]},
  // three-quarter view, turned away. The far arm crosses the chest at shoulder height, straight; the near hand comes up
  // from below and wraps the upper arm just above the elbow. The stretched shoulder stays down.
  shoulder: {spine: [[101, 67], [100, 106], [101, 160]], head: [104, 43], tilt: 5, turn: -.42,
  shoulders: {tilt: -2}, pelvis: {tilt: 2},
  arms: [
    arm('R', null, [76, 90], [42, 88], {hand: 'relax', rot: 176, flip: 1, z: 48, drop: 2, size: 1.02}),
    arm('L', null, [68, 134], [0, 0], {z: 46, grip: {arm: 'R', t: .42}}),
  ],
  legs: [leg('L', [92, 200], [88, 233]), leg('R', [111, 199], [116, 233])],
  face: {eyes: 'open', mouth: 'flat', brows: 'focus', look: [3, 0]},
  props: [{t: 'arc', pts: [[30, 112], [44, 120], [58, 116]], c: '#7ef0c4', arrow: true}]},
});
});
