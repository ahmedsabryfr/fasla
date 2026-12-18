/* Noodle Studio: the page. State, undo, the stage with its handles, the check strip and the look.
   Everything drawn goes through the real rig (../noodle/index.js), so what is shown is what ships. */
import * as N from '../noodle/index.js';
import {h, svgUrl, icon, seg, section, toast} from './ui.js';
import {clone, handles, drag, solved, toView, fromView} from './edit.js';
import {connect, local} from './store.js';
import {buildPosePanels} from './panels.js';
import {buildAnimate} from './animate.js';

const $ = id => document.getElementById(id);
const flipSide = s => (s === 'R' ? 'L' : 'R');
const hash = s => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return x.toString(36); };
export const pretty = s => String(s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());

// ---------------------------------------------------------------- state
const S = {
  tab: 'pose',
  look: {face: 'dots', top: 'bare', outfit: 'desk'},
  side: 'L',
  pose: clone(N.POSES.neutral),
  source: {name: 'neutral', user: false},
  name: '',
  sel: null,
  keep: true,
  layers: {body: true, arms: true, legs: true, extras: true},
  showHandles: true,
  anim: {name: '', loop: true, keys: []},
  key: null,
  time: 0,
  playing: false,
  tray: 'frame',
  fps: 12,
  lod: 'full',
  user: {poses: {}, animations: {}},
  handSide: 'L',
  legSide: 'L',
};

export const app = {
  N, S, syncs: [], store: null, pretty,
  allPoses: () => ({...N.POSES, ...S.user.poses}),
  isBuiltin: name => Object.prototype.hasOwnProperty.call(N.POSES, name),
  // the side the figure being edited is drawn from (a flipped keyframe draws the other way)
  editSide: () => (S.key !== null && S.anim.keys[S.key] && S.anim.keys[S.key].mirror ? flipSide(S.side) : S.side),
  // screen words for a model side ('L' is the screen-left arm of the pose as written)
  sideWord: side => ((app.editSide() === 'R' ? flipSide(side) : side) === 'L' ? 'left' : 'right'),
  solved: () => solved(S.pose),
  // change the pose being edited. fn(pose) edits a copy in place (or returns a new one). commit: an undo step.
  edit(fn, commit = true) {
    const p = clone(S.pose), r = fn(p);
    setPose(r || p, commit);
  },
  setPose: (p, commit = true) => setPose(p, commit),
  commit: () => commit(),
  redraw: (o) => redraw(o),
  sync: () => syncAll(),
  setLook(patch) { Object.assign(S.look, patch); for (const k of Object.keys(S.look)) if (S.look[k] === undefined) delete S.look[k]; lookChanged(); commit(); },
  loadPose: (name) => loadPose(name),
  setTab: (t) => setTab(t),
  faceSpec: (p = S.pose) => (p.faceBy && p.faceBy[S.look.face] !== undefined ? p.faceBy[S.look.face] : p.face),
  onLook: [],
  onPoseList: [],
  posesChanged() { for (const f of app.onPoseList) f(); },
  thumbs: new Map(),
  thumb(name, pose) {          // a small picture of a pose in the current look (cached per look)
    const k = name + '|' + JSON.stringify(S.look) + '|' + (pose ? hash(JSON.stringify(pose)) : name in S.user.poses ? hash(JSON.stringify(S.user.poses[name])) : '');
    if (app.thumbs.size > 600) app.thumbs.clear();
    if (!app.thumbs.has(k)) { try { app.thumbs.set(k, svgUrl(N.render(pose || app.allPoses()[name], S.look, {lod: 'small', noGround: true, idp: 'th'}))); } catch { app.thumbs.set(k, ''); } }
    return app.thumbs.get(k);
  },
};

// ---------------------------------------------------------------- undo
let history = [], hi = -1;
const doc = () => ({pose: S.pose, look: S.look, side: S.side, anim: S.anim, key: S.key, source: S.source, name: S.name});
function commit() {
  const j = JSON.stringify(doc());
  if (j === history[hi]) return;
  history = history.slice(0, hi + 1); history.push(j);
  if (history.length > 300) history.shift();
  hi = history.length - 1;
  local.set('work', doc());
  syncAll();
}
function restore(j) {
  const d = JSON.parse(j), lookChange = JSON.stringify(d.look) !== JSON.stringify(S.look);
  Object.assign(S, {pose: d.pose, look: d.look, side: d.side, anim: d.anim, key: d.key, source: d.source, name: d.name});
  if (S.key !== null && !S.anim.keys[S.key]) S.key = null;
  S.playing = false;
  if (lookChange) lookChanged(); else { redraw(); syncAll(); }
  local.set('work', doc());
}
function undo() { if (hi > 0) restore(history[--hi]); }
function redo() { if (hi < history.length - 1) restore(history[++hi]); }

// ---------------------------------------------------------------- the pose
function setPose(p, doCommit) {
  S.pose = p;
  if (S.key !== null && S.anim.keys[S.key]) {
    const k = S.anim.keys[S.key];
    if (typeof k.pose === 'string') k.from = k.pose;
    k.pose = clone(p);
  }
  redraw();
  if (doCommit) commit(); else syncSoon();
}
function loadPose(name) {
  const p = app.allPoses()[name];
  if (!p) return;
  S.sel = null;
  if (S.key !== null && S.anim.keys[S.key]) {         // editing a keyframe: it takes this pose
    const k = S.anim.keys[S.key]; k.pose = name; delete k.from; S.pose = clone(p);
  } else {
    S.pose = clone(p); S.source = {name, user: !app.isBuiltin(name)}; S.name = app.isBuiltin(name) ? '' : name;
  }
  redraw(); commit();
}

// ---------------------------------------------------------------- what the stage shows
let anim = null;   // the animate tab's module
function shownPose() {
  if (S.tab === 'animate' && anim && (S.playing || S.key === null) && S.anim.keys.length) {
    try { return {pose: N.sampleAnim(S.anim, S.time, app.allPoses()).pose, side: S.side, live: true}; } catch (e) { return {pose: S.pose, side: S.side, err: e}; }
  }
  return {pose: S.pose, side: app.editSide(), live: false};
}

let raf = 0, checksAt = 0, checksTimer = 0;
function redraw(o = {}) {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; drawNow(o); });
}
function drawNow() {
  const sh = shownPose();
  let svg = '';
  try { svg = N.render(sh.pose, S.look, {side: sh.side, idp: 'stage_'}); $('hint').textContent = hintText(sh); }
  catch (e) { $('hint').textContent = 'This pose cannot be drawn: ' + e.message; }
  if (svg) $('fig').innerHTML = svg;
  drawHandles(sh);
  // the small sizes: at most ~8 times a second while something moves
  const now = performance.now();
  clearTimeout(checksTimer);
  if (now - checksAt > 120) { checksAt = now; drawChecks(sh); }
  else checksTimer = setTimeout(() => { checksAt = performance.now(); drawChecks(shownPose()); }, 130);
  if (anim) anim.tick();
}
function hintText(sh) {
  if (sh.live && S.playing) return '';
  if (sh.live) return 'Between keyframes. Tap a keyframe below to change it.';
  if (!S.showHandles) return '';
  if (!S.sel) return window.matchMedia('(pointer: coarse)').matches ? 'Drag a dot to move that part' : 'Drag a dot to move that part. Arrow keys nudge the picked one.';
  return '';
}

// ---------------------------------------------------------------- handles
const ovl = () => $('ovl');
const GROUP_COL = {body: 'var(--h-body)', extras: 'var(--h-extra)'};
function handleColour(H) {
  if (GROUP_COL[H.group]) return GROUP_COL[H.group];
  const scr = app.editSide() === 'R' ? flipSide(H.side) : H.side;
  return scr === 'L' ? 'var(--h-left)' : 'var(--h-right)';
}
let lastHandles = [];
function drawHandles(sh) {
  const el = ovl();
  if (sh.live || !S.showHandles) { el.innerHTML = ''; lastHandles = []; return; }
  const side = sh.side, Sk = solved(S.pose);
  const all = handles(S.pose, Sk).filter(H => S.layers[H.group]);
  lastHandles = all;
  const ctm = el.getScreenCTM(), k = ctm ? 1 / ctm.a : 1;       // pose units per screen px
  const V = q => toView(q, side), P = q => `${V(q)[0].toFixed(1)} ${V(q)[1].toFixed(1)}`;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const R = (coarse ? 9 : 7.5) * k, HIT = (coarse ? 22 : 15) * k, sw = 2.2 * k;
  let s = '';
  // the skeleton lines, faint
  const line = (pts, col) => `<path d="M${pts.map(P).join(' L')}" fill="none" stroke="${col}" stroke-width="${1.6 * k}" stroke-dasharray="${4 * k} ${3 * k}" opacity=".55" stroke-linecap="round"/>`;
  if (S.layers.body) s += line([S.pose.head, ...S.pose.spine], 'var(--h-body)');
  if (S.layers.arms && Sk) S.pose.arms.forEach((a, i) => { const A = Sk.ARMS[i]; s += line([A.s, a.e, a.grip ? A.a.h : a.h], handleColour({group: 'arms', side: a.side})); });
  if (S.layers.legs && Sk) (S.pose.legs || []).forEach(l => { s += line([l.hip || Sk.hipAt(l.side), l.knee, l.foot], handleColour({group: 'legs', side: l.side})); });
  for (const H of all) {
    const c = handleColour(H), [x, y] = V(H.p), on = S.sel === H.id;
    let g = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${HIT.toFixed(2)}" fill="transparent"/>`;
    if (H.kind === 'knob') {
      g = `<path d="M${P(H.from)} L${x.toFixed(1)} ${y.toFixed(1)}" stroke="${c}" stroke-width="${1.4 * k}" opacity=".7"/>` + g +
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(R * .78).toFixed(2)}" fill="${on ? c : 'var(--h-fill)'}" stroke="${c}" stroke-width="${sw}"/>` +
        `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(R * .28).toFixed(2)}" fill="${on ? 'var(--h-fill)' : c}"/>`;
    } else if (H.kind === 'move') {
      const w = 15 * k, hh = 9 * k;
      g += `<rect x="${(x - w).toFixed(1)}" y="${(y - hh).toFixed(1)}" width="${(2 * w).toFixed(1)}" height="${(2 * hh).toFixed(1)}" rx="${hh.toFixed(1)}" fill="${on ? c : 'var(--h-fill)'}" stroke="${c}" stroke-width="${sw}"/>` +
        `<path d="M${(x - 8 * k).toFixed(1)} ${y.toFixed(1)}h${(16 * k).toFixed(1)}M${(x - 8 * k).toFixed(1)} ${y.toFixed(1)}l${(3 * k).toFixed(1)} ${(-3 * k).toFixed(1)}M${(x - 8 * k).toFixed(1)} ${y.toFixed(1)}l${(3 * k).toFixed(1)} ${(3 * k).toFixed(1)}M${(x + 8 * k).toFixed(1)} ${y.toFixed(1)}l${(-3 * k).toFixed(1)} ${(-3 * k).toFixed(1)}M${(x + 8 * k).toFixed(1)} ${y.toFixed(1)}l${(-3 * k).toFixed(1)} ${(3 * k).toFixed(1)}" stroke="${on ? 'var(--h-fill)' : c}" stroke-width="${1.6 * k}" fill="none" stroke-linecap="round"/>`;
    } else {
      const dash = H.ghost ? ` stroke-dasharray="${2.4 * k} ${2 * k}"` : '';
      const fill = H.locked ? 'var(--line-strong)' : on ? c : 'var(--h-fill)';
      g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${R.toFixed(2)}" fill="${fill}" stroke="${H.locked ? 'var(--faint)' : c}" stroke-width="${sw}"${dash}/>`;
      if (on) g += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(R + 4 * k).toFixed(2)}" fill="none" stroke="${c}" stroke-width="${1.2 * k}" opacity=".5"/>`;
    }
    s += `<g class="h${H.locked ? ' locked' : ''}" data-id="${H.id}" role="button" aria-label="${H.label}">${g}</g>`;
  }
  // the picked handle on top
  el.innerHTML = s;
  if (S.sel) { const g = el.querySelector(`[data-id="${S.sel}"]`); if (g) el.append(g); }
}
function pointerModel(e) {
  const el = ovl(), m = el.getScreenCTM(); if (!m) return null;
  const pt = el.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const q = pt.matrixTransform(m.inverse());
  return fromView([q.x, q.y], app.editSide());
}
let dragging = null;
function setupStage() {
  const el = ovl();
  el.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-id]');
    if (!g) { if (S.sel) { S.sel = null; redraw(); syncAll(); } return; }
    e.preventDefault();
    const id = g.dataset.id, H = lastHandles.find(x => x.id === id);
    if (!H) return;
    S.sel = id;
    if (H.side && H.group === 'arms') S.handSide = H.side;
    if (H.side && H.group === 'legs') S.legSide = H.side;
    if (H.locked) { toast('This hand is holding on, so its place comes from what it holds. Change that under Hands.'); redraw(); syncAll(); return; }
    const q = pointerModel(e);
    dragging = {id, start: {pose: clone(S.pose), S: solved(S.pose), q0: H.p.slice()}, off: [q[0] - H.p[0], q[1] - H.p[1]], moved: false};
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } el.classList.add('dragging');
    redraw(); syncAll();
  });
  el.addEventListener('pointermove', e => {
    if (!dragging) return;
    const q = pointerModel(e); if (!q) return;
    const t = [q[0] - dragging.off[0], q[1] - dragging.off[1]];
    dragging.moved = true;
    setPose(drag(dragging.start, dragging.id, t, {keep: S.keep}), false);
  });
  const end = () => { if (!dragging) return; const m = dragging.moved; dragging = null; ovl().classList.remove('dragging'); if (m) commit(); else syncAll(); redraw(); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  new ResizeObserver(() => redraw()).observe($('stage'));
}
// nudge the picked point with the arrow keys (or the numbers in the panel)
export function moveSelected(dx, dy, commitNow = true) {
  if (!S.sel) return;
  const H = lastHandles.find(x => x.id === S.sel) || handles(S.pose, solved(S.pose)).find(x => x.id === S.sel);
  if (!H || H.locked) return;
  const vd = app.editSide() === 'R' ? -dx : dx;    // arrows move on screen
  const start = {pose: clone(S.pose), S: solved(S.pose), q0: H.p.slice()};
  setPose(drag(start, S.sel, [H.p[0] + vd, H.p[1] + dy], {keep: S.keep}), commitNow);
}
export function placeSelected(x, y) {
  if (!S.sel) return;
  const H = handles(S.pose, solved(S.pose)).find(q => q.id === S.sel); if (!H || H.locked) return;
  const start = {pose: clone(S.pose), S: solved(S.pose), q0: H.p.slice()};
  setPose(drag(start, S.sel, [x, y], {keep: S.keep}), true);
}
export const selectedHandle = () => (S.sel ? handles(S.pose, solved(S.pose)).find(q => q.id === S.sel) : null);

// ---------------------------------------------------------------- the check strip
function trayFor(pose) {
  if (S.tray !== 'frame') return S.tray;
  let spec = app.faceSpec(pose) || 'neutral';
  if (S.look.face === 'dots') spec = typeof spec === 'string' ? {expr: spec, bw: 0} : {...spec, bw: 0};
  return {expr: spec, tilt: Math.max(-28, Math.min(28, pose.tilt || 0))};
}
const checkImgs = {};
function buildChecks() {
  const box = $('checks');
  const strip = cls => {
    const im = n => (checkImgs[cls + n] = h('img', {alt: '', height: n}));
    return h('div', {class: 'cstrip ' + cls},
      h('figure', {}, im(104), h('figcaption', {}, '104')),
      h('figure', {}, im(48), h('figcaption', {}, '48')),
      h('figure', {}, h('div', {class: 'bar'}, im(24), im(16)), h('figcaption', {}, '24 · 16')));
  };
  const opts = [['frame', 'This face'], ...N.TRAY_STATES.map(s => [s, pretty(s)])];
  const sel = h('select', {class: 'field', style: 'height:32px;width:auto;font-size:13px', 'aria-label': 'Tray icon', on: {change: () => { S.tray = sel.value; drawChecks(shownPose()); }}},
    opts.map(([v, t]) => h('option', {value: v}, t)));
  box.append(strip('light'), strip('dark'), h('div', {class: 'checks-tray'}, h('label', {}, 'Top bar icon'), sel));
}
function drawChecks(sh) {
  try {
    const small = svgUrl(N.render(sh.pose, S.look, {side: sh.side, lod: 'small', idp: 'chk_'}));
    const tray = svgUrl(N.renderTray(trayFor(sh.pose), S.look, {mirror: sh.side === 'R', idp: 'tr_'}));
    for (const c of ['light', 'dark']) {
      checkImgs[c + 104].src = small; checkImgs[c + 48].src = small;
      checkImgs[c + 24].src = tray; checkImgs[c + 16].src = tray;
      checkImgs[c + 24].width = 24; checkImgs[c + 16].width = 16;
    }
  } catch { /* drawn on the stage with the message */ }
}

// ---------------------------------------------------------------- toolbar
let tb = {};
function buildToolbar() {
  const bar = $('toolbar');
  const b = (ic, text, title, fn) => h('button', {type: 'button', class: 'tbtn', title, 'aria-label': title, on: {click: fn}}, icon(ic), text ? h('span', {class: 't'}, text) : null);
  tb.undo = b('undo', '', 'Undo', undo);
  tb.redo = b('redo', '', 'Redo', redo);
  tb.reset = b('reset', 'Reset', 'Back to the pose you started from', resetPose);
  tb.mirror = b('flip', 'Mirror', 'Show Noodle the other way round', () => { S.side = flipSide(S.side); redraw(); commit(); });
  tb.handles = b('eye', 'Dots', 'Show or hide the dots you drag', () => { S.showHandles = !S.showHandles; redraw(); syncAll(); });
  const chip = (g, t) => h('button', {type: 'button', class: 'chip c-' + g, 'aria-pressed': 'true', title: 'Show the ' + t.toLowerCase() + ' dots', on: {click: () => { S.layers[g] = !S.layers[g]; redraw(); syncAll(); }}}, h('span', {class: 'dot'}), t);
  tb.chips = {body: chip('body', 'Body'), arms: chip('arms', 'Arms'), legs: chip('legs', 'Legs'), extras: chip('extras', 'Extras')};
  bar.append(tb.undo, tb.redo, h('span', {class: 'sep'}), tb.reset, tb.mirror, tb.handles, h('span', {class: 'sep'}), ...Object.values(tb.chips), h('span', {class: 'stage-hint', id: 'hint'}));
}
function syncToolbar() {
  tb.undo.disabled = hi <= 0; tb.redo.disabled = hi >= history.length - 1;
  tb.mirror.classList.toggle('on', S.side === 'R'); tb.mirror.setAttribute('aria-pressed', S.side === 'R');
  tb.handles.classList.toggle('on', S.showHandles); tb.handles.querySelector('.ic').innerHTML = (S.showHandles ? icon('eye') : icon('eyeOff')).innerHTML;
  for (const [g, c] of Object.entries(tb.chips)) { c.classList.toggle('on', S.layers[g]); c.setAttribute('aria-pressed', S.layers[g]); c.disabled = !S.showHandles; }
  const src = sourcePose();
  tb.reset.disabled = !src || JSON.stringify(src) === JSON.stringify(S.pose);
}
// the pose the one on the stage started from
function sourcePose() {
  if (S.key !== null) { const k = S.anim.keys[S.key]; if (!k) return null; const n = typeof k.pose === 'string' ? k.pose : k.from; return n ? app.allPoses()[n] || null : null; }
  return S.source && S.source.name ? app.allPoses()[S.source.name] || null : null;
}
function resetPose() {
  const p = sourcePose(); if (!p) return;
  if (S.key !== null) { const k = S.anim.keys[S.key]; const n = typeof k.pose === 'string' ? k.pose : k.from; k.pose = n; delete k.from; S.pose = clone(p); redraw(); commit(); return; }
  setPose(clone(p), true);
}

// ---------------------------------------------------------------- banner (editing a keyframe)
function syncBanner() {
  const b = $('banner');
  if (S.key === null || !S.anim.keys[S.key]) { b.hidden = true; return; }
  b.hidden = false;
  const k = S.anim.keys[S.key], nm = typeof k.pose === 'string' ? pretty(k.pose) : k.from ? pretty(k.from) + ', changed' : 'its own pose';
  b.replaceChildren(icon('film'), h('span', {class: 'grow'}, `Changing keyframe ${S.key + 1} of ${S.anim.name || 'the animation'} (${nm})`),
    h('button', {type: 'button', class: 'btn', style: 'min-height:34px', on: {click: () => { S.key = null; S.sel = null; redraw(); syncAll(); }}}, 'Done'));
}

// ---------------------------------------------------------------- look
function buildLook() {
  const L = S.look, set = patch => app.setLook(patch);
  const c = [];
  c.push(seg({label: 'Face', options: Object.entries(N.FACES).map(([k, F]) => [k, F.name]), get: () => L.face || 'dots', set: v => set({face: v})}));
  c.push(seg({label: 'On top of the head', options: Object.entries(N.HEAD_TOPS).map(([k, T]) => [k, T.name || pretty(k)]), get: () => (typeof L.top === 'object' ? L.top.style : L.top || 'bare'), set: v => set({top: v})}));
  // skin swatches
  const sws = [['', "Outfit's own", 'conic-gradient(#ffc95c 0 25%, #9fd872 0 50%, #ff8d6e 0 75%, #77707f 0)'], ...Object.entries(N.SKINS).map(([k, s]) => [k, s.name, s.body])];
  const swBtns = sws.map(([k, name, bg]) => h('button', {type: 'button', class: 'sw', title: name, 'aria-label': 'Skin: ' + name, style: `background:${bg}`, on: {click: () => set({skin: k || undefined})}}));
  const skinCtl = {el: h('div', {class: 'ctl'}, h('div', {class: 'ctl-label'}, 'Skin'), h('div', {class: 'swatches'}, swBtns)),
    sync: () => swBtns.forEach((b, i) => { const on = (S.look.skin || '') === sws[i][0]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); })};
  c.push(skinCtl);
  const outSel = h('select', {class: 'field', 'aria-label': 'Outfit', on: {change: () => set({outfit: outSel.value})}}, Object.entries(N.OUTFITS).map(([k, o]) => h('option', {value: k}, o.name)));
  c.push({el: h('div', {class: 'ctl'}, h('label', {class: 'ctl-label'}, 'Outfit'), outSel), sync: () => { outSel.value = S.look.outfit || 'desk'; }});
  const hatOpts = [['outfit', "Outfit's own"], ['none', 'No hat'], ...Object.keys(N.HATS).map(k => [k, k === 'chef' ? "Chef's hat" : pretty(k)])];
  c.push(seg({label: 'Hat', options: hatOpts, get: () => (S.look.hat === undefined ? 'outfit' : S.look.hat === null ? 'none' : S.look.hat.style),
    set: v => set({hat: v === 'outfit' ? undefined : v === 'none' ? null : {style: v, colour: v === 'beanie' ? '#ff6f61' : undefined}})}));
  const sec = section('Look', !window.matchMedia('(max-width: 960px)').matches, ...c.map(x => x.el));
  $('look').append(sec);
  app.syncs.push(...c.map(x => x.sync));
}
function lookChanged() {
  app.thumbs.clear();
  for (const f of app.onLook) f();
  redraw(); syncAll();
}

// ---------------------------------------------------------------- tabs
function setTab(t) {
  if (S.playing) anim && anim.stop();
  S.tab = t;
  for (const b of document.querySelectorAll('.tab')) b.setAttribute('aria-selected', b.dataset.tab === t);
  $('panel-pose').hidden = t !== 'pose';
  $('panel-animate').hidden = t !== 'animate';
  $('panel-wardrobe').hidden = t !== 'wardrobe';
  $('timeline').hidden = t !== 'animate';
  local.set('tab', t);
  redraw(); syncAll();
}
function buildWardrobe() {
  $('panel-wardrobe').append(h('div', {class: 'placeholder'},
    icon('edit'), h('h3', {}, 'Wardrobe is coming next'),
    h('p', {}, 'This is where tops, trousers, shoes and hats will be made and changed. For now, pick one of the ready outfits under Look.')));
}

// ---------------------------------------------------------------- syncing controls
let syncT = 0;
function syncSoon() { if (!syncT) syncT = requestAnimationFrame(() => { syncT = 0; syncAll(); }); }
function syncAll() {
  for (const f of app.syncs) { try { f(); } catch (e) { console.warn(e); } }
  syncToolbar(); syncBanner();
}

// ---------------------------------------------------------------- theme
function buildTheme() {
  const btn = $('theme'), order = ['auto', 'light', 'dark'];
  let mode = local.get('theme', 'auto');
  const apply = () => {
    if (mode === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = mode;
    btn.innerHTML = icon(mode === 'dark' ? 'moon' : mode === 'light' ? 'sun' : 'auto').outerHTML;
    btn.title = mode === 'auto' ? 'Colours follow the system (tap for light)' : mode === 'light' ? 'Light (tap for dark)' : 'Dark (tap to follow the system)';
    btn.setAttribute('aria-label', btn.title);
    redraw();
  };
  btn.addEventListener('click', () => { mode = order[(order.indexOf(mode) + 1) % 3]; local.set('theme', mode); apply(); });
  apply();
}
function showWhere() {
  const w = $('where');
  if (app.store.server) { w.className = 'where folder'; w.replaceChildren(icon('folder'), h('span', {class: 'txt'}, 'Saving to the project folder')); w.title = 'Poses, animations and exports are saved in noodle/user/'; }
  else { w.className = 'where'; w.replaceChildren(icon('browser'), h('span', {class: 'txt'}, 'Saving in this browser')); w.title = 'The studio server is not running, so work is kept in this browser. Use Download to keep a copy.'; }
}

// ---------------------------------------------------------------- keyboard
function keys() {
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
    if (typing) return;
    if (e.key === ' ' && S.tab === 'animate' && anim) { e.preventDefault(); anim.toggle(); return; }
    if (e.key === 'Escape' && S.sel) { S.sel = null; redraw(); syncAll(); return; }
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
    if (d && S.sel && document.activeElement.type !== 'range') { e.preventDefault(); const m = e.shiftKey ? 5 : 1; moveSelected(d[0] * m, d[1] * m); }
  });
}

// ---------------------------------------------------------------- start
async function start() {
  app.store = await connect();
  try {
    const all = await app.store.loadAll();
    S.user.poses = all.poses || {}; S.user.animations = all.animations || {};
    app.localOnly = all.localOnly; app.browserCopy = all.browser;
  } catch (e) { toast('Could not read the saved work: ' + e.message, 'bad'); }
  const w = local.get('work', null);
  if (w && w.pose && w.pose.spine) {
    Object.assign(S, {pose: w.pose, look: w.look || S.look, side: w.side || 'L', anim: w.anim || S.anim, key: null, source: w.source || S.source, name: w.name || ''});
  }
  buildTheme(); showWhere(); buildToolbar(); buildChecks(); buildLook(); setupStage(); keys();
  buildPosePanels(app);
  anim = buildAnimate(app, {$, undo, redo});
  buildWardrobe();
  for (const b of document.querySelectorAll('.tab')) b.addEventListener('click', () => setTab(b.dataset.tab));
  history = []; hi = -1; commit();
  setTab(local.get('tab', 'pose'));
  window.addEventListener('beforeunload', () => local.set('work', doc()));
}
start().catch(e => { console.error(e); document.body.prepend(h('div', {style: 'padding:12px;background:#fdd;color:#600'}, 'Noodle Studio could not start: ' + e.message)); });
