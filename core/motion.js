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

export const MOTION = {
    // A card arrives: fades in and slides into place. It must not overshoot: on GNOME one curve
    // drives the opacity too, and past 255 it wraps round and the card blinks out.
    // fromY: where it starts, negative is above its place (it hangs from the bar).
    cardIn: {ms: 260, ease: 'EASE_OUT_CUBIC', fromY: -16},
    pressureIn: {ms: 260, ease: 'EASE_OUT_CUBIC', fromY: 30},
    cardOut: {ms: 180, ease: 'EASE_IN_QUAD', toY: -10},

    takeoverIn: {ms: 450, ease: 'EASE_OUT_QUAD'},
    takeoverOut: {ms: 350, ease: 'EASE_IN_QUAD'},
    tease: {ms: 200, ease: 'EASE_OUT_QUAD'},

    // The posture reminder: one sway each way, standing a little taller, then still.
    // Each step is [degrees, height scale], reached in stepMs.
    wiggle: {stepMs: 170, ease: 'EASE_IN_OUT_SINE', steps: [[-8, 1.06], [6, 1.06], [0, 1]]},

    // Breathing, there and back. The knot breathes fast.
    breathe: {ms: 1600, ease: 'EASE_IN_OUT_SINE', scaleX: 1.02, scaleY: 0.975},
    breatheFast: {ms: 420, ease: 'EASE_IN_OUT_SINE', scaleX: 1.04, scaleY: 0.95},

    // The bar item pulses down to this opacity, there and back, when a break is near or late.
    pulse: {warn: 1200, late: 450, ease: 'EASE_IN_OUT_SINE', opacity: 150 / 255},
    // The pressure glow breathes the same way.
    glow: {ms: 900, ease: 'EASE_IN_OUT_SINE', opacity: 110 / 255},
    // The colour drains out of the windows at the pressure level (where the screen greys).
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
