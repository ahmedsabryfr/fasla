// The one panel and its seven moves (Peek, Pour, Hold, Grow, Turn, Open, Tuck) as pure functions of time.
//
// GNOME (extension/lib/panel.js) and the desktop (desktop/ui/js/panel.js) call these on every frame of a move and
// set what comes back, so both move the same way. Times are milliseconds since the move began; the lengths are in
// core/motion.js MOVES. No drawing and no clock here.
//
// Geometry: a panel hangs from Noodle's home. home 'bar' (GNOME's top bar, the Mac's menu bar): it pours down from
// an edge above it and he drops in head first. home 'pill' (Windows): the edge is below it, it rises, and he climbs
// up from behind it. `edge` is the y of that edge, and he is always placed by the line under his feet.
import {MOVES} from './motion.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;

// "back" goes about 5% past and comes home. Only for sizes and places, never for opacity: on GNOME an opacity past
// 255 wraps round and the actor blinks out.
export const EASE = {
    linear: u => u,
    out: u => 1 - (1 - u) ** 3,
    in: u => u * u,
    inOut: u => u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2,
    sine: u => (1 - Math.cos(Math.PI * u)) / 2,
    back: u => 1 + 2.1 * (u - 1) ** 3 + 1.1 * (u - 1) ** 2,
};

// How far t is through a..b, eased, 0 to 1.
export const at = (t, a, b, ease = 'out') => EASE[ease](clamp((t - a) / (b - a)));

const gear = calm => calm ? 'calm' : 'lively';

// ---- the panel

// Coming in. size: 0 closed to 1 open (goes past 1 in the lively gear), words: their opacity, light: the floor
// light and the edge.
export function pour(t, {calm = false, reduced = false} = {}) {
    if (reduced) {
        const k = at(t, 0, MOVES.reducedMs);
        return {size: 1, opacity: k, words: 1, light: 1, done: k >= 1};
    }
    const m = MOVES.pour[gear(calm)];
    const size = at(t, m.delay, m.delay + m.ms, m.ease);
    return {
        size, opacity: size > .01 ? 1 : 0,
        words: calm ? at(t, 650, 1100, 'sine') : at(t, 480, 700),
        light: calm ? at(t, 500, 1900, 'sine') : at(t, MOVES.landMs - 60, MOVES.landMs + 160),
        done: t >= pourMs({calm}),
    };
}
export const pourMs = ({calm = false, reduced = false} = {}) => reduced ? MOVES.reducedMs : calm ? 1900 : MOVES.landMs + 420;

// Going home.
export function tuck(t, {calm = false, reduced = false} = {}) {
    if (reduced) {
        const k = 1 - at(t, 0, MOVES.reducedMs);
        return {size: 1, opacity: k, words: 1, light: 1, done: k <= 0};
    }
    const m = MOVES.tuck[gear(calm)];
    const size = 1 - at(t, m.delay, m.ms, 'in');
    return {size, opacity: size > .01 ? 1 : 0, words: 1 - at(t, 0, 120), light: size, done: t >= m.ms};
}
export const tuckMs = ({calm = false, reduced = false} = {}) => reduced ? MOVES.reducedMs : MOVES.tuck[gear(calm)].ms;

// The same panel at another size (Grow) or with other words (Turn). k moves the shape, out and in are the old and
// the new words.
export function grow(t, {calm = false, reduced = false} = {}) {
    const ms = reduced ? MOVES.reducedMs : MOVES.grow[gear(calm)].ms;
    const k = reduced ? 1 : at(t, 0, ms, MOVES.grow[gear(calm)].ease);
    return {k, out: 1 - at(t, 0, Math.min(130, ms)), in: reduced ? at(t, 0, ms) : at(t, ms * .68, ms * 1.06), done: t >= ms * 1.06};
}
export function turn(t, {calm = false, reduced = false} = {}) {
    const ms = reduced ? MOVES.reducedMs : MOVES.turn[gear(calm)].ms;
    const out = 1 - at(t, 0, ms * .5), inn = at(t, ms * .4, ms);
    // the words slide 24 px: the old ones to the left, the new ones in from the right
    return {k: 1, out, in: inn, outX: reduced ? 0 : -24 * (1 - out), inX: reduced ? 0 : 24 * (1 - inn), done: t >= ms};
}

// The panel becomes the break, and goes back into the bar after it.
export const open = t => at(t, 0, MOVES.open.ms, MOVES.open.ease);
export const shut = t => 1 - at(t, 0, MOVES.shut.ms, MOVES.shut.ease);

export const mixRect = (a, b, k) => ({x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k), r: mix(a.r ?? 0, b.r ?? 0, k)});

// The closed panel: a sliver inside the edge, behind the chip.
export const closedRect = ({nx, edge, home = 'bar'}) => ({x: nx - 29, y: home === 'pill' ? edge : edge - 10, w: 58, h: 10, r: 8});

// ---- Noodle
//
// A frame of him: {x, y (under his feet), h (the height of his 260 unit figure), rot (degrees about his middle),
// sx, sy (squash about his feet), opacity, act: 'hang' | 'fly' | 'stand', k (how far the flip is)}.
// He is a still picture on GNOME: 'hang' shows the hanging one, 'fly' and 'stand' the panel's own.

const HANG = 58;       // how much of him shows below the bar when he hangs from it
const still = (o = {}) => ({rot: 0, sx: 1, sy: 1, opacity: 1, act: 'stand', k: 1, ...o});

// where he waits half out of his home: head down from the bar, or head and shoulders over the pill
const waiting = ({edge, h, home}, k) => home === 'pill' ? edge + h - h * .4 * k : edge - 6 + (HANG + 6) * k;
const lean = home => home === 'pill' ? 0 : 180;

// Peek and Pour. g: {x, floor, h, edge, home}
export function arrive(t, g, {calm = false, reduced = false} = {}) {
    const {x, floor, h, home = 'bar'} = g;
    if (reduced)
        return still({x, y: floor, h, opacity: at(t, 0, MOVES.reducedMs)});
    if (calm)
        return still({x, y: floor, h, opacity: at(t, 200, 1100, 'sine')});
    const {flipMs, landMs} = MOVES;
    if (t < flipMs)
        return still({x, y: waiting({...g, home}, at(t, 0, MOVES.peek.lively.ms, 'back')), h, rot: lean(home), act: 'hang', k: 0});
    if (t < landMs) {
        const k = clamp((t - flipMs) / (landMs - flipMs));
        const y = mix(waiting({...g, home}, 1), floor, EASE.in(k));
        return still({x, y: home === 'pill' ? y - Math.sin(k * Math.PI) * 26 : y, h, rot: home === 'pill' ? 0 : 180 + 180 * EASE.sine(k), act: k > .5 ? 'fly' : 'hang', k});
    }
    const v = t - landMs, q = Math.exp(-v / 95) * Math.cos(v / 52);
    return still({x, y: floor, h, sy: 1 - .16 * q, sx: 1 + .1 * q});
}

// He was already hanging there: the flip only.
export const drop = (t, g, o) => arrive(t + (o?.calm || o?.reduced ? 0 : MOVES.flipMs - 20), g, o);

// Tuck: a small dip, then home, shrinking.
export function leave(t, g, {calm = false, reduced = false} = {}) {
    const {x, floor, h, edge, home = 'bar', tox = x} = g;
    if (reduced || calm)
        return still({x, y: floor, h, opacity: 1 - at(t, 0, reduced ? MOVES.reducedMs : 420, 'sine')});
    if (t < 90) {
        const k = at(t, 0, 90);
        return still({x, y: floor, h, sy: 1 - .1 * k, sx: 1 + .06 * k});
    }
    const k = at(t, 90, 300, 'in');
    const small = h * (1 - .72 * k);
    return still({x: mix(x, tox, k), y: mix(floor, home === 'pill' ? edge + small : edge - 4, k), h: small, sy: 1 + .12 * (1 - k), opacity: t >= 300 ? 0 : 1});
}

// The heads-up: out for a look, and home again. And the wait after an ignored card, swaying a little.
export function peek(t, g, {stay = false, reduced = false} = {}) {
    const {x, h, edge, home = 'bar'} = g;
    const inn = reduced ? 1 : at(t, 0, MOVES.peek.lively.ms, 'back');
    const away = stay ? 0 : at(t, MOVES.peekHoldMs, MOVES.peekHoldMs + 180, 'in');
    const y = mix(waiting({...g, home}, inn), home === 'pill' ? edge + h : edge - 8, away);
    const sway = stay && !reduced ? Math.sin(t / 900) * 4 : 0;
    return still({x, y, h, rot: lean(home) + sway, act: 'hang', k: 0, opacity: away >= 1 ? 0 : 1, done: !stay && away >= 1});
}
// Leaving the wait (you stood up, or a call came).
export const unpeek = (t, g, o) => peek(t + MOVES.peekHoldMs, g, {...o, stay: false});

// Grow and Open: he goes along with the panel, off the ground on the way.
export function glide(k, from, to, lift = 30) {
    return still({x: mix(from.x, to.x, k), y: mix(from.floor, to.floor, k) - Math.sin(clamp(k) * Math.PI) * lift, h: mix(from.h, to.h, k), k, act: 'fly'});
}

// The chip takes him back: a bounce, [scale x, scale y].
export function bounce(t) {
    if (t < 0 || t > 900)
        return [1, 1];
    const k = Math.exp(-t / 160) * Math.cos(t / 60);
    return [1 + k * .1, 1 - k * .12];
}
