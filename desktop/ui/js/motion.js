// The small loops that are not the panel's (that is panel.js, on core/moves.js): CSS variables for noodle.css, and
// the posture wiggle. All from core/motion.js.
import {CSS_EASE, MOTION, MOVES, wiggleMs} from '../core/motion.js';

const ms = v => `${v}ms`;

export function applyMotion(root = document.documentElement) {
    const M = MOTION;
    const vars = {
        // CSS keyframes run there and back in one cycle, so a cycle is twice the GNOME ease
        '--breathe-ms': ms(2 * M.breathe.ms), '--breathe-x': M.breathe.scaleX, '--breathe-y': M.breathe.scaleY,
        '--breathe-ease': CSS_EASE[M.breathe.ease],
        '--room-in-ms': ms(M.room.inMs), '--room-ms': ms(2 * M.room.ms), '--room-ease': CSS_EASE[M.room.ease], '--room-opacity': M.room.opacity,
        '--dock-ms': ms(M.dock.ms), '--tease-ms': ms(M.tease.ms),
        '--chip-ms': ms(MOVES.chip.ms), '--turn-ms': ms(MOVES.turn.lively.ms),
    };
    for (const [k, v] of Object.entries(vars))
        root.style.setProperty(k, String(v));
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The posture wiggle on an element that stands on its feet (transform-origin at the bottom).
export function wiggle(el) {
    if (still())
        return;
    const {stepMs, ease, steps} = MOTION.wiggle;
    const frames = [{transform: 'rotate(0deg) scaleY(1)', easing: CSS_EASE[ease]},
        ...steps.map(([deg, sy]) => ({transform: `rotate(${deg}deg) scaleY(${sy})`, easing: CSS_EASE[ease]}))];
    el.animate(frames, {duration: stepMs * steps.length});
}

export {wiggleMs};
