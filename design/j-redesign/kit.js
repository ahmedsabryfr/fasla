/* The drawing and playing kit for the redesign proposal. Nothing here changes the app.

   Every mock is a Scene: a small fake screen whose whole picture is a function of one number, the time in ms.
   A Player owns that number (play, pause, replay, a scrubber, named stops) for one scene or several in step, so
   dragging works in both directions.

   Noodle is the real rig (../f-character-25d/noodle/), moving by the animation proposal's motion layer. */
import * as N from '../f-character-25d/noodle/index.js';
import {compile, frameAt, durationOf} from '../g-animation/motion.js';
import {ALL_ANIMS} from '../h-integration/takeover-anims.js';
import {PRAYER_POSES, PRAYER_TRAY} from '../i-prayer/prayer-poses.js';

export {N};
export const BAR = 30;
export const C = {pasta: '#ffc95c', mint: '#7ef0c4', sky: '#8fd6ff', tomato: '#ff6f61', lilac: '#c3b8ff', ink: '#fff2e0',
  muted: '#d4b3bf', plum: '#43243b', deep: '#2a1524', bar: '#0b0709'};
export const LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------- numbers
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const EZ = {
  lin: u => u,
  out: u => 1 - Math.pow(1 - u, 3),
  in: u => u * u * u,
  inq: u => u * u,
  io: u => (u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  sine: u => (1 - Math.cos(Math.PI * u)) / 2,
  back: u => 1 + 2.1 * Math.pow(u - 1, 3) + 1.1 * Math.pow(u - 1, 2), // about 5% past, then home
};
// how far t is through a..b, eased
export const at = (t, a, b, e = 'out') => EZ[e](clamp((t - a) / (b - a)));
// in at a, out at b
export const span = (t, a, b, i = 220, o = 160) => at(t, a, a + i) * (1 - at(t, b, b + o, 'inq'));
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mixc = (a, b, k) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(mix(v, B[i], k))).join(',')})`; };
export const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`;

export function h(html) { const d = document.createElement('template'); d.innerHTML = html.trim(); return d.content.firstElementChild; }
export const show = (el, o, tf = '') => { el.style.opacity = o.toFixed(3); el.style.transform = tf; el.style.visibility = o < .004 ? 'hidden' : 'visible'; };

// ---------------------------------------------------------------- Noodle
let uid = 0;
const compiled = {}, cache = new Map();
// While playing, at most one new drawing per frame; a figure over that keeps its last picture for a frame.
// Dragging, stops and pausing always draw the exact picture.
let budget = Infinity;
const comp = n => compiled[n] || (compiled[n] = (() => { const c = compile(ALL_ANIMS[n]); return {c, L: durationOf(c)}; })());
const poseOf = n => PRAYER_POSES[n] || N.POSES[n];
const VB = '-20 -60 240 306';

export class Fig {
  // look: an object merged over the default look
  constructor(sc, look = null) {
    this.el = h('<div class="nd" role="img" aria-label="Noodle"><i class="nd-sh"></i><div class="nd-b"></div></div>');
    this.b = this.el.lastElementChild; this.sh = this.el.firstElementChild; this.key = ''; this.look = look;
    (sc.el || sc).append(this.el);
  }
  /* x, y: the middle and the lowest point of his standing height, in scene px. h: px for the rig's 260 unit figure.
     rot turns him about his middle, so 180 hangs him head down with the top of his head at y.
     pose [+ from, k] or anim + ms. sx, sy: squash about the feet. sh: the ground shadow, 0..1. */
  set({x, y, h: H, rot = 0, sx = 1, sy = 1, op = 1, sh = 1, pose = 'neutral', from, k = 1, anim, ms = 0, expr, blink = 0, z = 20, flip}) {
    const e = this.el;
    if (op < .004 || H < 2) { e.style.visibility = 'hidden'; return; }
    const s = H / 260;
    e.style.visibility = 'visible'; e.style.opacity = op.toFixed(3); e.style.zIndex = z;
    e.style.width = 240 * s + 'px'; e.style.height = 306 * s + 'px';
    e.style.transform = `translate(${(x - 120 * s).toFixed(2)}px, ${(y - 300 * s).toFixed(2)}px)`;
    const small = H <= 170;
    let body = null, key;
    const L = {...LOOK, ...(this.look || {})}, lk = L.face + L.top + L.outfit + (L.skin || '') + L.hat;
    if (anim) { const c = comp(anim), f = Math.floor((ms % c.L) / (small ? 80 : 40)) * (small ? 2 : 1); key = `${anim}|${f}`; body = {c, f}; }
    else { { const n = small ? 8 : 14; k = Math.round(clamp(k) * n) / n; } if (from && k < 1) key = `${from}>${pose}|${k}`; else key = pose; }
    key += `|${expr || ''}|${blink ? 1 : 0}|${small ? 's' : ''}|${flip ? 'R' : ''}|${lk}`;
    let hit = cache.get(key);
    if (!hit && budget < 1 && this.key) { key = this.key; hit = this.hit; }
    if (!hit) {
      budget--;
      let P, opts = {}, b = null;
      if (anim) { const f = frameAt(body.c.c, body.f * 40, {face: L.face}); P = f.pose; opts = f.opts; b = f.body; }
      else P = from && k < 1 ? N.tween(poseOf(from), poseOf(pose), k) : poseOf(pose);
      opts = {...opts, noGround: true, viewBox: VB, idp: 'QQZ_'};
      if (expr) opts.expr = expr;
      if (blink) opts.blink = 1;
      if (flip) opts.side = 'R';
      if (small) opts.lod = 'small';
      hit = {svg: N.render(P, L, opts).replace(/(<svg[^>]*?) (width|height)="[^"]*"/g, '$1').replace(/(<svg[^>]*?) (width|height)="[^"]*"/g, '$1'), b};
      if (cache.size > 700) cache.clear();
      cache.set(key, hit);
    }
    if (this.key !== key) { this.key = key; this.b.innerHTML = hit.svg.replaceAll('QQZ_', 'j' + (uid++ % 99999) + '_'); }
    this.hit = hit;
    const b = hit.b || {tx: 0, ty: 0, rot: 0, sx: 1, sy: 1};
    // about the middle for rot, about the feet for the squash
    this.b.style.transform = `translate(${b.tx * s}px, ${b.ty * s}px) translateY(${185 * s}px) rotate(${rot}deg) translateY(${-185 * s}px) translateY(${300 * s}px) rotate(${b.rot}deg) scale(${sx * b.sx}, ${sy * b.sy}) translateY(${-300 * s}px)`;
    const up = Math.abs(((rot % 360) + 540) % 360 - 180) < 20 ? 1 : 0;
    this.sh.style.opacity = (sh * up).toFixed(2);
  }
  hide() { this.el.style.visibility = 'hidden'; }
}
// a light idle for a held pose: a breath and a blink, from the time alone
export const idle = (t, amp = 1, every = 1800) => ({sy: 1 + Math.sin(t / every * Math.PI * 2) * .009 * amp, blink: t % 3300 > 3170 ? 1 : 0});

const heads = new Map();
export function head(state, look = LOOK) {
  const L = {...LOOK, ...look}, k = state + L.face + (L.skin || '');
  if (!heads.has(k)) { const p = PRAYER_TRAY[state]; heads.set(k, N.renderTray(p ? p.dots : state, L, {idp: 'QQT_'})); }
  return heads.get(k).replaceAll('QQT_', 't' + (uid++) + '_');
}

// ---------------------------------------------------------------- the shared entrances
/* Peek and Pour for Noodle: head down out of the bar, a look, a flip, a landing. u: ms since he started. 1100 ms. */
export const LAND = 860;
export function noodleIn(u, {x, floor, H, bar = BAR, pose = 'due', expr, calm = false, hang = 58}) {
  if (calm) { const k = at(u, 200, 1100, 'sine'); return {x, y: floor, h: H, pose, expr, op: k, ...idle(u, .5, 3400)}; }
  if (u < 0) return {x, y: 0, h: 0, op: 0};
  if (u < 500) {
    const k = at(u, 0, 260, 'back');
    return {x, y: bar - 6 + (hang + 6) * k, h: H, rot: 180, pose: 'neutral', expr: 'nudge', blink: u > 330 && u < 430 ? 1 : 0, sh: 0};
  }
  if (u < LAND) {
    const k = clamp((u - 500) / (LAND - 500));
    return {x, y: mix(bar + hang, floor, EZ.inq(k)), h: H, rot: 180 + 180 * EZ.sine(k), from: 'neutral', pose, k: k * k, expr: k > .5 ? expr : 'surprised', sh: 0};
  }
  const v = u - LAND, q = Math.exp(-v / 95) * Math.cos(v / 52);
  return {x, y: floor, h: H, pose, expr, sy: 1 - .16 * q, sx: 1 + .1 * q, ...(v > 420 ? idle(u) : {})};
}
/* Tuck: a small dip, then up into the bar. u: ms since it started. 300 ms. */
export function noodleOut(u, {x, floor, H, bar = BAR, pose = 'due', expr, calm = false, tox = x}) {
  if (calm) return {x, y: floor, h: H, pose, expr, op: 1 - at(u, 0, 420, 'sine')};
  if (u < 90) { const k = at(u, 0, 90); return {x, y: floor, h: H, pose, expr, sy: 1 - .1 * k, sx: 1 + .06 * k}; }
  const k = at(u, 90, 300, 'inq');
  return {x: mix(x, tox, k), y: mix(floor, bar - 4, k), h: H * (1 - .72 * k), pose, expr, sy: 1 + .12 * (1 - k), op: u >= 300 ? 0 : 1, sh: 1 - k};
}

// ---------------------------------------------------------------- the bar and the chip
const cv = document.createElement('canvas').getContext('2d');
const wide = new Map();
function textW(s, px = 14) { const k = s + px; if (!wide.has(k)) { cv.font = `600 ${px}px Fredoka`; wide.set(k, cv.measureText(s).width); } return wide.get(k); }
export const resetText = () => wide.clear();

export const CHIP = {
  rest: {bg: '#231820', ink: '#fff2e0', face: 'fresh', text: '', fill: 0, fc: C.pasta},
  soon: {bg: '#4a3016', ink: '#ffd88f', face: 'headsUp', fill: 1, fc: C.pasta},
  due: {bg: '#ffc95c', ink: '#3b1609', face: 'due', fill: 0},
  late: {bg: '#ff6f61', ink: '#2e0703', face: 'late', fill: 0},
  brk: {bg: '#7ef0c4', ink: '#08321f', face: 'brk', fill: 0},
  eye: {bg: '#8fd6ff', ink: '#0d2a3d', face: 'away', fill: 0},
  pray: {bg: '#c3b8ff', ink: '#1d1440', face: 'still', fill: 0},
  held: {bg: '#1f3a30', ink: '#c9f8e6', face: 'held', fill: 0},
  off: {bg: '#231820', ink: '#9c7a89', face: 'paused', fill: 0},
};
export class Chip {
  constructor(host, {z = 30, scale = 1} = {}) {
    this.el = h(`<div class="chip2" style="z-index:${z}"><i class="chip2-f"><em></em></i><span class="chip2-h"></span><b></b><u></u></div>`);
    [this.f, this.hd, this.b, this.u] = this.el.children; this.fe = this.f.firstElementChild; this.s = scale; host.append(this.el);
  }
  // keys: [[ms, {...CHIP.x, text, fill, tally}], ...]. Draws the state at t, easing 260 ms between neighbours.
  keys(list, t, ms = 260) {
    let i = 0; while (i + 1 < list.length && list[i + 1][0] <= t) i++;
    const b = list[i][1], a = i ? list[i - 1][1] : b, k = i ? at(t, list[i][0], list[i][0] + ms) : 1;
    this.put(a, b, k);
  }
  put(a, b, k) {
    const s = this.s, w = c => (31 + (c.text ? textW(c.text) + 8 : c.fc ? 34 : 0) + (c.tally ? 12 : 0)) * s;
    const c = k < .5 ? a : b, e = this.el.style;
    e.width = mix(w(a), w(b), k) + 'px'; e.background = mixc(a.bg, b.bg, k); e.color = mixc(a.ink, b.ink, k);
    this.w = mix(w(a), w(b), k);
    if (this.b.textContent !== (c.text || '')) this.b.textContent = c.text || '';
    this.b.style.opacity = a.text === b.text ? 1 : Math.abs(k - .5) * 2;
    if (this.face !== c.face) { this.face = c.face; this.hd.innerHTML = head(c.face); }
    const f = mix(a.fill || 0, b.fill || 0, k);
    this.f.style.opacity = c.fc && !c.text ? (!!a.text === !!b.text && !a.fc === !b.fc ? 1 : Math.abs(k - .5) * 2) : 0; this.fe.style.width = f * 100 + '%'; this.fe.style.background = c.fc || C.pasta;
    this.u.style.display = c.tally ? 'block' : 'none'; this.u.style.background = typeof c.tally === 'string' ? c.tally : C.mint;
  }
  bounce(k) { this.el.style.transform = `translateY(-50%) scale(${1 + k * .1}, ${1 - k * .12})`; }
}
export const SYS = '<span class="sys"><svg viewBox="0 0 44 14"><path d="M1 5q6-6 12 0M3.6 8q3.4-3.4 6.8 0" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/><circle cx="7" cy="11" r="1.3" fill="#fff"/><path d="M19 5h2.4L25 2v10l-3.6-3H19z" fill="#fff"/><rect x="32" y="3" width="10" height="8" rx="2" fill="#fff"/></svg></span>';
export function desktop(sc, {chip = true, win = true, video = false, bar = true} = {}) {
  sc.el.classList.add('desk2');
  if (win) sc.el.append(h(`<div class="dwin ${video ? 'vid' : ''}" style="left:${sc.W > 700 ? 48 : 18}px;top:${BAR + 34}px;width:${sc.W > 700 ? sc.W * .56 : sc.W * .7}px;bottom:36px"><s></s>${video ? '<em></em>' : [62, 80, 44, 0, 71, 55, 86, 38, 0, 64, 49, 75].map((w, i) => `<i style="width:${w}%;margin-left:${[0, 1, 2, 0, 1, 1, 2, 1, 0, 0, 1, 1][i] * 18}px"></i>`).join('')}</div>`));
  if (!bar) return null;
  const b = h(`<div class="gbar"><span class="gclk" ${sc.W < 640 ? 'style="left:14px;transform:none"' : ''}>Wed 23 Dec&nbsp; 15:18</span>${SYS}</div>`);
  sc.el.append(b);
  if (!chip) return null;
  return new Chip(b);
}

// ---------------------------------------------------------------- the stage: one panel that every surface is
export class Drop {
  constructor(sc, {z = 10} = {}) {
    this.el = h(`<div class="drop" style="z-index:${z}"><div class="drop-bg"></div><div class="drop-e"></div><div class="drop-in"><i class="drop-l"></i><i class="drop-fuse"><b></b></i></div></div>`);
    this.bg = this.el.firstElementChild; this.e = this.el.children[1]; this.inn = this.el.lastElementChild;
    this.l = this.inn.children[0]; this.f = this.inn.children[1]; this.fb = this.f.firstElementChild;
    sc.el.append(this.el); this.layers = [];
  }
  // a layer of words. Its size is fixed, so nothing re-flows while the panel grows
  layer(html, style = '') { const l = h(`<div class="dl" style="${style}">${html}</div>`); this.inn.append(l); this.layers.push(l); return l; }
  /* r: {x, y, w, h, r}. att 1: hangs from the bar (square top, curved into it). c: panel colour. edge: ring colour */
  set(r, {op = 1, att = 1, c = C.plum, a = 1, edge = null, ek = 0, light = null, fuse = null, fc = C.pasta, z} = {}) {
    const e = this.el.style;
    if (op < .004 || r.w < 1 || r.h < 1) { e.visibility = 'hidden'; return; }
    e.visibility = 'visible'; e.opacity = op.toFixed(3); if (z) e.zIndex = z;
    e.left = r.x + 'px'; e.top = r.y + 'px'; e.width = r.w + 'px'; e.height = r.h + 'px';
    const R = Math.min(r.r ?? 24, r.h / 2), top = R * (1 - att), br = `${top}px ${top}px ${R}px ${R}px`;
    this.bg.style.borderRadius = this.inn.style.borderRadius = br;
    const cc = c.startsWith('#') ? alpha(c, a) : c;
    this.bg.style.background = cc; e.setProperty('--dc', cc); e.setProperty('--fl', (Math.min(14, r.h / 2) * att).toFixed(1) + 'px');
    this.bg.style.boxShadow = `0 18px 40px rgba(10,2,8,${.5 * op})`;
    this.e.style.display = edge && ek > 0 ? 'block' : 'none'; if (edge) { this.e.style.borderRadius = br; this.e.style.borderColor = alpha(edge, ek); this.e.style.borderTopColor = alpha(edge, ek * (1 - att)); }
    if (light) { this.l.style.display = 'block'; const q = light.r; Object.assign(this.l.style, {left: light.x - q + 'px', top: light.y - q * .8 + 'px', width: 2 * q + 'px', height: 1.6 * q + 'px', background: `radial-gradient(closest-side, ${alpha(light.c, .34 * (light.k ?? 1))}, ${alpha(light.c, 0)})`}); }
    else this.l.style.display = 'none';
    this.f.style.display = fuse === null ? 'none' : 'block';
    if (fuse !== null) { this.fb.style.width = fuse * 100 + '%'; this.fb.style.background = fc; }
  }
}
export const rmix = (a, b, k) => ({x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k), r: mix(a.r ?? 24, b.r ?? 24, k)});
// the panel's resting place under the chip, and its closed shape inside the bar
export const under = (sc, w, hh) => ({x: sc.W - 24 - w, y: BAR, w, h: hh, r: 26});
export const closed = (sc, w = 58) => ({x: sc.W - 122 - w / 2, y: BAR - 10, w, h: 10, r: 8});
export const NX = sc => sc.W - 122; // Noodle's line: straight under the chip

// ---------------------------------------------------------------- the break, on any screen shape
export class Break {
  constructor(sc, {small = false} = {}) {
    const S = Math.min(sc.H, sc.W * 1.15); this.sc = sc; this.S = S; this.small = small;
    this.ring = h('<svg class="bring" viewBox="0 0 200 60"><ellipse cx="100" cy="30" rx="94" ry="25" fill="none" stroke="rgba(255,242,224,.16)" stroke-width="5"/><path d="M100 5 A94 25 0 1 1 99.9 5" pathLength="100" fill="none" stroke-width="6" stroke-linecap="round"/></svg>');
    this.arc = this.ring.lastElementChild;
    this.t = h('<div class="bt"></div>'); this.s = h('<div class="bs"></div>'); this.top = h('<div class="btop"></div>');
    sc.el.append(this.ring, this.t, this.s, this.top);
    this.floor = sc.H * (small ? .66 : .7); this.fh = S * (small ? .42 : .52); this.x = sc.W / 2;
    const rw = this.fh * .78;
    Object.assign(this.ring.style, {width: rw + 'px', height: rw * .3 + 'px', left: this.x - rw / 2 + 'px', top: this.floor - rw * .16 + 'px'});
    Object.assign(this.t.style, {top: this.floor + S * .055 + 'px', fontSize: S * (small ? .062 : .078) + 'px'});
    Object.assign(this.s.style, {top: this.floor + S * (small ? .13 : .155) + 'px', fontSize: Math.max(S * .03, 13) + 'px'});
    Object.assign(this.top.style, {top: S * .045 + 'px', fontSize: Math.max(S * .03, 13) + 'px'});
  }
  set({op = 1, ring = 0, rc = C.mint, title = '', sub = '', top = '', dy = 0}) {
    for (const e of [this.ring, this.t, this.s, this.top]) { e.style.opacity = op.toFixed(3); e.style.visibility = op < .004 ? 'hidden' : 'visible'; }
    this.arc.setAttribute('stroke', rc); this.arc.setAttribute('stroke-dasharray', `${(ring * 100).toFixed(1)} 200`);
    this.t.style.transform = this.s.style.transform = `translateY(${dy}px)`;
    if (this.t.innerHTML !== title) this.t.innerHTML = title;
    if (this.s.innerHTML !== sub) this.s.innerHTML = sub;
    if (this.top.innerHTML !== top) this.top.innerHTML = top;
  }
}

// ---------------------------------------------------------------- scenes and players
export class Scene {
  /* mount(sc) builds the DOM in sc.el and returns draw(t). min: the smallest logical width (narrower columns scale the
     scene down); max: the largest. H: height, or a function of the logical width. */
  constructor(host, {min = 420, max = 9999, H = 340, mount}) {
    this.host = host; host.classList.add('scene'); this.o = {min, max, H, mount}; this.t = 0; this.fit();
    new ResizeObserver(() => { if (host.clientWidth !== this.cw) { this.fit(); this.draw(this.t); } }).observe(host);
  }
  fit() {
    const cw = this.host.clientWidth; if (!cw) return; this.cw = cw;
    const {min, max, H, mount} = this.o;
    this.W = Math.round(clamp(cw, min, max)); this.H = typeof H === 'function' ? H(this.W) : H;
    const k = cw / this.W;
    this.host.textContent = ''; this.el = h('<div class="sc"></div>');
    Object.assign(this.el.style, {width: this.W + 'px', height: this.H + 'px', transform: k === 1 ? '' : `scale(${k})`});
    this.host.style.height = Math.round(this.H * k) + 'px'; this.host.append(this.el);
    this.fn = mount(this);
  }
  draw(t) { this.t = t; if (this.fn) this.fn(t); }
}

const players = new Set();
export class Player {
  /* scenes in step. dur: ms. poster: the time shown before playing and with reduced motion. stops: [[ms, name]].
     loop: start again after `rest` ms */
  constructor(ctl, scenes, {dur, poster = dur, stops = [], loop = false, rest = 1600, label = 'the animation', slim = false}) {
    Object.assign(this, {scenes, dur, poster, stops, loop, rest, t: reduced.matches ? poster : 0, on: false, seen: false, vis: false, wait: 0});
    ctl.classList.add('ctl'); if (slim) ctl.classList.add('slim');
    ctl.innerHTML = `<button class="pp" type="button"></button><input type="range" min="0" max="${dur}" step="10" aria-label="Move through ${label}">` +
      (stops.length ? `<div class="stops">${stops.map(([ms, n]) => `<button type="button" data-ms="${ms}">${n}</button>`).join('')}</div>` : '');
    this.pp = ctl.children[0]; this.r = ctl.children[1]; this.sb = [...ctl.querySelectorAll('[data-ms]')];
    this.pp.onclick = () => { if (this.on) this.stop(); else { if (this.t >= dur - 20 || (reduced.matches && this.t === poster)) this.t = 0; this.play(); } };
    this.r.oninput = () => { this.stop(); this.go(+this.r.value); };
    for (const b of this.sb) b.onclick = () => { this.stop(); this.go(+b.dataset.ms); };
    const io = new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) this.vset.add(e.target); else this.vset.delete(e.target); } this.vis = this.vset.size > 0;
      if (this.vis && !this.seen && !reduced.matches) { this.seen = true; this.t = 0; this.play(); } }, {threshold: .35});
    this.vset = new Set(); for (const s of scenes) io.observe(s.host);
    players.add(this); this.go(this.t); this.face();
  }
  go(t) { this.t = clamp(t, 0, this.dur); for (const s of this.scenes) s.draw(this.t); this.r.value = this.t; this.r.style.setProperty('--p', this.t / this.dur * 100 + '%');
    let i = -1; this.stops.forEach(([ms], j) => { if (this.t >= ms - 5) i = j; }); this.sb.forEach((b, j) => b.setAttribute('aria-pressed', j === i)); }
  play() { this.on = true; this.last = 0; this.wait = 0; this.seen = true; this.face(); }
  stop() { this.on = false; this.seen = true; this.go(this.t); this.face(); }
  face() { const s = this.on ? 'Pause' : this.t >= this.dur - 20 ? 'Replay' : 'Play'; this.pp.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${{Pause: 'M4 3h3v10H4zM9 3h3v10H9z', Replay: 'M8 3a5 5 0 1 0 5 5h-2a3 3 0 1 1-3-3v2.4L12 4 8 .6z', Play: 'M4 2.5v11l9-5.5z'}[s]}" fill="currentColor"/></svg>${s}`; }
  tick(now) {
    if (!this.on || !this.vis) { this.last = 0; return; }
    const d = this.last ? Math.min(now - this.last, 60) : 0; this.last = now;
    if (this.t >= this.dur) { if (!this.loop) { budget = Infinity; this.stop(); return; } this.wait += d; if (this.wait < this.rest) return; this.wait = 0; this.t = 0; }
    this.go(this.t + d);
  }
}
(function loop(now) { if (!document.hidden) { budget = 1; for (const p of players) p.tick(now); budget = Infinity; } requestAnimationFrame(loop); })(0);
export {players};

// ---------------------------------------------------------------- icons, line style, 24 box
const ic = d => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const I = {
  stand: ic('<circle cx="12" cy="4.5" r="2.3"/><path d="M12 8v7M12 15l-3 6M12 15l3 6M7 11l5-2 5 2"/>'),
  eye: ic('<path d="M2.5 12Q12 3 21.5 12 12 21 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  water: ic('<path d="M6 4h12l-1.6 16H7.6z"/><path d="M6.8 11h10.4"/>'),
  pray: ic('<path d="M3 20h18M8 20V7M8 20l10-5"/><circle cx="8" cy="4.6" r="1.4"/>'),
  call: ic('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.6"/><rect x="17" y="14" width="4" height="6" rx="1.6"/>'),
  moon: ic('<path d="M19 14A8 8 0 1 1 10 5a6.4 6.4 0 0 0 9 9z"/>'),
  stats: ic('<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>'),
  look: ic('<path d="M12 7a2 2 0 1 1 1.6-3.2M12 7l9 8.5H3z"/>'),
  gear: ic('<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
  up: ic('<path d="M12 20V6M6 11l6-6 6 6"/>'),
};
