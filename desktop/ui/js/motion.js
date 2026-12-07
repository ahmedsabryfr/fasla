// How things move, from core/motion.js (the GNOME values): CSS variables for the steady loops in
// noodle.css (breathing, pulsing, the glow, the takeover fade, the Esc fill), and Web Animations
// for the one-offs (a card arriving, the posture wiggle).
import {CSS_EASE, MOTION, wiggleMs} from '../core/motion.js';
import {TIMES} from '../core/surfaces.js';
import {os} from './bridge.js';

const ms = v => `${v}ms`;

export function applyMotion(root = document.documentElement) {
    const M = MOTION;
    const vars = {
        // CSS keyframes run there and back in one cycle, so a cycle is twice the GNOME ease
        '--breathe-ms': ms(2 * M.breathe.ms), '--breathe-x': M.breathe.scaleX, '--breathe-y': M.breathe.scaleY,
        '--breathe-fast-ms': ms(2 * M.breatheFast.ms), '--breathe-fast-x': M.breatheFast.scaleX, '--breathe-fast-y': M.breatheFast.scaleY,
        '--breathe-ease': CSS_EASE[M.breathe.ease],
        '--pulse-warn-ms': ms(2 * M.pulse.warn), '--pulse-late-ms': ms(2 * M.pulse.late), '--pulse-opacity': M.pulse.opacity.toFixed(3),
        '--pulse-ease': CSS_EASE[M.pulse.ease],
        '--glow-ms': ms(2 * M.glow.ms), '--glow-opacity': M.glow.opacity.toFixed(3), '--glow-ease': CSS_EASE[M.glow.ease],
        '--take-in-ms': ms(M.takeoverIn.ms), '--take-in-ease': CSS_EASE[M.takeoverIn.ease],
        '--tease-ms': ms(M.tease.ms),
        '--esc-ms': ms(TIMES.escHoldMs),
    };
    for (const [k, v] of Object.entries(vars))
        root.style.setProperty(k, String(v));
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// A card arrives. Under the menu bar (macOS) it drops down from above, as on GNOME; over the
// Windows pill it rises from below instead. The pressure card rises everywhere.
export function dropIn(el, kind = 'card') {
    if (still())
        return;
    const m = kind === 'pressure' ? MOTION.pressureIn : MOTION.cardIn;
    const y = kind === 'pressure' || os === 'mac' ? m.fromY : -m.fromY;
    el.animate([{opacity: 0, transform: `translateY(${y}px)`}, {opacity: 1, transform: 'none'}],
        {duration: m.ms, easing: CSS_EASE[m.ease]});
}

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
