/* Drawing helpers for the film. Everything here is a pure function of the numbers passed in: no timers, no state that
   depends on what was drawn before (the _key fields only skip work when the same drawing is asked for again).
   The stage is 640 x 360 units and is scaled to fit the screen. */
import * as N from '../../../core/noodle/index.js';
import {LOOK} from '../prayer-figs.js';
import {PRAYER_POSES, PRAYER_TRAY} from '../prayer-poses.js';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const EASE = {
  lin: k => k,
  out: k => 1 - (1 - k) ** 3,
  io: k => .5 - Math.cos(Math.PI * k) / 2,
  back: k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2,
};
export const pad = n => String(n).padStart(2, '0');
// 14.65 -> "14:39"
export const hhmm = h => { const m = Math.floor(h * 60 + 1e-6); return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; };
// piecewise: [[time, value], ...]; eased between the points, flat outside
export function track(t, pts, ease = EASE.io) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) {
    const [a, x] = pts[i - 1], [b, y] = pts[i];
    return x + (y - x) * ease((t - a) / (b - a));
  }
  return pts[pts.length - 1][1];
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, k) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], k))).join(',')})`; };

// position, scale, turn and opacity of an element, from its place in the stylesheet
export function set(el, {x = 0, y = 0, s = 1, r = 0, o = 1} = {}) {
  el.style.opacity = o.toFixed(3);
  el.style.visibility = o < .004 ? 'hidden' : 'visible';
  el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(4)})`;
}
export const text = (el, s) => { if (el.textContent !== s) el.textContent = s; };

// ---------------------------------------------------------------- Noodle at a time
const pose = n => PRAYER_POSES[n] || N.POSES[n];
const BOX = {soon: '12 -14 148 260', still: '40 -14 120 260', wait: '45 -14 110 260', back: '45 -14 130 260', lantern: '36 -14 150 260'};
const cache = new Map();
function cached(key, make) {
  let v = cache.get(key);
  if (v === undefined) { v = make(); if (cache.size > 500) cache.clear(); cache.set(key, v); }
  return v;
}
/* noodle(el, t, {pose, from, k}): the figure in el at film time t, k of the way from one pose to the other. He breathes
   and blinks on the film's clock, so the same t always gives the same drawing. */
export function noodle(el, t, {pose: to = el.dataset.pose || 'still', from, k = 1} = {}) {
  const q = from ? Math.round(clamp(k) * 24) / 24 : 1;
  const blink = (t + el._n * 1.37) % 4.9 < .14 && (q === 0 || q === 1) ? 1 : 0;
  const flip = el.dataset.side === 'R', h = +el.dataset.h || 120;
  const key = [q === 1 ? '' : from, q === 0 ? '' : to, q, blink, flip, h <= 120, el._n].join('|');
  if (el._key !== key) {
    el._key = key;
    el.innerHTML = cached(key, () => {
      const p = q === 1 ? pose(to) : q === 0 ? pose(from) : N.tween(pose(from), pose(to), q);
      let svg = N.render(p, LOOK, {idp: `f${el._n}_`, viewBox: el.dataset.vb || BOX[to] || '20 -14 160 260', blink, ...(h <= 120 ? {lod: 'small'} : {})});
      if (flip) {
        const [vx, , vw] = (el.dataset.vb || BOX[to] || '20 -14 160 260').split(' ').map(Number);
        svg = svg.replace(/(<svg[^>]*>)([\s\S]*)(<\/svg>)\s*$/, (m, a, b, c) => `${a}<g transform="translate(${2 * vx + vw} 0) scale(-1 1)">${b}</g>${c}`);
      }
      return svg;
    });
    el.style.height = h + 'px';
  }
  const b = .5 - .5 * Math.cos(2 * Math.PI * t / 6.8), s = el.firstElementChild;
  if (s) { s.style.transformOrigin = '50% 97%'; s.style.transform = `scale(${(1 + .009 * b).toFixed(4)},${(1 - .014 * b).toFixed(4)})`; }
}
export function tray(el) {
  if (el._key) return;
  el._key = 'tray';
  const n = el.dataset.pose || 'fresh', st = PRAYER_TRAY[n];
  el.innerHTML = N.renderTray(st ? st.dots : n, LOOK, {idp: `f${el._n}_`});
  el.style.height = (el.dataset.h || 20) + 'px';
}
let n = 0;
export function adoptFigures(root) {
  return [...root.querySelectorAll('.fig')].map(el => { el._n = ++n; el._key = ''; el.innerHTML = ''; if (el.dataset.kind === 'tray') tray(el); return el; });
}

export const icon = (id, cls = 'pi', style = '') => `<svg class="${cls}" style="${style}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
export const fig = (p, h, k, extra = '') => `<span class="fig" data-pose="${p}" data-h="${h}" ${k ? `data-k="${k}"` : ''} ${extra}></span>`;
