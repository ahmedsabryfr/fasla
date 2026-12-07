/* Noodle poses: the stretches and the stand-up pair: neck, neckDown, reach, reachMid, side, look, standing, seated.
   Pure data. Field reference: the header of ../rig.js ("pose data schema").
   Browser: load after rig.js with a plain <script>; it registers on window.NoodleRig.
   Node: rig.js requires this file and calls the exported function with its API.
   Frame loop: reachMid -> reach -> side L -> reach -> side R. Those frames keep the ankles near x 82 / 118 so he doesn't jump. */
(function (root, register) {
  if (typeof module === 'object' && module.exports) module.exports = register;
  else register(root.NoodleRig);
})(typeof self !== 'undefined' ? self : this, function (R) {
'use strict';
const {arm, leg} = R;
R.addPoses({
  neck: {spine: [[91, 77], [99, 96], [102, 124], [104, 160]], head: [79, 58], tilt: -33, turn: .06,
    pelvis: {tilt: -7, w: 9}, shoulders: {tilt: 3, t: .25},
    arms: [arm('L', [86, 90], [46, 50], [104, 27], {hand: 'cup', view: 'back', rot: 86, flip: 1, z: 13, handZ: 45, drop: -2}),
           arm('R', null, [128, 126], [136, 158], {hand: 'flat', rot: 10, flip: -1, turn: 40, drop: 3})],
    legs: [leg('L', [90, 201], [78, 229], {ang: 16, snap: true}), leg('R', [118, 199], [117, 233])],
    face: 'relief', cast: true},
  neckDown: {spine: [[104, 80], [95, 116], [100, 164]], head: [110, 70], tilt: 6, turn: .25, pitch: .5,
    pelvis: {tilt: 3, w: 9}, shoulders: {w: 12.5},
    arms: [arm('L', null, [76, 126], [82, 156], {hand: 'relax', rot: 80, flip: 1, turn: -50, drop: 4}),
           arm('R', null, [128, 124], [130, 154], {hand: 'relax', rot: 96, flip: -1, turn: -50, drop: 4, z: 10})],
    legs: [leg('L', [86, 201], [81, 233]), leg('R', [116, 202], [121, 233], {dir: 1})],
    face: {expr: 'relief', marks: []}},
  reachMid: {spine: [[100, 71], [99, 113], [100, 164]], head: [100, 48], tilt: 0, turn: 0, bodyW: 1.03,
    pelvis: {tilt: 0, w: 9},
    arms: [arm('L', null, [62, 93], [32, 82], {hand: 'open', view: 'palm', rot: -150, flip: -1}),
           arm('R', null, [138, 93], [168, 82], {hand: 'open', view: 'palm', rot: -30, flip: 1})],
    legs: [leg('L', [86, 200], [82, 233]), leg('R', [114, 200], [118, 233])],
    face: {mix: ['neutral', 'strain', .4], shut: [0, 0], look: [0, -14]}},   // anticipation, eyes on the hands above
  reach: {spine: [[100, 68], [100, 110], [100, 155]], head: [100, 44], tilt: 0, turn: 0, pitch: -.15, bodyW: .9,
    pelvis: {w: 9}, shoulders: {w: 17},
    // arms 24 deg off vertical: the arm centreline clears the head centre by ~31px, so the arms show as tubes beside the head
    arms: [arm('L', null, [71, 54.3], [57.4, 24.2], {hand: 'jazz', view: 'palm', rot: -99, flip: -1}),
           arm('R', null, [129, 54.3], [142.6, 24.2], {hand: 'jazz', view: 'palm', rot: -81, flip: 1})],
    legs: [leg('L', [88, 194], [83, 224], {ang: 32, snap: true}), leg('R', [112, 194], [117, 224], {ang: 32, snap: true})],
    face: {expr: 'strain', open: 4.6, upper: .25, square: .35, teethT: 1, teethB: 0, tongue: .6, mouthW: 3.6, marks: ['sweat']},
    props: [{t: 'spark', p: [36, 62], s: .8}, {t: 'spark', p: [166, 56], s: .65, c: '#7ef0c4'}]},
  side: {spine: [[80, 84], [101, 116], [112, 158]], head: [62, 64], tilt: -40, turn: .08,
    pelvis: {tilt: -5, w: 9},
    arms: [arm('R', null, [87, 37], [50, 19], {hand: 'open', view: 'palm', rot: 208, flip: 1, z: 13}),
           arm('L', null, [56, 128], [93, 150], {hand: 'fist', rot: 10, flip: 1, z: 11, handZ: 31})],
    legs: [leg('L', [92, 199], [82, 233]), leg('R', [121, 198], [118, 233])],
    face: 'relief'},
  look: {spine: [[116, 70], [110, 112], [107, 160]], head: [122, 48], tilt: 8, turn: .5, pitch: -.12,
    pelvis: {tilt: -4, w: 9}, shoulders: {w: 12},
    arms: [arm('L', null, [70, 58], [102, 32], {hand: 'visor', view: 'back', turn: 58, rot: -6, flip: 1, z: 46, size: 1.04}),
           arm('R', null, [130, 120], [128, 150], {hand: 'relax', rot: 96, flip: -1, turn: -50, z: 10})],
    legs: [leg('L', [90, 200], [70, 224], {ang: 34, snap: true}), leg('R', [118, 199], [121, 233])],
    face: {expr: 'lookfar', look: [24, -6]}, window: [146, 8], cast: true},
  standing: {spine: [[140, 68], [134, 110], [132, 161]], head: [145, 46], tilt: 6, turn: .45,
    pelvis: {tilt: -4},
    arms: [arm('L', null, [140, 118], [160, 136], {hand: 'relax', rot: 40, flip: 1, turn: -40, z: 42}),
           arm('R', null, [118, 116], [102, 138], {hand: 'fist', rot: 125, flip: -1, turn: -30, z: 10})],
    legs: [leg('L', [120, 200], [100, 220], {ang: 48, snap: true, z: 22}), leg('R', [148, 198], [160, 230], {ang: -20, snap: true, z: 19})],
    face: 'proud', chair: [44, 184]},
  seated: {spine: [[88, 100], [90, 140], [94, 179]], head: [91, 77], tilt: 3, turn: .45,
    pelvis: {tilt: 0},
    arms: [arm('R', [100, 120], [124, 144], [141, 161], {hand: 'rest', rot: 72, flip: 1, z: 8}),
           arm('L', [86, 122], [88, 160], [97, 180], {hand: 'rest', rot: 6, flip: 1, z: 52})],
    legs: [leg('R', [144, 181], [146, 233], {dir: 1, z: 22}), leg('L', [136, 187], [137, 233], {dir: 1, z: 28})],
    face: {expr: 'bored', look: [14, 5]}, chair: [94, 184], cast: true, recv: ['legL']},
});
});
