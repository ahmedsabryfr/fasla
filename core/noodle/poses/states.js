/* Noodle poses. The app states: neutral, fresh, slump, due, late, held, brk.
   Pure data: plain objects, built with the arm() / leg() helpers. Field reference: ../README.md ("Pose").
   face: an expression for any face kit; faceBy: {dots, eyes}: per-face overrides (parameter names differ per face). */
import {arm, leg} from '../pose.js';

export default {
  // idle contrapposto: weight on the screen-left leg, that hip pushed out, the free hip dropped and its knee soft;
  // shoulders counter-tilt; an easy S from the planted foot to the head
  neutral: {spine: [[101, 66], [102, 96], [101, 130], [100, 160]], head: [100, 43], tilt: -3, turn: .22,
    pelvis: {tilt: 3}, shoulders: {tilt: -2},
    arms: [arm('L', null, [66, 116], [71, 147], {hand: 'relax', rot: 100, flip: 1, turn: -50}),
           arm('R', null, [138, 114], [131, 145], {hand: 'relax', rot: 82, flip: -1, turn: -50, drop: 1})],
    legs: [leg('L', [93, 200], [92, 233]), leg('R', [113, 200], [117, 232], {ang: 8, snap: true})],
    face: 'neutral'},
  // fists on hips, chest out (spine arched back), chin up, feet planted wide; stretched a touch
  fresh: {spine: [[100, 58], [102, 92], [102, 128], [100, 160]], head: [98, 35], tilt: -5, turn: .24, pitch: -.18, bodyW: .94,
    pelvis: {tilt: 0}, shoulders: {tilt: 0},
    arms: [arm('L', null, [53, 115], [70, 148], {hand: 'fist', rot: 12, flip: 1, z: 12, handZ: 31}),
           arm('R', null, [149, 114], [133, 147], {hand: 'fist', rot: 168, flip: -1, z: 13, handZ: 31})],
    legs: [leg('L', [85, 200], [77, 233]), leg('R', [116, 200], [125, 233])],
    face: 'fresh', props: [{t: 'spark', p: [156, 30], s: .9}, {t: 'spark', p: [42, 52], s: .6, c: '#7ef0c4'}]},
  // the desk slouch: standing, leaning only ~20 deg, pelvis tucked under, the upper back rounding into a kyphotic C,
  // shoulders rolled forward, the head jutting forward at shoulder height; arms dangle in front of the thighs, knees soft
  slump: {spine: [[122, 90], [109, 96], [99, 114], [96, 140], [100, 164]], head: [137, 80], tilt: 12, turn: .32, pitch: .15, bodyW: 1.04,
    pelvis: {tilt: 4}, shoulders: {tilt: 6},
    arms: [arm('L', [104, 100], [106, 134], [108, 165], {hand: 'limp', rot: 96, flip: 1, turn: -64, z: 12}),
           arm('R', [115, 104], [120, 136], [120, 168], {hand: 'limp', rot: 104, flip: -1, turn: -58, z: 36})],
    legs: [leg('L', [106, 201], [94, 233]), leg('R', [119, 202], [114, 233], {dir: 1})],
    face: 'slump', props: [{t: 'lines', pts: [[160, 46], [166, 42], [172, 46]]}, {t: 'lines', pts: [[164, 56], [170, 52], [176, 56]]}]},
  // "psst": leaning back, a finger up beside the face, the other fist on the hip, free heel up
  due: {spine: [[101, 66], [102, 98], [104, 130], [104, 160]], head: [98, 44], tilt: -12, turn: .25, pitch: -.1,
    pelvis: {tilt: 3}, shoulders: {tilt: -2},
    arms: [arm('L', null, [64, 120], [77, 147], {hand: 'fist', rot: 16, flip: 1, z: 12, handZ: 31}),
           arm('R', null, [141, 106], [146, 72], {hand: 'point', view: 'palm', rot: -92, flip: 1, z: 13})],
    legs: [leg('L', [100, 200], [101, 233]), leg('R', [122, 198], [128, 226], {ang: 34, snap: true})],
    face: 'nudge', faceBy: {dots: {expr: 'nudge', gaze: [0, 0], look: [27, 8]}},  // eyes on the raised finger
    props: [{t: 'q', p: [179, 26]}, {t: 'lines', pts: [[166, 58], [174, 54]], c: '#ffc95c'}, {t: 'lines', pts: [[167, 70], [175, 70]], c: '#ffc95c'}]},
  // panic: squashed low and wide, knees knocked together, both hands clutching the sides of the head, elbows out
  late: {spine: [[100, 95], [96, 131], [101, 172]], head: [100, 66], tilt: 0, turn: 0, bodyW: 1.18,
    pelvis: {tilt: 0, drop: 5},
    arms: [arm('L', null, [38, 52], [64, 36], {hand: 'claw', rot: -14, flip: 1, handZ: 42, cast: false}),
           arm('R', null, [162, 52], [136, 36], {hand: 'claw', rot: -166, flip: -1, handZ: 43, cast: false})],
    legs: [leg('L', [98, 209], [78, 233], {dir: 1}), leg('R', [103, 209], [123, 233], {dir: -1, z: 22})],
    face: 'panic', faceBy: {dots: {expr: 'panic', marks: [], squash: -.04}, eyes: {expr: 'panic', marks: []}},   // the pose has its own sweat drops and shock lines
    props: [{t: 'sweat', p: [38, 25], s: 1.4, r: -20}, {t: 'sweat', p: [164, 20], s: 1.2, r: 25}, {t: 'sweat', p: [160, 96], s: .9, r: 30},
            {t: 'lines', pts: [[87, 9], [84, 2]], c: '#ff6f61'}, {t: 'lines', pts: [[100, 8], [100, 1]], c: '#ff6f61'}, {t: 'lines', pts: [[113, 9], [116, 2]], c: '#ff6f61'}]},
  // do not disturb: hip slung out to screen left, shoulders leaning back the other way, a shush finger up the lips
  held: {spine: [[95, 66], [96, 98], [94, 130], [91, 160]], head: [92, 43], tilt: 6, turn: .2, acc: 'headphones',
    pelvis: {tilt: 4}, shoulders: {tilt: -3},
    arms: [arm('L', null, [62, 128], [84, 156], {hand: 'relax', rot: 60, flip: 1, turn: -40, z: 12}),
           arm('R', null, [141, 116], [93, 77], {hand: 'shush', rot: -92, flip: -1, z: 52, size: .9})],
    legs: [leg('L', [88, 200], [92, 233]), leg('R', [116, 202], [126, 226], {ang: 26, snap: true})],
    face: 'shush', faceBy: {dots: {expr: 'shush', look: [-4, 2]}},  // the wink and a sideways glance
    props: [{t: 'lines', pts: [[135, 34], [141, 38], [136, 42]], c: '#7ef0c4'}, {t: 'lines', pts: [[142, 29], [151, 38], [144, 47]], c: '#7ef0c4'}]},
  // on break: a stretched cheer, spine arched up, open palms high, one straight support leg, the other kicked back
  brk: {spine: [[103, 62], [95, 94], [97, 128], [102, 162]], head: [107, 38], tilt: 10, turn: -.2, pitch: -.2, bodyW: .93,
    pelvis: {tilt: -6}, shoulders: {tilt: 4},
    arms: [arm('L', null, [56, 60], [42, 28], {hand: 'jazz', view: 'palm', rot: -114, flip: -1}),
           arm('R', null, [148, 58], [160, 26], {hand: 'jazz', view: 'palm', rot: -66, flip: 1})],
    legs: [leg('L', [96, 200], [96, 233]), leg('R', [128, 192], [152, 186], {ang: 70})],
    face: 'celebrate', props: [{t: 'spark', p: [30, 76], s: .8}, {t: 'spark', p: [172, 84], s: .7, c: '#7ef0c4'}, {t: 'spark', p: [104, 6], s: .6}]},
};
