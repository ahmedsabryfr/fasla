/* Noodle poses: two more shoulder tests, added with the shoulders round: hip (one hand on the hip, the other hanging),
   behind (hands behind the back). Pure data. Field reference: the header of ../rig.js ("pose data schema").
   Browser: load after rig.js with a plain <script>; it registers on window.NoodleRig.
   Node: rig.js requires this file and calls the exported function with its API. */
(function (root, register) {
  if (typeof module === 'object' && module.exports) module.exports = register;
  else register(root.NoodleRig);
})(typeof self !== 'undefined' ? self : this, function (R) {
'use strict';
const {arm, leg} = R;
R.addPoses({
  // one fist on the hip, elbow out; the other arm hangs. Weight on the screen-right leg.
  hip: {spine: [[99, 66], [97, 98], [101, 130], [105, 160]], head: [100, 43], tilt: 4, turn: -.15,
    pelvis: {tilt: -7}, shoulders: {tilt: 4},
    arms: [arm('L', null, [52, 114], [78, 144], {hand: 'fist', rot: 14, flip: 1, z: 12, handZ: 31}),
           arm('R', null, [138, 116], [134, 148], {hand: 'relax', rot: 86, flip: -1, turn: -50})],
    legs: [leg('L', [86, 199], [78, 229], {ang: 14, snap: true}), leg('R', [108, 200], [106, 233])],
    face: {eyes: 'open', mouth: 'smirk', look: [-1, 0]}},
  // hands behind the back, chest forward, rocking on the heels: both arms go behind the body from the shoulders
  behind: {spine: [[100, 66], [103, 98], [102, 130], [99, 160]], head: [99, 43], tilt: -4, turn: .12, pitch: -.08,
    pelvis: {tilt: 2}, shoulders: {tilt: -2},
    arms: [arm('L', null, [72, 116], [96, 140], {hand: 'fist', rot: 20, flip: 1, z: 12, behind: .55}),
           arm('R', null, [133, 114], [108, 140], {hand: 'fist', rot: 160, flip: -1, z: 13, behind: .55})],
    legs: [leg('L', [92, 200], [88, 233]), leg('R', [110, 200], [116, 233])],
    face: {eyes: 'happy', mouth: 'smile'}},
});
});
