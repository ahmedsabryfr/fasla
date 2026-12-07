/* Noodle poses: extra hand acting, added with the hands round: watch (tapping a watch), thumbs, wave, pinch.
   Pure data. Field reference: the header of ../rig.js ("pose data schema") and ../hands.js (the hand vocabulary).
   Browser: load after rig.js with a plain <script>; it registers on window.NoodleRig.
   Node: rig.js requires this file and calls the exported function with its API. */
(function (root, register) {
  if (typeof module === 'object' && module.exports) module.exports = register;
  else register(root.NoodleRig);
})(typeof self !== 'undefined' ? self : this, function (R) {
'use strict';
const {arm, leg} = R;
R.addPoses({
  // "it's time": one forearm up across the chest showing a watch, the other hand's index finger tapping its face
  watch: {spine: [[98, 66], [100, 98], [102, 130], [103, 160]], head: [108, 43], tilt: 8, turn: -.3, pitch: .12,
    pelvis: {tilt: 5}, shoulders: {tilt: -3},
    arms: [arm('L', null, [58, 122], [80, 86], {hand: 'fist', rot: -66, flip: 1, z: 44, watch: .78, size: .98}),
           arm('R', null, [152, 120], [0, 0], {hand: 'point', rot: 186, flip: -1, z: 46, grip: {tap: 'L', t: .78, off: [8, 2]}})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [116, 199], [124, 229], {ang: 18, snap: true})],
    face: {eyes: 'open', mouth: 'small-o', brows: 'up', look: [-2, 2]},
    props: [{t: 'lines', pts: [[62, 82], [56, 78]], c: '#ffc95c'}, {t: 'lines', pts: [[60, 92], [53, 92]], c: '#ffc95c'}]},
  // a thumbs up at shoulder height, the other fist on the hip
  thumbs: {spine: [[102, 66], [104, 98], [100, 130], [97, 160]], head: [100, 43], tilt: 6, turn: -.15,
    pelvis: {tilt: -6}, shoulders: {tilt: 4},
    arms: [arm('L', null, [52, 110], [56, 78], {hand: 'thumbsUp', rot: 0, flip: 1, z: 12}),
           arm('R', null, [150, 114], [134, 146], {hand: 'fist', rot: 168, flip: -1, z: 13, handZ: 31})],
    legs: [leg('L', [88, 200], [84, 233]), leg('R', [112, 200], [116, 233])],
    face: {eyes: 'happy', mouth: 'big'}, props: [{t: 'spark', p: [34, 50], s: .8}]},
  // a wave: forearm up, palm out, fingers fanned
  wave: {spine: [[100, 66], [98, 98], [100, 130], [103, 160]], head: [101, 43], tilt: 8, turn: .1,
    pelvis: {tilt: 6}, shoulders: {tilt: -6},
    arms: [arm('L', null, [66, 118], [72, 148], {hand: 'relax', rot: 98, flip: 1, turn: -50}),
           arm('R', null, [152, 96], [158, 58], {hand: 'wave', rot: -72, flip: 1})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [114, 199], [122, 229], {ang: 14, snap: true})],
    face: {eyes: 'open', mouth: 'big', look: [1, 0]},
    props: [{t: 'lines', pts: [[176, 34], [182, 40], [182, 48]], c: '#7ef0c4'}, {t: 'lines', pts: [[138, 30], [132, 36], [132, 44]], c: '#7ef0c4'}]},
  // "just a pinch": the OK ring held up beside the face
  pinch: {spine: [[100, 66], [101, 98], [100, 130], [99, 160]], head: [98, 43], tilt: -6, turn: .2,
    pelvis: {tilt: 4}, shoulders: {tilt: -3},
    arms: [arm('L', null, [64, 118], [78, 146], {hand: 'fist', rot: 14, flip: 1, z: 12, handZ: 31}),
           arm('R', null, [146, 106], [144, 74], {hand: 'pinch', rot: -84, flip: -1, z: 13})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [112, 200], [116, 233])],
    face: {eyes: 'happy', mouth: 'smile'}},
});
});
