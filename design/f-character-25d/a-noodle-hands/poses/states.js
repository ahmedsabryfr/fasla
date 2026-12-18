/* Noodle poses: the app states: neutral (and its blink), fresh, slump, due, late, held, brk.
   Pure data. Field reference: the header of ../rig.js ("pose data schema").
   Browser: load after rig.js with a plain <script>; it registers on window.NoodleRig.
   Node: rig.js requires this file and calls the exported function with its API. */
(function (root, register) {
  if (typeof module === 'object' && module.exports) module.exports = register;
  else register(root.NoodleRig);
})(typeof self !== 'undefined' ? self : this, function (R) {
'use strict';
const {arm, leg} = R;
R.addPoses({
  // idle contrapposto: weight on the screen-left leg, that hip pushed out, the free hip dropped and its knee soft;
  // shoulders counter-tilt; an easy S from the planted foot to the head
  neutral: {spine: [[103, 66], [106, 96], [100, 130], [95, 160]], head: [99, 43], tilt: -5, turn: .22,
    pelvis: {tilt: 8}, shoulders: {tilt: -5},
    arms: [arm('L', null, [67, 117], [73, 147], {hand: 'relax', rot: 100, flip: 1, turn: -50}),
           arm('R', null, [140, 112], [130, 143], {hand: 'relax', rot: 82, flip: -1, turn: -50, drop: 1})],
    legs: [leg('L', [92, 200], [95, 233]), leg('R', [114, 199], [122, 229], {ang: 14, snap: true})],
    face: {eyes: 'open', mouth: 'smile', look: [1, 0]}},
  // fists on hips, chest out (spine arched back), chin up, feet planted wide; stretched a touch
  fresh: {spine: [[97, 58], [107, 92], [105, 128], [99, 160]], head: [93, 35], tilt: -8, turn: .24, pitch: -.18, bodyW: .94,
    pelvis: {tilt: -2}, shoulders: {tilt: 3},
    arms: [arm('L', null, [54, 116], [71, 148], {hand: 'fist', rot: 12, flip: 1, z: 12, handZ: 31}),
           arm('R', null, [150, 112], [135, 146], {hand: 'fist', rot: 168, flip: -1, z: 13, handZ: 31})],
    legs: [leg('L', [84, 200], [76, 233]), leg('R', [116, 200], [126, 233])],
    face: {eyes: 'open', mouth: 'big', brows: 'up'}, props: [{t: 'spark', p: [156, 30], s: .9}, {t: 'spark', p: [42, 52], s: .6, c: '#7ef0c4'}]},
  // the desk slouch: standing, leaning only ~20 deg, pelvis tucked under, the upper back rounding into a kyphotic C,
  // shoulders rolled forward, the head jutting forward at shoulder height; arms dangle in front of the thighs, knees soft
  slump: {spine: [[122, 90], [109, 96], [99, 114], [96, 140], [100, 164]], head: [137, 80], tilt: 12, turn: .32, pitch: .15, bodyW: 1.04,
    pelvis: {tilt: 4}, shoulders: {tilt: 6},
    arms: [arm('L', [104, 100], [106, 134], [108, 165], {hand: 'limp', rot: 96, flip: 1, turn: -64, z: 12}),
           arm('R', [115, 104], [120, 136], [120, 168], {hand: 'limp', rot: 104, flip: -1, turn: -58, z: 36})],
    legs: [leg('L', [106, 201], [94, 233]), leg('R', [119, 202], [114, 233], {dir: 1})],
    face: {eyes: 'sleepy', mouth: 'flat', look: [1, 1]}, props: [{t: 'lines', pts: [[160, 46], [166, 42], [172, 46]]}, {t: 'lines', pts: [[164, 56], [170, 52], [176, 56]]}]},
  // "psst": leaning back, a finger up beside the face, the other fist on the hip, free heel up
  due: {spine: [[92, 66], [96, 98], [101, 130], [104, 160]], head: [87, 44], tilt: -12, turn: .25, pitch: -.1,
    pelvis: {tilt: 7}, shoulders: {tilt: -5},
    arms: [arm('L', null, [60, 120], [76, 147], {hand: 'fist', rot: 16, flip: 1, z: 12, handZ: 31}),
           arm('R', null, [136, 106], [138, 72], {hand: 'point', view: 'palm', rot: -92, flip: 1, z: 13})],
    legs: [leg('L', [100, 200], [101, 233]), leg('R', [122, 198], [128, 226], {ang: 34, snap: true})],
    face: {eyes: 'wide', mouth: 'small-o', brows: 'up', look: [1, -1]},
    props: [{t: 'q', p: [166, 26]}, {t: 'lines', pts: [[156, 58], [164, 54]], c: '#ffc95c'}, {t: 'lines', pts: [[158, 70], [166, 70]], c: '#ffc95c'}]},
  // panic: squashed low and wide, knees knocked together, both hands clutching the sides of the head, elbows out
  late: {spine: [[100, 95], [96, 131], [101, 172]], head: [100, 71], tilt: 0, turn: 0, bodyW: 1.18,
    pelvis: {tilt: 0, drop: 5},
    arms: [arm('L', null, [38, 60], [66, 46], {hand: 'claw', rot: -14, flip: 1, z: 42, cast: false, drop: -3}),
           arm('R', null, [162, 60], [134, 46], {hand: 'claw', rot: -166, flip: -1, z: 43, cast: false, drop: -3})],
    legs: [leg('L', [98, 209], [78, 233], {dir: 1}), leg('R', [103, 209], [123, 233], {dir: -1, z: 22})],
    face: {eyes: 'worried', mouth: 'wobbly', brows: 'worried'},
    props: [{t: 'sweat', p: [50, 34], s: 1.4, r: -20}, {t: 'sweat', p: [152, 26], s: 1.2, r: 25}, {t: 'sweat', p: [160, 96], s: .9, r: 30},
            {t: 'lines', pts: [[82, 20], [78, 12]], c: '#ff6f61'}, {t: 'lines', pts: [[100, 17], [100, 9]], c: '#ff6f61'}, {t: 'lines', pts: [[118, 20], [122, 12]], c: '#ff6f61'}]},
  // do not disturb: hip slung out to screen left, shoulders leaning back the other way, a shush finger up the lips
  held: {spine: [[106, 66], [107, 98], [99, 130], [91, 160]], head: [106, 43], tilt: 6, turn: .2, acc: 'headphones',
    pelvis: {tilt: 11}, shoulders: {tilt: -7},
    arms: [arm('L', null, [66, 128], [84, 156], {hand: 'relax', rot: 60, flip: 1, turn: -40, z: 12}),
           arm('R', null, [146, 116], [103, 77], {hand: 'shush', rot: -92, flip: -1, z: 52, size: .9})],
    legs: [leg('L', [88, 200], [92, 233]), leg('R', [116, 202], [126, 226], {ang: 26, snap: true})],
    face: {eyes: 'sleepy', mouth: 'shush'},
    props: [{t: 'lines', pts: [[150, 34], [155, 38], [150, 42]], c: '#7ef0c4'}, {t: 'lines', pts: [[157, 29], [165, 38], [157, 47]], c: '#7ef0c4'}]},
  // on break: a stretched cheer, spine arched up, open palms high, one straight support leg, the other kicked back
  brk: {spine: [[103, 62], [95, 94], [97, 128], [102, 162]], head: [107, 38], tilt: 10, turn: -.2, pitch: -.2, bodyW: .93,
    pelvis: {tilt: -6}, shoulders: {tilt: 4},
    arms: [arm('L', null, [56, 60], [42, 28], {hand: 'jazz', view: 'palm', rot: -114, flip: -1}),
           arm('R', null, [148, 58], [160, 26], {hand: 'jazz', view: 'palm', rot: -66, flip: 1})],
    legs: [leg('L', [96, 200], [96, 233]), leg('R', [128, 192], [152, 186], {ang: 70})],
    face: {eyes: 'happy', mouth: 'big'}, props: [{t: 'spark', p: [30, 76], s: .8}, {t: 'spark', p: [172, 84], s: .7, c: '#7ef0c4'}, {t: 'spark', p: [104, 6], s: .6}]},
});
});
