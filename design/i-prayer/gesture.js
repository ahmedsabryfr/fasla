/* The small wave: how Noodle says a prayer's name while the screen is shared. No card, no button, no sound.
   One file for the film, the mockup page and, later, the apps. Everything is a pure function of time:

     gesture(t)                  numbers: where the glove is, where he looks, how far the name is out
     gesture(t, {stills: true})  the same, with the picture held in steps, as the GNOME extension would swap it
     gesture(t, {reduced: true}) no wave: the name and time are simply there
     waveItem({...})             the bar item's markup, empty of drawings
     drawWave(el, t, opts)       draws the item at time t; the same t always gives the same picture

   The glove comes up in the place where the break countdown was, and the name then takes that same place, so the item
   changes width once. The icon is 24 units high; the glove is the rig's own `wave` hand, palm out. */
import * as N from '../../core/noodle/index.js';

export const DUR = 2.8;                    // seconds, from the first glance to the settled name
export const SETTLED = DUR;                // draw at this time for "the name stays"
const LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const io = k => .5 - Math.cos(Math.PI * clamp(k)) / 2;
const out = k => 1 - (1 - clamp(k)) ** 3;
const span = (t, a, b) => (t - a) / (b - a);

const UP = [.2, .55], WAVE = [.5, 1.7], DOWN = [1.7, 2.05], NAME = [1.8, 2.4], BACK = [2.25, 2.6];
const WAVES = 3, SWING = 17;               // three short waves, 17 degrees each way

/* GNOME: the shell should not redraw a limb on every frame, but it can swap finished pictures. Four pictures, drawn
   once: rest, half (glove half up), out and in (the two ends of a wave). Nine swaps, 0.2 s apart. The name's slide is an
   ordinary shell animation of a label, so it stays smooth. */
export const STEP = .2;
export const STILLS = ['rest', 'half', 'out', 'in', 'out', 'in', 'out', 'in', 'half', 'rest'];
const PICTURES = {rest: {rise: 0, rot: 0, look: 0}, half: {rise: .55, rot: 0, look: 1}, out: {rise: 1, rot: SWING, look: 1}, in: {rise: 1, rot: -SWING, look: 1}};

export function gesture(t, {reduced = false, stills = false} = {}) {
  if (reduced) return {rise: 0, rot: 0, look: 0, brk: 0, name: 1};
  const env = io(span(t, WAVE[0], WAVE[0] + .15)) * (1 - io(span(t, WAVE[1] - .15, WAVE[1])));
  const hand = stills ? PICTURES[STILLS[clamp(Math.floor(t / STEP + 1e-6), 0, STILLS.length - 1)]] : {
    rise: out(span(t, ...UP)) * (1 - io(span(t, ...DOWN))),
    rot: SWING * env * Math.sin(2 * Math.PI * WAVES * clamp(span(t, ...WAVE))),
    look: io(span(t, 0, .3)) * (1 - io(span(t, ...BACK))),
  };
  return {...hand, brk: 1 - io(span(t, 0, .22)), name: io(span(t, ...NAME))};
}

// ---------------------------------------------------------------- the picture
const inner = svg => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const ICON_W = 43;                         // 24 for the head, 19 for the glove
/* rise 0..1, rot in degrees, look 0..1 (glance toward the glove), side 1 (glove on the right) or -1 (Arabic) */
export function waveSvg({rise, rot, look}, {side = 1, idp = 'w'} = {}) {
  const head = inner(N.renderTray({expr: {expr: 'neutral', bw: 0, smile: 1.2, gaze: [9 * look * side, -2 * look]}, phones: true}, LOOK, {idp: idp + 'h_'}));
  const glove = rise < .01 ? '' : `<g clip-path="url(#${idp}c)"><g transform="translate(32.5 ${(17.5 + 23 * (1 - rise)).toFixed(2)}) rotate(${rot.toFixed(2)}) scale(.42)">` +
    inner(N.renderHand({hand: 'wave', view: 'palm'}, {rot: -90, lod: 'small', idp: idp + 'g_'})) + '</g></g>';
  const x0 = side > 0 ? 0 : 24 - ICON_W;
  const hand = side > 0 ? glove : `<g transform="translate(24 0) scale(-1 1)">${glove}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 0 ${ICON_W} 24" aria-hidden="true"><defs><clipPath id="${idp}c"><rect x="21" y="0" width="${ICON_W - 21}" height="24"/></clipPath></defs>${hand}${head}</svg>`;
}

// ---------------------------------------------------------------- the bar item
let uid = 0;
/* brk: the countdown it replaces. icon: the prayer's small icon, as markup. h: icon size in px. */
export function waveItem({name, time, icon = '', brk = '38m', h = 20, dir = 'ltr'}) {
  return `<span class="wv" dir="${dir}" data-h="${h}" role="img" aria-label="${name} ${time}" style="--wh:${h}px"><span class="wv-n"></span>` +
    `<span class="wv-t"><span class="wv-b">${brk}</span><span class="wv-p">${icon}<span>${name} ${time}</span></span></span></span>`;
}
export function drawWave(root, t, opts = {}) {
  const el = root.classList.contains('wv') ? root : root.querySelector('.wv');
  if (!el) return null;
  const g = gesture(t, opts), side = el.dir === 'rtl' ? -1 : 1;
  const [n, box] = el.children, [brk, name] = box.children;
  const idp = el._wv || (el._wv = `wv${uid++}`);
  const key = [g.rise.toFixed(3), g.rot.toFixed(2), g.look.toFixed(3), side].join('|');
  if (el._pic !== key) { el._pic = key; n.innerHTML = waveSvg(g, {side, idp}); }
  brk.style.opacity = g.brk.toFixed(3);
  name.style.opacity = g.name.toFixed(3);
  name.style.transform = `translateX(${(-10 * side * (1 - g.name)).toFixed(2)}px)`;
  const a = brk.offsetWidth, b = name.offsetWidth;
  box.style.width = (a + (b - a) * g.name).toFixed(2) + 'px';
  return g;
}
