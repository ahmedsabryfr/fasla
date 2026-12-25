// How things move, once for every platform. The values are the GNOME extension's, which were
// tuned on the real desktop. GNOME reads them in extension/lib/ (an ease is a Clutter.AnimationMode
// name); the desktop UI turns them into CSS variables and Web Animations (desktop/ui/js/motion.js).
//
// Times are milliseconds. An ease that says autoReverse runs there and back, and repeats.

// The CSS curve for each Clutter mode used here.
export const CSS_EASE = {
    LINEAR: 'linear',
    EASE_OUT_CUBIC: 'cubic-bezier(0.33, 1, 0.68, 1)',
    EASE_IN_QUAD: 'cubic-bezier(0.11, 0, 0.5, 0)',
    EASE_OUT_QUAD: 'cubic-bezier(0.5, 1, 0.89, 1)',
    EASE_IN_OUT_QUAD: 'cubic-bezier(0.45, 0, 0.55, 1)',
    EASE_IN_OUT_SINE: 'cubic-bezier(0.37, 0, 0.63, 1)',
};

// The seven moves of the one panel, in two gears: lively (breaks) and calm (eyes, updates: slower, no bounce, no
// flip). ease is a name in core/moves.js EASE, which turns these into frames for both apps.
//   Peek  a look out of the bar before anything moves; a calm panel only tints the chip
//   Pour  the chip opens and he flips out and lands
//   Hold  still, but for a breath and one draining line
//   Grow  the same panel, bigger. Never a second popup
//   Turn  new words slide in, the panel stays
//   Open  the panel becomes the screen. Breaks only
//   Tuck  back into the chip, so you know where he went
export const MOVES = {
    peek: {lively: {ms: 260, ease: 'back'}, calm: {ms: 700, ease: 'sine'}},
    pour: {lively: {ms: 420, delay: 400, ease: 'back'}, calm: {ms: 900, delay: 0, ease: 'sine'}},
    grow: {lively: {ms: 620, ease: 'inOut'}, calm: {ms: 1100, ease: 'sine'}},
    turn: {lively: {ms: 240}, calm: {ms: 500}},
    open: {ms: 700, ease: 'inOut'},
    shut: {ms: 480, ease: 'inOut'},  // Open, backwards: the screen goes back into the chip
    tuck: {lively: {ms: 330, delay: 110}, calm: {ms: 700, delay: 220}},
    flipMs: 500,       // he looks this long, then flips
    landMs: 860,       // and lands
    peekHoldMs: 1500,  // the heads-up: how long he looks before he goes back up
    menu: {ms: 300},   // the menu opens fast: a thing done often should not perform
    chip: {ms: 260, calmMs: 700}, // the chip changes colour and width
    reducedMs: 150,    // with reduced motion a panel fades, and nothing else moves
};

export const MOTION = {
    // The buttons on the break screen come with the mouse and go when it rests.
    dock: {ms: 200, ease: 'EASE_OUT_QUAD', restMs: 2500},
    tease: {ms: 200, ease: 'EASE_OUT_QUAD'},

    // The posture reminder: one sway each way, standing a little taller, then still.
    // Each step is [degrees, height scale], reached in stepMs.
    wiggle: {stepMs: 170, ease: 'EASE_IN_OUT_SINE', steps: [[-8, 1.06], [6, 1.06], [0, 1]]},

    // Breathing, there and back. The knot breathes fast.
    breathe: {ms: 1600, ease: 'EASE_IN_OUT_SINE', scaleX: 1.02, scaleY: 0.975},
    breatheFast: {ms: 420, ease: 'EASE_IN_OUT_SINE', scaleX: 1.04, scaleY: 0.95},

    // At the last call the room dims, and its warm edges breathe: there and back.
    room: {inMs: 900, ms: 1700, ease: 'EASE_IN_OUT_SINE', opacity: 0.5},
    // The colour drains out of the windows at the last call, for people who turned that on.
    drain: {ms: 6000, ease: 'EASE_IN_OUT_QUAD', factor: 0.92},

    // A blink every few seconds, eyes shut this long.
    blink: {everyMs: 3200, jitterMs: 2600, shutMs: 130},
};

// The whole wiggle, start to still.
export const wiggleMs = () => MOTION.wiggle.stepMs * MOTION.wiggle.steps.length;

// The wiggle's angle at t (0..1), straight lines between the steps. For a platform that draws frames.
export function wiggleAngle(t) {
    const pts = [[0, 0], ...MOTION.wiggle.steps.map(([deg], i) => [(i + 1) / MOTION.wiggle.steps.length, deg])];
    const k = pts.findIndex(([at]) => at >= t);
    if (k <= 0)
        return 0;
    const [[t0, a0], [t1, a1]] = [pts[k - 1], pts[k]];
    return a0 + (a1 - a0) * (t - t0) / (t1 - t0);
}
