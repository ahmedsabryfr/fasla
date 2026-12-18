/* Noodle's performances for v3: the v2 film with the new character (the 2.5D rig) in every place the old one was.
   One act per shot he is in, in the studio's keyframe format with a `motion` block (design/g-animation/motion.js plays
   them; frameAt(compiled, ms) is the pose at any time, so every frame is deterministic). Time 0 of an act is the
   first frame of its shot; the comments give the v2 beat each key lands on. Blinks are not part of the acts: main.js
   passes v2's blink times, so the blink sounds still match.
   The rig and the animation layer are imported, never changed. Extra poses are edited copies of the rig's own, mostly
   the ones video-teaser/src/acting.js already made and checked. */
import {POSES, tween} from '../../../design/f-character-25d/noodle/index.js';
import {POSES_EXTRA} from '../../../design/g-animation/anims.js';

export const LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};

const clone = x => JSON.parse(JSON.stringify(x));
// a rig pose without its drawn props (sparks, motion lines, question mark), unless asked: the film draws its own effects
const P = (name, keepProps) => { const p = clone(POSES[name]); if (!keepProps) delete p.props; return p; };
const arm = (p, side) => p.arms.find(a => a.side === side);
const rotAbout = (p, c, deg) => { const r = deg * Math.PI / 180, x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * Math.cos(r) - y * Math.sin(r), c[1] + x * Math.sin(r) + y * Math.cos(r)]; };
const swing = (p, side, deg) => { const a = arm(p, side); a.h = rotAbout(a.h, a.e, deg); if (a.rot !== undefined) a.rot += deg; return p; };
const withFace = (p, face) => { p.face = face; delete p.faceBy; return p; };
const edit = (p, fn) => { fn(p); return p; };
const {waveAntic, waveMid, waveA, waveB} = clone(POSES_EXTRA);

// ---------------------------------------------------------------- the three states of shot 2 (and the ladder tiles)
export const fresh = P('fresh');
// part of the way down: the rig's own in-between, with the feet already where the slump has them
export const lean = edit(tween(POSES.neutral, POSES.slump, .46), p => { delete p.props; withFace(p, {mix: ['neutral', 'bored', .8]}); });
export const slump = P('slump');
// the sigh at the bottom: a little lower, head hanging
const slumpLow = edit(clone(slump), p => {
    p.spine = [[124, 95], [110, 99], [99, 116], [96, 141], [100, 164]]; p.head = [140, 86]; p.tilt = 17; p.pitch = .24;
});

// ---------------------------------------------------------------- shot 3: "Psst. Down here."
export const due = P('due');
export const dueQ = P('due', true);   // with his question mark: the NUDGE tile
// In shot 3 he sits on the card's top edge, legs hanging over it: the rig's 'seated' (without its chair; the seat is
// at y 184) with the arms of 'due' moved down by the difference between the two necks, and his nudge face.
export const SEAT_Y = 184;
const sitDue = edit(P('seated'), p => {
    delete p.chair; delete p.recv; p.cast = false;
    const d = POSES.due, dx = p.spine[0][0] - d.spine[0][0], dy = p.spine[0][1] - d.spine[0][1];
    const mv = ([x, y]) => [x + dx, y + dy];
    p.arms = clone(d.arms).map(a => ({...a, e: mv(a.e), h: mv(a.h)}));
    p.head = [p.head[0] + 2, p.head[1] - 1]; p.tilt = -10; p.turn = .3; p.pitch = -.1;
    p.face = clone(d.face); p.faceBy = clone(d.faceBy);
});
const sitDueA = swing(clone(sitDue), 'R', -9);
const sitDueB = edit(swing(clone(sitDue), 'R', 11), p => { p.tilt = -15; });
// you press snooze: surprised, then he lets his hands drop into his lap and sulks
const sitShock = edit(clone(sitDue), p => { p.head = [p.head[0] - 2, p.head[1] - 2]; p.tilt = -4; withFace(p, 'surprised'); swing(p, 'R', -14); });
const sitSulk = edit(P('seated'), p => { delete p.chair; delete p.recv; p.cast = false; withFace(p, 'sulk'); p.tilt = 9; p.pitch = .14; });

// ---------------------------------------------------------------- the ladder tiles: one still per level
export const watch = P('watch');
export const late = P('late', true);   // keeps his sweat and the red stress lines
export const boss = edit(P('fresh'), p => { withFace(p, 'deadpan'); p.pitch = -.05; });

// ---------------------------------------------------------------- shot 5: final notice
// the first frame of the shot: hands thrown up, on the way to his head
const lateStart = edit(P('late', true), p => {
    p.spine = [[100, 84], [97, 124], [101, 170]]; p.head = [100, 60]; p.bodyW = 1.05;
    Object.assign(arm(p, 'L'), {e: [42, 52], h: [36, 20], rot: -70}); Object.assign(arm(p, 'R'), {e: [158, 52], h: [164, 20], rot: -110});
    p.props[0].p = [-4, 36]; p.props[1].p = [204, 32];
    withFace(p, 'surprised');
});

// ---------------------------------------------------------------- shot 7: you stand, he stands
const reachMid = P('reachMid');
const reach = P('reach');
const reachHi = edit(clone(reach), p => {   // "Higher.": on the toes, arms closer to vertical
    p.spine = [[100, 64], [100, 108], [100, 155]]; p.head = [100, 40];
    Object.assign(arm(p, 'L'), {e: [73, 50], h: [62, 18]}); Object.assign(arm(p, 'R'), {e: [127, 50], h: [138, 18]});
});

// ---------------------------------------------------------------- shot 8 and 9
export const held = P('held', true);       // headphones, finger to his lips, the little sound marks
const neutral = P('neutral');

export const ACTS = {
    // shot 2 starts at beat 14. lean at beat 20 (3000 ms), slump at beat 25.5 (5750 ms), the sigh at the bottom after.
    mirror: {
        name: 'mirror', loop: false,
        keys: [
            {pose: fresh, hold: 3000, move: 420, ease: 'back', at: .5},
            {pose: lean, hold: 2330, move: 700, ease: 'back', at: .5},
            {pose: slump, hold: 1500, move: 900, ease: 'cubic'},
            {pose: slumpLow, hold: 2000, move: 0},
        ],
        motion: {breathe: {period: 2200, amp: 1.2}, blink: false,
            tracks: {squash: [[0, 0, 'linear'], [3000, 0, 'cubic'], [3180, .06, 'cubic'], [3360, -.02, 'cubic'], [3520, 0, 'linear'],
                              [5750, 0, 'cubic'], [5950, .11, 'cubic'], [6150, -.035, 'cubic'], [6330, .012, 'cubic'], [6480, 0, 'linear']]}},
    },
    // shot 3 starts at beat 32. He lands sitting on the card at beat 33 (500 ms), wags the finger while the card types,
    // the snooze press is at beat 41 (4500 ms).
    due: {
        name: 'due', loop: false,
        keys: [
            {pose: sitDue, hold: 1500, move: 160, ease: 'sine'},
            {pose: sitDueB, hold: 0, move: 160, ease: 'sine'},
            {pose: sitDueA, hold: 0, move: 160, ease: 'sine'},
            {pose: sitDueB, hold: 0, move: 160, ease: 'sine'},
            {pose: sitDue, hold: 1100, move: 160, ease: 'sine'},
            {pose: sitDueB, hold: 0, move: 160, ease: 'sine'},
            {pose: sitDueA, hold: 0, move: 160, ease: 'sine'},
            {pose: sitDueB, hold: 0, move: 160, ease: 'sine'},
            {pose: sitDue, hold: 620, move: 110, ease: 'back', at: .2},   // the face changes at 4520, just after the press
            {pose: sitShock, hold: 380, move: 420, ease: 'cubic', at: .5},
            {pose: sitSulk, hold: 1000, move: 0},
        ],
        motion: {breathe: {period: 1400, amp: .9}, blink: false,
            tracks: {squash: [[0, -.12, 'linear'], [500, -.12, 'outCubic'], [580, .12, 'cubic'], [720, -.04, 'cubic'], [860, .015, 'cubic'], [960, 0, 'linear'],
                              [4510, 0, 'outCubic'], [4570, -.06, 'cubic'], [4710, .025, 'cubic'], [4830, 0, 'linear']]}},
    },
    // shot 5 starts at beat 49 and lasts 2000 ms: he panics the whole way, shaking
    notice: {
        name: 'notice', loop: false,
        keys: [
            {pose: lateStart, hold: 0, move: 170, ease: 'back', at: .25},
            {pose: late, hold: 2000, move: 0},
        ],
        motion: {breathe: {period: 330, amp: 2.2}, blink: false,
            tracks: {
                squash: [[0, -.08, 'outCubic'], [170, .09, 'cubic'], [320, 0, 'linear'],
                         [500, .07, 'cubic'], [660, 0, 'linear'], [1000, .08, 'cubic'], [1160, 0, 'linear'], [1500, .09, 'cubic'], [1660, 0, 'linear']],
                sway: Array.from({length: 40}, (_, i) => [200 + i * 50, i % 2 ? -1.1 - i * .02 : 1.1 + i * .02, 'linear']),
            }},
    },
    // shot 7 starts at beat 58: both spring up on the first frame; "Higher." lands at about 1650 ms
    payoff: {
        name: 'payoff', loop: false,
        keys: [
            {pose: slump, hold: 0, move: 220, ease: 'in'},
            {pose: reachMid, hold: 0, move: 300, ease: 'back', at: .3},
            {pose: reach, hold: 1130, move: 260, ease: 'back', at: .5},
            {pose: reachHi, hold: 3500, move: 0},
        ],
        motion: {breathe: {period: 1800, amp: 1}, blink: false, wiggleHz: 7,
            tracks: {
                squash: [[0, .1, 'linear'], [180, .1, 'cubic'], [420, -.12, 'cubic'], [600, .04, 'cubic'], [760, -.01, 'cubic'], [880, 0, 'linear'],
                         [1650, 0, 'outCubic'], [1760, -.08, 'cubic'], [1960, -.04, 'linear']],
                wiggle: [[0, 0, 'linear'], [520, 0, 'cubic'], [700, 9, 'linear'], [1650, 9, 'cubic'], [1800, 4, 'linear'], [5000, 4, 'linear']],
            }},
    },
    // shot 9 starts at beat 82. He pops up at beat 82.5 (250 ms), waves after the name and the line are in
    // (beat 84.5, 1250 ms), and settles before the blinks.
    end: {
        name: 'end', loop: false,
        keys: [
            {pose: neutral, hold: 1250, move: 340, ease: 'outCubic', at: .3},
            {pose: waveAntic, hold: 40, move: 130, ease: 'sine'},
            {pose: waveMid, hold: 0, move: 240, ease: 'sine'},
            {pose: waveB, hold: 0, move: 240, ease: 'sine'},
            {pose: waveA, hold: 0, move: 240, ease: 'sine'},
            {pose: waveB, hold: 0, move: 180, ease: 'sine'},
            {pose: waveMid, hold: 260, move: 420, ease: 'cubic'},
            {pose: neutral, hold: 3000, move: 0},
        ],
        motion: {breathe: {period: 2200, amp: 1}, blink: false},
    },
};
