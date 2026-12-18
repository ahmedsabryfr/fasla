/* The after-mocks' figures: every Noodle on this page is drawn by the real rig (../f-character-25d/noodle/), and the
   moving ones by the animation proposal's motion layer (../g-animation/motion.js). Nothing here changes either.

   Markup:
     <span class="fig" data-pose="due" data-h="160"></span>          full figure, 160 px for the 260-unit box
       data-expr="deadpan"   expression override        data-side="R"  mirrored
       data-kind="bust"      head and chest (renderBust) data-kind="tray" the 24 x 24 icon (data-pose = tray state)
       data-anim="reach"     plays an animation from ../g-animation/anims.js (paused off screen, still if reduced motion)
       data-over='{"face":"eyes"}'  look fields merged over the page's look (thumbnails in the look picker)
     <div class="fit" data-w="1280" data-h="800"><div class="fit-in">...</div></div>  scales a fixed-size mock down
   The look picker (data-set="face:eyes" buttons) changes the look for every figure on the page. */
import * as N from '../f-character-25d/noodle/index.js';
import {ANIMS} from '../g-animation/anims.js';
import {compile, frameAt, durationOf} from '../g-animation/motion.js';

export const LOOK = {face: 'dots', top: 'bare', skin: undefined, outfit: 'desk', hat: undefined};
const HATS = {beanie: {style: 'beanie', colour: '#ff6f61'}, chef: {style: 'chef'}};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let uid = 0;

const lookFor = el => {
  const L = {...LOOK};
  if (el.dataset.over) Object.assign(L, JSON.parse(el.dataset.over));
  if (typeof L.hat === 'string') L.hat = HATS[L.hat] || null;
  for (const k of Object.keys(L)) if (L[k] === undefined) delete L[k];
  return L;
};

// full figures: keep one vertical scale (-14 .. 246 in rig units) so poses line up; trim only the sides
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
  s.setAttribute('aria-label', el.dataset.label || `Noodle, ${el.dataset.pose || ''}`);
  el.style.height = h + 'px';
  return s;
}

export function draw(el) {
  if (el.dataset.anim) return startAnim(el);
  const kind = el.dataset.kind || 'full', h = +el.dataset.h || 120, L = lookFor(el);
  const idp = 'f' + (uid++) + '_';
  const opts = {idp};
  if (el.dataset.expr) opts.expr = el.dataset.expr;
  if (el.dataset.side) opts.side = el.dataset.side;
  try {
    if (kind === 'tray') { put(el, N.renderTray(el.dataset.pose || 'fresh', L, {idp}), h); return; }
    if (kind === 'head') { put(el, N.renderHead(el.dataset.expr || 'neutral', L, {idp, turn: +(el.dataset.turn || .2)}), h); return; }
    if (h <= 120) opts.lod = 'small';
    if (kind === 'bust') {
      const s = put(el, N.renderBust(el.dataset.pose || 'neutral', L, opts), h);
      s.style.overflow = 'hidden';
      if (el.dataset.vb) s.setAttribute('viewBox', el.dataset.vb);
      return;
    }
    if (el.dataset.ground === '0') opts.noGround = true;
    const s = put(el, N.render(el.dataset.pose || 'neutral', L, opts), h);
    if (el.dataset.vb) s.setAttribute('viewBox', el.dataset.vb);
    else if (!trim(s)) s.setAttribute('viewBox', `10 ${VB_Y} 180 ${VB_H}`);
  } catch (err) {
    el.textContent = '';
    el.dataset.error = String(err && err.message || err);
    console.error('figure failed', el.dataset.pose, err);
  }
}

// ---------------------------------------------------------------- animations
const anims = new Set();
function startAnim(el) {
  const name = el.dataset.anim, A = ANIMS[name];
  if (!A) { console.error('no animation', name); return; }
  const h = +el.dataset.h || 200;
  const vb = el.dataset.vb || A.viewBox || '0 -14 200 260';
  const [vx, vy, vw, vh] = vb.split(/[\s,]+/).map(Number);
  if (!el._anim) {
    el.classList.add('anim');
    el.style.height = h + 'px';
    el.style.width = (h * vw / vh).toFixed(1) + 'px';
    el.innerHTML = '<i class="shadow"></i><div class="body"></div>';
    const body = el.lastElementChild;
    body.style.transformOrigin = `${((100 - vx) / vw * 100).toFixed(2)}% ${((240 - vy) / vh * 100).toFixed(2)}%`;
    const C = compile(A);
    el._anim = {C, L: durationOf(C), body, vb, vw, vh, t0: performance.now() + Math.random() * 400, last: -1, key: '', visible: false, fps: +(el.dataset.fps || 60)};
    anims.add(el);
    io.observe(el);
  }
  el._anim.key = '';          // look changed: draw again
  frame(el, performance.now(), true);
}

function frame(el, now, force) {
  const a = el._anim, L = lookFor(el);
  const still = reduced.matches;
  const ms = still ? (ANIMS[el.dataset.anim].still || 0) : (now - a.t0) % a.L;
  if (!force && now - a.last < 1000 / a.fps - 2) return;
  a.last = now;
  const f = frameAt(a.C, Math.max(0, ms), {face: L.face});
  const opts = {...f.opts, noGround: true, viewBox: a.vb, lod: (+el.dataset.h || 200) <= 120 ? 'small' : undefined};
  if (el.dataset.side) opts.side = el.dataset.side;
  const key = JSON.stringify([f.pose, opts, L]);
  if (key !== a.key) {
    a.key = key;
    opts.idp = 'a' + (uid++ % 9999) + '_';
    a.body.innerHTML = N.render(f.pose, L, opts);
    const s = a.body.firstElementChild;
    s.removeAttribute('width'); s.removeAttribute('height');
    s.setAttribute('role', 'img'); s.setAttribute('aria-label', el.dataset.label || `Noodle, ${el.dataset.anim}`);
  }
  const b = f.body || {sx: 1, sy: 1, tx: 0, ty: 0, rot: 0};
  a.body.style.transform = `translate(${(b.tx / a.vw * 100).toFixed(3)}%, ${(b.ty / a.vh * 100).toFixed(3)}%) rotate(${b.rot}deg) scale(${b.sx}, ${b.sy})`;
}

const io = new IntersectionObserver(es => { for (const e of es) if (e.target._anim) e.target._anim.visible = e.isIntersecting; }, {rootMargin: '80px'});
function loop(now) {
  if (!reduced.matches && !document.hidden) for (const el of anims) if (el._anim.visible) frame(el, now, false);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- fit: show fixed-size mocks scaled to the column
function fitAll() {
  for (const f of document.querySelectorAll('.fit')) {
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

// ---------------------------------------------------------------- the look picker
function pressed() {
  const hatKey = LOOK.hat === undefined ? ((N.OUTFITS[LOOK.outfit] || {}).hat ? N.OUTFITS[LOOK.outfit].hat.style : 'none') : (LOOK.hat || 'none');
  const cur = {face: LOOK.face, top: LOOK.top, skin: LOOK.skin || (N.OUTFITS[LOOK.outfit] || {}).skin || 'egg', outfit: LOOK.outfit, hat: hatKey};
  for (const b of document.querySelectorAll('[data-set]')) {
    const [k, v] = b.dataset.set.split(':');
    b.setAttribute('aria-pressed', String(cur[k] === v));
  }
  for (const o of document.querySelectorAll('[data-look-name]')) {
    const parts = [N.FACES[LOOK.face] ? (LOOK.face === 'dots' ? 'Dot eyes' : 'Big eyes') : '', ({bare: 'bare head', bow: 'farfalle bow', strands: 'noodle hair'})[LOOK.top], (N.SKINS[cur.skin] || {}).name, (N.OUTFITS[LOOK.outfit] || {}).name];
    o.textContent = parts.filter(Boolean).join(' · ');
  }
}

export function setLook(k, v) {
  if (k === 'hat') LOOK.hat = v === 'none' ? null : v;
  else if (k === 'outfit') { LOOK.outfit = v; LOOK.hat = undefined; LOOK.skin = undefined; }
  else LOOK[k] = v;
  redrawAll();
}
export function resetLook() { Object.assign(LOOK, {face: 'dots', top: 'bare', skin: undefined, outfit: 'desk', hat: undefined}); redrawAll(); }

function redrawAll() {
  for (const el of document.querySelectorAll('.fig')) draw(el);
  pressed();
}

// the customiser's stage: switch what he is doing
function stageButtons() {
  for (const b of document.querySelectorAll('[data-stage]')) {
    b.addEventListener('click', () => {
      const box = b.closest('[data-stage-box]'), fig = box.querySelector('.fig.stagefig');
      for (const x of box.querySelectorAll('[data-stage]')) x.setAttribute('aria-pressed', String(x === b));
      const [kind, name] = b.dataset.stage.split(':');
      if (fig._anim) { anims.delete(fig); io.unobserve(fig); fig._anim = null; fig.classList.remove('anim'); fig.style.width = ''; }
      delete fig.dataset.anim; delete fig.dataset.pose;
      if (kind === 'anim') fig.dataset.anim = name; else fig.dataset.pose = name;
      draw(fig);
    });
  }
}

function init() {
  for (const el of document.querySelectorAll('.fig')) draw(el);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-set]');
    if (b) { const [k, v] = b.dataset.set.split(':'); setLook(k, v); }
    if (e.target.closest('[data-reset-look]')) resetLook();
  });
  stageButtons();
  pressed();
  fitAll();
  new ResizeObserver(fitAll).observe(document.body);
  requestAnimationFrame(loop);
  document.documentElement.dataset.figs = 'ready';
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
