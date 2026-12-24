/* Figures for the prayer proposal. Every Noodle is drawn by the real rig (../../core/noodle/), read only.
   Same markup idea as ../h-integration/mocks.js:

     <span class="fig" data-pose="still" data-h="200"></span>      a pose from prayer-poses.js, else a rig pose by name
       data-kind="bust" | "tray"     head and chest / the 24 x 24 top bar head (data-pose = a prayer tray face or a rig state)
       data-side="R"                 mirrored                        data-prop="lantern"   hangs the lamp from his wrist
       data-motion="settle"          plays once from data-from (default "soon") into the pose, then breathes and blinks
       data-motion="breathe"         breathes and blinks only
     <div class="fit" data-w="1200" data-h="520"><div class="fit-in">...</div></div>   fixed-size mock, scaled to fit

   With reduced motion nothing moves: every figure is its still pose. Figures off screen do not animate. */
import * as N from '../../core/noodle/index.js';
import {PRAYER_POSES, PRAYER_TRAY, PRAYER_MOTION as M, lanternSvg} from './prayer-poses.js';

export const LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const poseOf = name => PRAYER_POSES[name] || N.POSES[name];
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

function put(el, svg, h, label) {
  el.innerHTML = svg;
  const s = el.firstElementChild;
  s.removeAttribute('width'); s.removeAttribute('height');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', label || el.dataset.label || `Noodle, ${el.dataset.pose || ''}`);
  el.style.height = h + 'px';
  return s;
}

// the rig's SVG with something of ours added in rig units, in front of the figure
const withExtra = (svg, extra) => extra ? svg.replace(/<\/svg>\s*$/, extra + '</svg>') : svg;
const wristOf = (p, side) => (p.arms.find(a => a.side === side) || p.arms[0]).h;

function fullSvg(el, pose, opts = {}) {
  const o = {idp: 'p' + (uid++) + '_', ...opts};
  if (el.dataset.expr) o.expr = el.dataset.expr;
  if ((+el.dataset.h || 120) <= 120) o.lod = 'small';
  if (el.dataset.ground === '0') o.noGround = true;
  let svg = N.render(pose, LOOK, o);
  if (el.dataset.prop === 'lantern') svg = withExtra(svg, lanternSvg(wristOf(pose, 'R'), el._glow === undefined ? 1 : el._glow, el.dataset.tint || '#c3b8ff'));
  if (el.dataset.side === 'R') svg = svg.replace(/(<svg[^>]*>)([\s\S]*)(<\/svg>)\s*$/, (m, a, b, c) => `${a}<g transform="translate(200 0) scale(-1 1)">${b}</g>${c}`);
  return svg;
}

export function draw(el) {
  const kind = el.dataset.kind || 'full', h = +el.dataset.h || 120, name = el.dataset.pose || 'neutral';
  try {
    if (kind === 'tray') {
      const t = PRAYER_TRAY[name];
      const state = t ? t[LOOK.face] || t.dots : name;
      put(el, N.renderTray(typeof state === 'object' && LOOK.face !== 'dots' ? 'fresh' : state, LOOK, {idp: 't' + (uid++) + '_'}), h);
      return;
    }
    const pose = poseOf(name);
    if (!pose) throw new Error('no pose ' + name);
    if (kind === 'bust') {
      const s = put(el, N.renderBust(pose, LOOK, {idp: 'b' + (uid++) + '_', lod: h <= 120 ? 'small' : undefined}), h);
      s.style.overflow = 'hidden';
      return;
    }
    const s = put(el, fullSvg(el, pose), h);
    if (el.dataset.vb) s.setAttribute('viewBox', el.dataset.vb);
    else if (!trim(s)) s.setAttribute('viewBox', `10 ${VB_Y} 180 ${VB_H}`);
    el._vb = s.getAttribute('viewBox');
    if (el.dataset.motion && !el._m) startMotion(el);
  } catch (err) {
    el.textContent = '';
    el.dataset.error = String(err && err.message || err);
    console.error('figure failed', name, err);
  }
}

// ---------------------------------------------------------------- motion: settle once, then breathe and blink
const movers = new Set();
const io = new IntersectionObserver(es => {
  for (const e of es) {
    const m = e.target._m; if (!m) continue;
    m.visible = e.isIntersecting;
    if (m.visible && m.kind === 'settle' && !m.played) play(e.target);
    // scrolled away in the middle of the settle: finish it, so he is never left half way
    if (!m.visible && m.moving) { m.moving = false; e.target._glow = 1; frameOf(e.target, poseOf(e.target.dataset.pose)); }
  }
}, {threshold: .35});
const sine = t => .5 - Math.cos(Math.PI * t) / 2;

function startMotion(el) {
  el._m = {kind: el.dataset.motion, visible: false, played: false, t0: 0, nextBlink: 0, blinkEnd: 0, shut: false, moving: false};
  el.classList.add('breathes');
  movers.add(el);
  io.observe(el);
}

function frameOf(el, pose, extra = {}) {
  const s = put(el, fullSvg(el, pose, extra), +el.dataset.h || 120);
  s.setAttribute('viewBox', el.dataset.vb || el._vb || `10 ${VB_Y} 180 ${VB_H}`);
}

export function play(el) {
  const m = el._m; if (!m) return;
  m.played = true;
  const stage = el.closest('[data-stage]');
  if (stage) { stage.classList.remove('lit'); void stage.offsetWidth; stage.classList.add('lit'); }
  if (reduced.matches) { el._glow = 1; frameOf(el, poseOf(el.dataset.pose)); return; }
  m.t0 = performance.now(); m.moving = true;
}

function tick(now) {
  if (!document.hidden && !reduced.matches) {
    for (const el of movers) {
      if (!el.isConnected) { movers.delete(el); io.unobserve(el); continue; }
      const m = el._m;
      if (!m.visible) continue;
      const to = poseOf(el.dataset.pose);
      if (m.moving) {
        const t = Math.min(1, (now - m.t0) / M.settle.ms), k = sine(t);
        el._glow = M.light.from + (M.light.to - M.light.from) * Math.min(1, (now - m.t0) / M.light.ms);
        frameOf(el, t >= 1 ? to : N.tween(poseOf(el.dataset.from || 'soon'), to, k));
        if (t >= 1 && now - m.t0 >= M.light.ms) { m.moving = false; el._glow = 1; frameOf(el, to); m.nextBlink = now + 1400; }
        continue;
      }
      if (!m.nextBlink) m.nextBlink = now + M.blink.everyMs * Math.random();
      if (!m.shut && now >= m.nextBlink) { m.shut = true; m.blinkEnd = now + M.blink.shutMs; frameOf(el, to, {blink: 1}); }
      else if (m.shut && now >= m.blinkEnd) { m.shut = false; m.nextBlink = now + M.blink.everyMs + Math.random() * M.blink.jitterMs; frameOf(el, to); }
    }
  }
  requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- fit: show fixed-size mocks scaled to the column
export function fitAll(root = document) {
  for (const f of root.querySelectorAll('.fit')) {
    const w = +f.dataset.w, inner = f.firstElementChild;
    if (!inner) continue;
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

export function mount(root = document) {
  for (const el of root.querySelectorAll('.fig')) if (!el.firstChild) draw(el);
}

export function setFace(face) {
  LOOK.face = face;
  for (const el of document.querySelectorAll('.fig')) { el._vb = null; draw(el); }
}

let started = false;
export function start() {
  if (started) return;
  started = true;
  mount(document);
  fitAll();
  new ResizeObserver(() => fitAll()).observe(document.body);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-replay]');
    if (b) for (const el of (b.closest('[data-stage-group]') || document).querySelectorAll('.fig[data-motion="settle"]')) play(el);
  });
  requestAnimationFrame(tick);
}
