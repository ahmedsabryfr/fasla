/* Rig test poses (not loaded by default): contrapposto + S spine, a 90 degree sit, a stride with a bent back knee.
   Node: require('./poses/_test.js')(require('./rig.js')). Browser: <script> after rig.js. */
(function (root, register) {
  if (typeof module === 'object' && module.exports) module.exports = register;
  else register(root.NoodleRig);
})(typeof self !== 'undefined' ? self : this, function (R) {
'use strict';
const {arm, leg} = R;
R.addPoses({
  // weight on the screen-left leg, free hip dropped, free knee soft, free heel up; shoulders counter-tilt; S spine
  _rigtest: {spine: [[97, 66], [105, 88], [97, 122], [102, 160]], head: [95, 43], tilt: -7, turn: .2,
    pelvis: {tilt: 9}, shoulders: {tilt: -6},
    arms: [arm('L', null, [74, 120], [80, 150], {hand: 'relax', rot: 80, flip: -1}),
           arm('R', null, [130, 116], [126, 148], {hand: 'relax', rot: 100, flip: 1, drop: 2})],
    legs: [leg('L', [96, 200], [98, 233]), leg('R', [120, 198], [118, 226], {ang: 28, snap: true})],
    face: {eyes: 'open', mouth: 'smile', look: [1, 0]}},
  // a real sit: thighs level on the seat, knees at 90, shins plumb, feet flat
  _rigtestSit: {spine: [[90, 100], [91, 140], [94, 178]], head: [92, 78], tilt: 4, turn: .45, chair: [94, 184],
    pelvis: {tilt: 0},
    arms: [arm('R', [100, 120], [112, 154], [134, 172], {hand: 'relax', rot: 20, flip: 1, z: 8}),
           arm('L', [86, 122], [100, 158], [124, 176], {hand: 'relax', rot: 14, flip: 1, z: 52})],
    legs: [leg('R', [142, 182], [144, 233], {dir: 1, z: 22}), leg('L', [134, 188], [134, 233], {dir: 1, z: 28})],
    face: {eyes: 'open', mouth: 'smile', look: [2, 0]}, cast: true, recv: ['legL']},
  // a stride, squashed a little: front heel strikes (toe up), back knee bent with the foot on its toes
  _rigtestStep: {spine: [[110, 68], [104, 108], [100, 160]], head: [113, 45], tilt: 6, turn: .4, bodyW: 1.1,
    pelvis: {tilt: -5},
    arms: [arm('L', null, [80, 120], [70, 146], {hand: 'relax', rot: 110, flip: -1}),
           arm('R', null, [134, 116], [150, 134], {hand: 'relax', rot: 40, flip: 1, z: 42})],
    legs: [leg('L', [98, 200], [72, 214], {ang: 50, snap: true}), leg('R', [124, 196], [134, 230], {ang: -22, snap: true})],
    face: {eyes: 'happy', mouth: 'big'}},
});
});
