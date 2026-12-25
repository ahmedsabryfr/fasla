/* Noodle and Noona around prayer times, in their prayer clothes. Pure data. Field reference: ../README.md ("Pose").
   What neither of them ever does: bow, kneel, prostrate, raise both hands, cup the hands, fold them on the chest, or close
   the eyes in a held pose. Every pose here is a plain standing stance a person waiting in a hallway could have. */
import {arm, leg} from '../pose.js';

// a calm face: no brows raised, a small closed smile, no marks
const calm = {expr: 'neutral', smile: 1.05, mw: 2.3, by: -6.7, bc: .5, blush: .85, marks: []};

export default {
  // a prayer is near: turned a little toward the card, one open hand low, showing it. No finger, no watch.
  praySoon: {spine: [[100, 66], [100, 98], [101, 130], [102, 160]], head: [98, 43], tilt: -4, turn: -.28,
    pelvis: {tilt: 3}, shoulders: {tilt: -2},
    arms: [arm('L', null, [62, 108], [42, 126], {hand: 'open', view: 'palm', rot: 158, flip: -1}),
           arm('R', null, [137, 115], [132, 146], {hand: 'relax', rot: 84, flip: -1, turn: -50, drop: 1})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [113, 200], [118, 232], {ang: 8, snap: true})],
    face: 'neutral', faceBy: {dots: {expr: 'neutral', smile: 1.2, mw: 2.4, by: -7, bc: .6, marks: [], look: [-14, 3]}, eyes: {expr: 'neutral', look: [-9, 2]}}},

  // it is time: feet together, straight spine, arms loose at the sides, eyes open and soft
  prayStill: {spine: [[100, 64], [100, 96], [100, 130], [100, 160]], head: [100, 41], tilt: 0, turn: .1,
    pelvis: {tilt: 0}, shoulders: {tilt: 0},
    arms: [arm('L', null, [71, 116], [73, 148], {hand: 'relax', rot: 96, flip: 1, turn: -50}),
           arm('R', null, [130, 116], [128, 148], {hand: 'relax', rot: 84, flip: -1, turn: -50})],
    legs: [leg('L', [92, 200], [91, 233]), leg('R', [109, 200], [110, 233])],
    face: 'neutral', faceBy: {dots: {...calm, lidT: .14, lidTC: .2}, eyes: 'neutral'}},

  // waiting while you are away: hands behind the back, weight on one leg, looking off the other way
  prayWait: {spine: [[102, 66], [101, 98], [100, 130], [99, 160]], head: [105, 43], tilt: 4, turn: .62, pitch: -.06,
    pelvis: {tilt: -3}, shoulders: {tilt: 2},
    arms: [arm('L', null, [76, 118], [93, 150], {hand: 'relax', rot: 20, flip: 1, z: 8}),
           arm('R', null, [127, 118], [108, 151], {hand: 'relax', rot: 160, flip: -1, z: 9})],
    legs: [leg('L', [90, 200], [84, 232], {ang: 6, snap: true}), leg('R', [110, 200], [112, 233])],
    face: 'neutral', faceBy: {dots: {...calm, look: [18, -6]}, eyes: {expr: 'neutral', look: [12, -4]}}},

  // welcome back: a small wave at shoulder height. Glad, not a party.
  prayBack: {spine: [[100, 66], [99, 98], [100, 130], [102, 160]], head: [100, 43], tilt: 5, turn: .12,
    pelvis: {tilt: 4}, shoulders: {tilt: -4},
    arms: [arm('L', null, [67, 117], [72, 148], {hand: 'relax', rot: 98, flip: 1, turn: -50}),
           arm('R', null, [148, 104], [156, 72], {hand: 'wave', rot: -76, flip: 1})],
    legs: [leg('L', [92, 200], [90, 233]), leg('R', [114, 199], [121, 230], {ang: 12, snap: true})],
    face: 'fresh', faceBy: {dots: {expr: 'fresh', marks: [], mo: 1.5, tongue: 0, teeth: 0, mw: 2.8}, eyes: {expr: 'fresh', marks: []}}},
};
