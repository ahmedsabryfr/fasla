/* Figures for takeover.html. Every Noodle is drawn by the real rig (../f-character-25d/noodle/); moving ones by the
   animation proposal's motion layer (../g-animation/motion.js) playing takeover-anims.js. Same markup as mocks.js:

     <span class="fig" data-pose="due" data-h="160"></span>        still figure (data-kind="bust" | "tray", data-expr)
     <span class="fig" data-anim="reach" data-h="300"></span>      animated; all figures share one clock, so two
                                                                  screens showing the same stretch move in step
       data-fps="30" (default 30), data-side="R" (mirrored), data-off="1200" (ms ahead of the shared clock)
     <div class="fit" data-w="1280" data-h="800"><div class="fit-in">..</div></div>   fixed-size mock, scaled down
     <div class="vs" data-vw="1440" data-vh="900"><div class="vs-in">..</div></div>   a screen inside a desk mock

   Frames are cached by (animation, frame number, size class, side), so synced figures draw once. Figures off screen
   do not draw. With reduced motion every animation shows its `still` frame. */
import * as N from '../f-character-25d/noodle/index.js';
import {compile, frameAt, durationOf} from '../g-animation/motion.js';
import {ALL_ANIMS} from './takeover-anims.js';

export const LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let uid = 0;

const VB_Y = -14, VB_H = 260;
function trim(svgEl, pad = 5) {
  try {
    const bb = svgEl.getBBox();
    if (!bb || !bb.width) return false;
    const top = Math.min(VB_Y, bb.y - 3), h = VB_H + (VB_Y - top);
    svgEl.setAttribute('viewBox', `${(bb.x - pad).toFixed(1)} ${top.toFixed(1)} ${(bb.width + pad * 2).toFixed(1)} ${h.toFixed(1)}`);
    return true;
  } catch (e) { return false; }
}

function put(el, svg, h) {
  el.innerHTML = svg;
  const s = el.firstElementChild;
  s.removeAttribute('width'); s.removeAttribute('height');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', el.dataset.label || `Noodle, ${el.dataset.pose || el.dataset.anim || ''}`);
  el.style.height = h + 'px';
  return s;
}

export function draw(el) {
  if (el.dataset.anim) return startAnim(el);
  const kind = el.dataset.kind || 'full', h = +el.dataset.h || 120;
  const opts = {idp: 's' + (uid++) + '_'};
  if (el.dataset.expr) opts.expr = el.dataset.expr;
  if (el.dataset.side) opts.side = el.dataset.side;
  try {
    if (kind === 'tray') { put(el, N.renderTray(el.dataset.pose || 'fresh', LOOK, {idp: opts.idp}), h); return; }
    if (h <= 120) opts.lod = 'small';
    if (kind === 'bust') {
      const s = put(el, N.renderBust(el.dataset.pose || 'neutral', LOOK, opts), h);
      s.style.overflow = 'hidden';
      return;
    }
    const s = put(el, N.render(el.dataset.pose || 'neutral', LOOK, opts), h);
    if (el.dataset.vb) s.setAttribute('viewBox', el.dataset.vb);
    else if (!trim(s)) s.setAttribute('viewBox', `10 ${VB_Y} 180 ${VB_H}`);
  } catch (err) {
    el.textContent = '';
    el.dataset.error = String(err && err.message || err);
    console.error('figure failed', el.dataset.pose, err);
  }
}

// ---------------------------------------------------------------- animations
const compiled = {};
const C = name => compiled[name] || (compiled[name] = (() => { const c = compile(ALL_ANIMS[name]); return {c, L: durationOf(c)}; })());
const cache = new Map();
const anims = new Set();
const io = new IntersectionObserver(es => { for (const e of es) if (e.target._anim) e.target._anim.visible = e.isIntersecting; }, {rootMargin: '60px'});

function startAnim(el) {
  const name = el.dataset.anim, A = ALL_ANIMS[name];
  if (!A) { console.error('no animation', name); return; }
  const h = +el.dataset.h || 200;
  const vb = el.dataset.vb || A.viewBox || '0 -14 200 260';
  const [vx, vy, vw, vh] = vb.split(/[\s,]+/).map(Number);
  el.classList.add('anim');
  el.style.height = h + 'px';
  el.style.width = (h * vw / vh).toFixed(1) + 'px';
  el.innerHTML = '<i class="shadow"></i><div class="body"></div>';
  const body = el.lastElementChild;
  body.style.transformOrigin = `${((100 - vx) / vw * 100).toFixed(2)}% ${((240 - vy) / vh * 100).toFixed(2)}%`;
  el._anim = {name, body, vb, vw, vh, key: '', visible: el._anim ? el._anim.visible : false,
    fps: +(el.dataset.fps || 30), off: +(el.dataset.off || 0), small: h <= 120};
  if (!anims.has(el)) { anims.add(el); io.observe(el); }
  frame(el, performance.now(), true);
}

export function setAnim(el, name) {
  if (!el || el.dataset.anim === name) return;
  el.dataset.anim = name;
  startAnim(el);
}

function frame(el, now, force) {
  const a = el._anim;
  const {c, L} = C(a.name);
  const A = ALL_ANIMS[a.name];
  const step = 1000 / a.fps;
  const ms = reduced.matches ? (A.still || 0) : (now + a.off) % L;
  const fi = Math.floor(ms / step);
  const key = a.name + '|' + fi + '|' + (a.small ? 's' : '') + '|' + (el.dataset.side || '') + '|' + a.vb;
  if (!force && key === a.key) return;
  a.key = key;
  let hit = cache.get(key);
  if (!hit) {
    const f = frameAt(c, fi * step, {face: LOOK.face});
    const opts = {...f.opts, noGround: true, viewBox: a.vb, idp: 'QQZ_', lod: a.small ? 'small' : undefined};
    if (el.dataset.side) opts.side = el.dataset.side;
    hit = {svg: N.render(f.pose, LOOK, opts), b: f.body || {sx: 1, sy: 1, tx: 0, ty: 0, rot: 0}};
    if (cache.size > 900) cache.clear();
    cache.set(key, hit);
  }
  a.body.innerHTML = hit.svg.replaceAll('QQZ_', 'a' + (uid++ % 99999) + '_');
  const s = a.body.firstElementChild;
  s.removeAttribute('width'); s.removeAttribute('height');
  s.setAttribute('role', 'img'); s.setAttribute('aria-label', el.dataset.label || `Noodle, ${A.title || a.name}`);
  const b = hit.b;
  a.body.style.transform = `translate(${(b.tx / a.vw * 100).toFixed(3)}%, ${(b.ty / a.vh * 100).toFixed(3)}%) rotate(${b.rot}deg) scale(${b.sx}, ${b.sy})`;
}

function loop(now) {
  if (!document.hidden) {
    for (const el of anims) {
      if (!el.isConnected) { anims.delete(el); io.unobserve(el); continue; }
      if (el._anim.visible && !reduced.matches) frame(el, now, false);
    }
  }
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- scaling
export function fitAll(root = document) {
  // screens inside desks first (their size does not depend on the page width), then whole mocks
  for (const v of root.querySelectorAll('.vs')) fitScreen(v);
  for (const f of root.querySelectorAll('.fit')) {
    const w = +f.dataset.w, inner = f.firstElementChild;
    inner.style.width = w + 'px';
    if (f.dataset.h) inner.style.height = f.dataset.h + 'px';
    const h = +f.dataset.h || inner.offsetHeight;
    const par = f.parentElement, cs = getComputedStyle(par);
    const avail = par.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const s = Math.min(+(f.dataset.max || 1), avail / w);
    inner.style.transform = `scale(${s})`;
    f.style.width = Math.floor(w * s) + 'px';
    f.style.height = Math.ceil(h * s) + 'px';
  }
}
export function fitScreen(v) {
  const vw = +v.dataset.vw, vh = +v.dataset.vh, inner = v.firstElementChild;
  if (!inner) return;
  inner.style.width = vw + 'px'; inner.style.height = vh + 'px';
  const s = Math.min(v.offsetWidth / vw, v.offsetHeight / vh);
  inner.style.transform = `scale(${s})`;
}

export function mount(root = document) {
  for (const el of root.querySelectorAll('.fig')) if (!el._anim && !el.firstChild) draw(el);
  for (const v of root.querySelectorAll('.vs')) fitScreen(v);
}

let started = false;
export function start() {
  if (started) return;
  started = true;
  mount(document);
  fitAll();
  new ResizeObserver(() => fitAll()).observe(document.body);
  requestAnimationFrame(loop);
}
