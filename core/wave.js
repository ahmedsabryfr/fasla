// The small wave: how he says a prayer's name while the screen is shared. No card, no button, no sound. His glove comes
// up next to his head in the bar, waves three times, and the name and time take its place and stay.
//
//   gesture(t)       where the glove is and where he looks, t in seconds, for a platform that draws frames
//   STILLS, STEP     the same as finished pictures, for one that swaps them (GNOME, the Mac menu bar)
//   waveSvg(g, look) the picture: WAVE_W x 24, his head on the left as in drawTray()
import * as Rig from './noodle/index.js';
import {drawTray, rigLook} from './cast.js';

export const DUR = 2.8;
export const NAME_AT = 1.8;     // the name comes in from here
export const WAVE_W = 43;       // 24 for the head, 19 for the glove
export const STEP = .2;
export const STILLS = Object.freeze(['rest', 'half', 'out', 'in', 'out', 'in', 'out', 'in', 'half', 'rest']);

const SWING = 17, WAVES = 3;    // three short waves, 17 degrees each way
const UP = [.2, .55], WAVE = [.5, 1.7], DOWN = [1.7, 2.05], BACK = [2.25, 2.6];
export const PICTURES = Object.freeze({
    rest: {rise: 0, rot: 0, look: 0}, half: {rise: .55, rot: 0, look: 1},
    out: {rise: 1, rot: SWING, look: 1}, in: {rise: 1, rot: -SWING, look: 1},
});

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const io = k => .5 - Math.cos(Math.PI * clamp(k)) / 2;
const out = k => 1 - (1 - clamp(k)) ** 3;
const span = (t, a, b) => (t - a) / (b - a);

export function gesture(t) {
    const env = io(span(t, WAVE[0], WAVE[0] + .15)) * (1 - io(span(t, WAVE[1] - .15, WAVE[1])));
    return {
        rise: out(span(t, ...UP)) * (1 - io(span(t, ...DOWN))),
        rot: SWING * env * Math.sin(2 * Math.PI * WAVES * clamp(span(t, ...WAVE))),
        look: io(span(t, 0, .3)) * (1 - io(span(t, ...BACK))),
    };
}

const inner = svg => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
export function waveSvg({rise, rot, look: glance}, look) {
    const face = {expr: {expr: 'neutral', bw: 0, smile: 1.2, gaze: [9 * glance, -2 * glance]}, phones: true};
    // the big eyes have no glance of this kind: there he looks as he does while a prayer waits
    const L = rigLook(look);
    // looking aside, her lash would lie across the eye; under the headphones nothing else tells them apart
    if (glance > .2)
        L.who = 'noodle';
    const head = inner(L.face === 'eyes' ? drawTray('pray-wait', look, {idp: 'wh_'}) : Rig.renderTray(face, L, {idp: 'wh_'}));
    const glove = rise < .01 ? '' : `<g clip-path="url(#wc)"><g transform="translate(32.5 ${(17.5 + 23 * (1 - rise)).toFixed(2)}) rotate(${rot.toFixed(2)}) scale(.42)">` +
        `${inner(Rig.renderHand({hand: 'wave', view: 'palm'}, {rot: -90, lod: 'small', idp: 'wg_'}))}</g></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${WAVE_W} 24"><defs><clipPath id="wc"><rect x="21" y="0" width="${WAVE_W - 21}" height="24"/></clipPath></defs>${glove}${head}</svg>`;
}
