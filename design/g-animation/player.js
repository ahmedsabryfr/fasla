/* Live Noodle demos for the animation proposal (DOM side).

     import {mountDemo, mountAll} from './player.js';
     mountDemo(el, 'wave', {mode: 'both'});     // one demo into an element
     mountAll(document);                        // every <div data-demo="idle"> (data-mode, data-look optional)

   mountDemo(el, name, options) -> controller {play(), pause(), setMode(m), setSpeed(1 | .25), step(±1), destroy(), stats}
     name      a key of ANIMS (anims.js) or of options.anims
     options   mode 'smooth' | 'old' | 'both' (default 'smooth'), look (rig look, default {face:'dots', top:'bare',
               outfit:'desk'}), seed, anims, poses, controls (default true), caption (default true)

   Every animation frame the smooth pane asks motion.js for the pose at the current time and renders the rig into an
   inline SVG (requestAnimationFrame, so it runs at the display's refresh rate). The old-way pane plays the same
   animation the way the apps do today: only the key poses, each held for its hold + move and then swapped.
   It pauses off screen (IntersectionObserver) and in a hidden tab, and honours prefers-reduced-motion (a still pose
   that still blinks now and then, a note, and a "Play anyway" button).

   The smooth pane applies each frame's `body` (motion.js) as a CSS transform about the feet on a wrapper around the
   figure, and draws the ground shadow in a static layer under it, the way GNOME applies it to the actor. When a frame's
   pose and opts equal the previous frame's, the SVG is not redrawn: only the transform moves.

   Inspecting: a 0.25x button (slow motion) and one-frame back / forward buttons (a 60 fps frame; stepping pauses); the
   readout shows the time and frame number in the loop.

   For tests: window.__noodleDemos = [{name, mode, fps, drawsPerSec, msPerFrame, frames, playing}] (live; msPerFrame =
   average ms of frameAt + render + DOM swap per new drawing) and data-fps on each demo root.
   options.bodyOnly: true plays what the GNOME baker gets with bodyOnly (no rig-level breath). */
import {render} from '../f-character-25d/noodle/index.js';
import {SHADOW_INK} from '../f-character-25d/noodle/kit.js';
import {ANIMS} from './anims.js';
import {compile, frameAt, keyFrameAt} from './motion.js';

const DEFAULT_LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};
const MODES = [['smooth', 'Smooth (60 fps)'], ['old', 'Old way'], ['both', 'Side by side']];
let uid = 0;

const CSS = `
.nd-demo{--nd-bg:var(--card,#fff);--nd-ink:var(--ink,#1d1a1c);--nd-muted:var(--muted,#6b6468);--nd-line:var(--line,#e3dde0);
  --nd-accent:var(--accent,#d9573f);--nd-stage:var(--bg,#f6f3f1);
  font:14px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--nd-ink);background:var(--nd-bg);
  border:1px solid var(--nd-line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px;
  max-width:100%;box-sizing:border-box;min-width:0}
@media (prefers-color-scheme:dark){.nd-demo{--nd-bg:var(--card,#1f1b1e);--nd-ink:var(--ink,#f2ecef);--nd-muted:var(--muted,#a79ea3);
  --nd-line:var(--line,#3a3337);--nd-accent:var(--accent,#ff8a6e);--nd-stage:var(--bg,#151214)}}
:root[data-theme="light"] .nd-demo{--nd-bg:var(--card,#fff);--nd-ink:var(--ink,#1d1a1c);--nd-muted:var(--muted,#6b6468);--nd-line:var(--line,#e3dde0);--nd-accent:var(--accent,#d9573f);--nd-stage:var(--bg,#f6f3f1)}
:root[data-theme="dark"] .nd-demo{--nd-bg:var(--card,#1f1b1e);--nd-ink:var(--ink,#f2ecef);--nd-muted:var(--muted,#a79ea3);--nd-line:var(--line,#3a3337);--nd-accent:var(--accent,#ff8a6e);--nd-stage:var(--bg,#151214)}
.nd-demo *{box-sizing:border-box}
.nd-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}
.nd-title{font-weight:650;font-size:15px;margin:0}
.nd-blurb{color:var(--nd-muted);font-size:13px;margin:0}
.nd-stage{position:relative;display:flex;justify-content:center;gap:8px;background:var(--nd-stage);border-radius:10px;padding:8px 4px 4px;min-width:0}
.nd-resume{position:absolute;left:50%;top:10px;transform:translateX(-50%);font:inherit;font-size:13px;color:var(--nd-ink);background:var(--nd-bg);border:1px solid var(--nd-line);border-radius:999px;padding:6px 14px;min-height:32px;cursor:pointer;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.12)}
.nd-resume:hover{border-color:var(--nd-accent)}
.nd-resume:focus-visible{outline:2px solid var(--nd-accent);outline-offset:2px}
.nd-resume[hidden]{display:none}
.nd-pane{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:0;flex:0 1 auto}
.nd-pane[hidden]{display:none}
.nd-fig{height:clamp(170px,56vw,250px);aspect-ratio:200/262;max-width:100%;contain:strict}
.nd-demo[data-mode="both"] .nd-fig{height:clamp(150px,52vw,240px)}
.nd-fig{position:relative}
.nd-fig svg{display:block;width:100%;height:100%}
.nd-fig .nd-ground,.nd-fig .nd-body{position:absolute;inset:0}
.nd-body{will-change:transform}
.nd-label{font-size:12px;color:var(--nd-muted);text-align:center}
.nd-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.nd-seg{display:inline-flex;flex-wrap:wrap;border:1px solid var(--nd-line);border-radius:999px;padding:2px;margin:0;min-width:0}
.nd-seg legend{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.nd-seg label{position:relative;display:inline-flex;align-items:center;cursor:pointer;border-radius:999px;padding:4px 10px;font-size:13px;color:var(--nd-muted);white-space:nowrap}
.nd-seg input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.nd-seg label:has(input:checked){background:var(--nd-accent);color:#fff}
.nd-seg label:has(input:focus-visible){outline:2px solid var(--nd-accent);outline-offset:2px}
.nd-btn{font:inherit;font-size:13px;color:var(--nd-ink);background:transparent;border:1px solid var(--nd-line);border-radius:999px;padding:4px 12px;cursor:pointer;min-height:30px}
.nd-btn:hover{border-color:var(--nd-accent)}
.nd-btn:focus-visible{outline:2px solid var(--nd-accent);outline-offset:2px}
.nd-read{font:12px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--nd-muted);display:flex;flex-wrap:wrap;gap:2px 12px}
.nd-read b{color:var(--nd-ink);font-weight:600}
.nd-note{font-size:13px;color:var(--nd-muted);display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.nd-note[hidden]{display:none}
`;
function injectCss(doc) {
  if (doc.getElementById('nd-demo-css')) return;
  const s = doc.createElement('style'); s.id = 'nd-demo-css'; s.textContent = CSS; doc.head.appendChild(s);
}
const h = (doc, tag, attrs = {}, kids = []) => {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids) if (c) e.appendChild(c);
  return e;
};
function registry() {
  const w = typeof window !== 'undefined' ? window : {};
  if (!w.__noodleDemos) w.__noodleDemos = [];
  return w.__noodleDemos;
}
const reducedQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null);

export function mountDemo(el, name, options = {}) {
  const doc = el.ownerDocument || document;
  injectCss(doc);
  const anims = options.anims || ANIMS, anim = anims[name];
  if (!anim) throw new Error('no animation ' + name);
  const look = options.look || DEFAULT_LOOK, face = (typeof look === 'object' && look.face) || 'dots';
  const C = compile(anim, {poses: options.poses, seed: options.seed});
  const id = ++uid, title = options.title || anim.title || name;
  const vb = anim.viewBox ? {viewBox: anim.viewBox} : {};
  const aspect = anim.viewBox ? anim.viewBox.split(/[\s,]+/).map(Number) : [0, -12, 200, 262];
  let mode = MODES.some(m => m[0] === options.mode) ? options.mode : 'smooth';

  // ---------------------------------------------------------------- DOM
  el.textContent = '';
  const root = h(doc, 'section', {class: 'nd-demo', 'data-demo-root': name, 'data-mode': mode, 'data-fps': '0', 'aria-label': `${title}: animation demo`});
  const figStyle = `aspect-ratio:${aspect[2]}/${aspect[3]}`;
  const figS = h(doc, 'div', {class: 'nd-fig', style: figStyle, role: 'img', 'aria-label': `Noodle, ${title.toLowerCase()}, smooth animation`});
  const figO = h(doc, 'div', {class: 'nd-fig', style: figStyle, role: 'img', 'aria-label': `Noodle, ${title.toLowerCase()}, key poses only`});
  const paneS = h(doc, 'div', {class: 'nd-pane'}, [figS, h(doc, 'div', {class: 'nd-label', text: 'Smooth (60 fps)'})]);
  const paneO = h(doc, 'div', {class: 'nd-pane'}, [figO, h(doc, 'div', {class: 'nd-label', text: 'Old way (key poses)'})]);
  // a demo that is not playing says so over the figure (another demo on screen has the frame budget, or it was paused)
  const resume = h(doc, 'button', {type: 'button', class: 'nd-resume', hidden: true, text: 'Paused · tap to play', 'aria-label': `Play the ${title.toLowerCase()} animation`, onclick: () => play(true)});
  const stage = h(doc, 'div', {class: 'nd-stage'}, [paneS, paneO, resume]);
  const seg = h(doc, 'fieldset', {class: 'nd-seg'}, [h(doc, 'legend', {text: `Playback style for ${title}`})]);
  for (const [m, label] of MODES) {
    const input = h(doc, 'input', {type: 'radio', name: `nd-mode-${id}`, value: m, onchange: () => setMode(m)});
    if (m === mode) input.checked = true;
    seg.appendChild(h(doc, 'label', {}, [input, doc.createTextNode(label)]));
  }
  const playBtn = h(doc, 'button', {type: 'button', class: 'nd-btn', 'aria-pressed': 'false', onclick: () => (state.playing ? pause(true) : play(true))});
  // inspecting: quarter speed, and one 60 fps frame back / forward (stepping pauses)
  const slowBtn = h(doc, 'button', {type: 'button', class: 'nd-btn', 'aria-pressed': 'false', text: '0.25×', title: 'Quarter speed', onclick: () => setSpeed(state.speed === 1 ? .25 : 1)});
  const backBtn = h(doc, 'button', {type: 'button', class: 'nd-btn', text: '◀ frame', 'aria-label': `One frame back in the ${title.toLowerCase()} animation`, onclick: () => step(-1)});
  const fwdBtn = h(doc, 'button', {type: 'button', class: 'nd-btn', text: 'frame ▶', 'aria-label': `One frame forward in the ${title.toLowerCase()} animation`, onclick: () => step(1)});
  const read = h(doc, 'div', {class: 'nd-read', 'aria-label': 'Frame rate and draw cost'});
  const rFps = h(doc, 'span'), rDraw = h(doc, 'span'), rMs = h(doc, 'span'), rT = h(doc, 'span', {'data-time': ''});
  read.append(rFps, rDraw, rMs, rT);
  const noteBtn = h(doc, 'button', {type: 'button', class: 'nd-btn', text: 'Play anyway', onclick: () => { state.forced = true; note.hidden = true; play(true); }});
  const note = h(doc, 'div', {class: 'nd-note', hidden: true}, [h(doc, 'span', {text: 'Your system asks for reduced motion, so this shows a still pose.'}), noteBtn]);
  const kids = [];
  if (options.caption !== false) kids.push(h(doc, 'div', {class: 'nd-head'}, [h(doc, 'h3', {class: 'nd-title', text: title}), anim.blurb ? h(doc, 'p', {class: 'nd-blurb', text: anim.blurb}) : null]));
  kids.push(stage);
  if (options.controls !== false) kids.push(h(doc, 'div', {class: 'nd-bar'}, [seg, playBtn, slowBtn, backBtn, fwdBtn]), read);
  kids.push(note);
  for (const k of kids) root.appendChild(k);
  el.appendChild(root);

  // ---------------------------------------------------------------- state and stats
  const stats = {name, mode, speed: 1, t: 0, fps: 0, drawsPerSec: 0, msPerFrame: 0, frames: 0, playing: false};
  registry().push(stats);
  const state = {speed: 1, playing: false, wanted: true, visible: true, hidden: doc.visibilityState === 'hidden', forced: false, t: 0, last: 0, raf: 0, oldKey: -1};
  const ticks = [], draws = [], costs = [];
  const oldCache = new Map();
  // a measuring harness can set window.__noodleTrace = [] to get every smooth frame's costs
  const trace = typeof window !== 'undefined' && Array.isArray(window.__noodleTrace) ? window.__noodleTrace : null;
  const idpS = `nd${id}s_`, idpO = `nd${id}o_`;
  const trim = (arr, now, span = 1000) => { while (arr.length && arr[0] < now - span) arr.shift(); };
  const avg = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

  // the smooth pane: a static ground layer (the shadow stays on the floor), and the figure in a wrapper that takes
  // the frame's `body` transform about the feet, exactly as GNOME applies it to the actor
  const [vbX, vbY, vbW, vbH] = aspect;
  const gid = `nd${id}g`;
  figS.innerHTML = `<svg class="nd-ground" viewBox="${aspect.join(' ')}" aria-hidden="true"><defs><radialGradient id="${gid}"><stop offset="0" stop-color="${SHADOW_INK}" stop-opacity=".42"/><stop offset=".6" stop-color="${SHADOW_INK}" stop-opacity=".2"/><stop offset="1" stop-color="${SHADOW_INK}" stop-opacity="0"/></radialGradient></defs><ellipse fill="url(#${gid})"/><g fill="${SHADOW_INK}"></g></svg><div class="nd-body"></div>`;
  const gSoft = figS.querySelector('ellipse'), gContacts = figS.querySelector('.nd-ground g'), bodyEl = figS.querySelector('.nd-body');
  bodyEl.style.transformOrigin = `50% ${((240 - vbY) / vbH * 100).toFixed(3)}%`;
  let lastKey = '', lastContacts = '';
  // returns true when the figure had to be drawn again (false: same drawing, only the body transform moved)
  function show(f, extraOpts = {}) {
    const b = f.body, sh = f.shadow, lift = Math.max(0, -b.ty), k = Math.max(0, 1 - lift / 70);
    const mx = x => (100 + (x - 100) * b.sx + b.tx).toFixed(2);
    gSoft.setAttribute('cx', mx(sh.cx)); gSoft.setAttribute('cy', sh.cy);
    gSoft.setAttribute('rx', (sh.rx * b.sx * (.7 + .3 * k)).toFixed(2)); gSoft.setAttribute('ry', (sh.ry * (.7 + .3 * k)).toFixed(2));
    gSoft.setAttribute('opacity', k.toFixed(3));
    const ck = Math.max(0, 1 - lift / 3);
    const cs = ck > 0 ? sh.contacts.map(c => `<ellipse cx="${mx(c.x)}" cy="240" rx="${(c.rx * b.sx).toFixed(2)}" ry="${c.ry}" opacity="${(.35 * ck).toFixed(3)}"/>`).join('') : '';
    if (cs !== lastContacts) { gContacts.innerHTML = cs; lastContacts = cs; }
    bodyEl.style.transform = `translate(${(b.tx / vbW * 100).toFixed(3)}%, ${(b.ty / vbH * 100).toFixed(3)}%) rotate(${b.rot}deg) scale(${b.sx}, ${b.sy})`;
    const opts = {...f.opts, ...extraOpts, idp: idpS, noGround: true, ...vb};
    const key = JSON.stringify(f.pose) + JSON.stringify(opts);
    if (key === lastKey) return false;
    lastKey = key;
    bodyEl.innerHTML = render(f.pose, look, opts);
    return true;
  }
  function drawSmooth(t, now) {
    const t0 = performance.now();
    const f = frameAt(C, t, {face, bodyOnly: options.bodyOnly});
    const drawn = show(f);
    const t1 = performance.now();
    if (trace) trace.push({demo: name, t: now, ms: t1 - t0, drawn});
    if (drawn) { costs.push(t1 - t0); if (costs.length > 120) costs.shift(); draws.push(now); stats.frames++; }
  }
  function drawOld(t, now) {
    const f = keyFrameAt(C, t);
    if (f.key === state.oldKey) return;
    state.oldKey = f.key;
    let svg = oldCache.get(f.key);
    if (!svg) { svg = render(f.pose, look, {idp: idpO, ...vb}); oldCache.set(f.key, svg); }
    figO.innerHTML = svg;
    if (mode === 'old') { draws.push(now); stats.frames++; }
  }
  function drawStill() {
    // reduced motion: the longest-held key, blink allowed
    let best = 0; C.keys.forEach((k, i) => { if (k.hold > C.keys[best].hold) best = i; });
    const t = anim.still !== undefined ? anim.still : C.keys[best].start + C.keys[best].hold * .5;
    const f = frameAt({...C, blinks: {period: 0, at: []}, glances: {period: 0, list: []}}, t, {face});
    state.still = f; lastKey = '';
    show(f);
    figO.innerHTML = render(keyFrameAt(C, t).pose, look, {idp: idpO, ...vb});
  }
  function updateReadout(now, force) {
    trim(ticks, now); trim(draws, now);
    stats.fps = ticks.length > 1 ? Math.round((ticks.length - 1) * 1000 / (ticks[ticks.length - 1] - ticks[0]) * 10) / 10 : 0;
    stats.drawsPerSec = draws.length;
    stats.msPerFrame = Math.round(avg(costs) * 100) / 100;
    stats.mode = mode; stats.playing = state.playing;
    root.setAttribute('data-fps', String(stats.fps));
    if (!force && now - (state.lastRead || 0) < 250) return;
    state.lastRead = now;
    rFps.innerHTML = `screen <b>${state.playing ? Math.round(stats.fps) : 0}</b> fps`;
    rDraw.innerHTML = `new drawings <b>${state.playing ? stats.drawsPerSec : 0}</b>/s`;
    rMs.innerHTML = mode === 'old' ? 'rig <b>cached</b> (key poses only)' : `rig <b>${stats.msPerFrame.toFixed(1)}</b> ms/drawing`;
    const lt = C.L > 0 ? ((state.t % C.L) + C.L) % C.L : 0;
    rT.innerHTML = `t <b>${Math.round(lt)}</b> ms · frame <b>${Math.round(lt * 60 / 1000)}</b>${state.speed !== 1 ? ' · <b>0.25×</b>' : ''}`;
  }
  function tick(now) {
    if (!state.playing) return;
    state.t += Math.min(100, now - state.last) * state.speed; state.last = now; stats.t = state.t;
    ticks.push(now);
    if (mode !== 'old') drawSmooth(state.t, now);
    if (mode !== 'smooth') drawOld(state.t, now);
    updateReadout(now);
    state.raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- play / pause
  const reduced = reducedQuery();
  const canRun = () => state.wanted && state.visible && !state.hidden && (state.forced || !(reduced && reduced.matches));
  function sync() {
    const run = canRun();
    if (run && !state.playing) {
      state.playing = true; state.last = performance.now(); state.oldKey = -1; ticks.length = 0; draws.length = 0;
      state.raf = requestAnimationFrame(tick);
    } else if (!run && state.playing) {
      state.playing = false; cancelAnimationFrame(state.raf);
    }
    stats.playing = state.playing; if (!state.playing) { stats.fps = 0; stats.drawsPerSec = 0; }
    const showPlay = !state.playing;
    playBtn.textContent = showPlay ? 'Play' : 'Pause';
    playBtn.setAttribute('aria-label', `${showPlay ? 'Play' : 'Pause'} the ${title.toLowerCase()} animation`);
    playBtn.setAttribute('aria-pressed', String(!showPlay));
    note.hidden = !(reduced && reduced.matches && !state.forced);
    resume.hidden = state.playing || !note.hidden || state.stepped;
    if (!state.playing) updateReadout(performance.now(), true);
  }
  function play(user) {
    state.wanted = true; state.stepped = false; if (user && reduced && reduced.matches) state.forced = true;
    if (user && group) group.prefer(member); else sync();
  }
  function pause() { state.wanted = false; sync(); }
  function setSpeed(v) {
    state.speed = v; stats.speed = v;
    slowBtn.setAttribute('aria-pressed', String(v !== 1));
    updateReadout(performance.now(), true);
  }
  function step(dir) {
    state.stepped = true;   // inspecting frame by frame: no "tap to play" over the figure
    if (state.playing || state.wanted) pause();
    state.still = null;   // the still-pose blinker must not draw over a stepped frame
    state.t = Math.round((state.t + dir * 1000 / 60) * 1000) / 1000;
    const now = performance.now();
    if (mode !== 'old') { lastKey = ''; drawSmooth(state.t, now); }
    if (mode !== 'smooth') { state.oldKey = -1; drawOld(state.t, now); }
    stats.t = state.t;
    updateReadout(now, true);
  }
  function setMode(m) {
    mode = m; stats.mode = m; root.setAttribute('data-mode', m);
    paneS.hidden = m === 'old'; paneO.hidden = m === 'smooth';
    state.oldKey = -1; draws.length = 0; costs.length = 0;
    for (const i of seg.querySelectorAll('input')) i.checked = i.value === m;
    if (!state.playing) drawStill(); else if (m !== 'smooth') drawOld(state.t, performance.now());
  }

  // options.group (from makeGroup): only the most visible demo of the group plays, so several demos on one screen don't
  // split the frame budget between them; the others show a still pose and a "Paused · tap to play" button
  const group = options.group;
  const member = {ratio: 0, set(v) { state.visible = v; sync(); }};
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => {
    for (const e of es) { member.ratio = e.isIntersecting ? e.intersectionRatio : 0; if (!group) state.visible = e.isIntersecting; }
    if (group) group.update(); else sync();
  }, {rootMargin: '80px', threshold: [0, .2, .4, .6, .8, 1]}) : null;
  if (group) group.add(member);
  if (io) io.observe(root);
  const onVis = () => { state.hidden = doc.visibilityState === 'hidden'; sync(); };
  doc.addEventListener('visibilitychange', onVis);
  const onReduced = () => sync();
  if (reduced && reduced.addEventListener) reduced.addEventListener('change', onReduced);
  // the still pose still blinks now and then (reduced motion allows small, quick changes)
  const blinkTimer = setInterval(() => {
    if (state.playing || !state.still || state.hidden || !state.visible) return;
    const t0 = performance.now();
    const step = now => {
      const d = now - t0, b = d < 45 ? d / 45 : d < 70 ? 1 : Math.max(0, 1 - (d - 70) / 75);
      if (!state.playing) show(state.still, {blink: b});
      if (d < 150 && !state.playing) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, 4200);

  setMode(mode);
  drawStill();
  sync();

  function destroy() {
    pause(); if (io) io.disconnect(); clearInterval(blinkTimer); if (group) group.remove(member);
    doc.removeEventListener('visibilitychange', onVis);
    if (reduced && reduced.removeEventListener) reduced.removeEventListener('change', onReduced);
    const R = registry(), i = R.indexOf(stats); if (i >= 0) R.splice(i, 1);
    root.remove();
  }
  return {play: () => play(true), pause, setMode, setSpeed, step, destroy, stats, compiled: C, root};
}

/* makeGroup(): demos mounted with the same {group} play one at a time: the most visible one, or the one last played by
   hand while it stays on screen. (Playing every visible demo at once was tried: two or three together pulled each
   one down to 32-44 fps in headless Chrome, which defeats a page about 60 fps.) The others show a still pose with a
   "Paused · tap to play" button over it, so a still demo does not look broken. */
export function makeGroup() {
  const members = new Set();
  let preferred = null;
  const pick = () => {
    if (preferred && preferred.ratio > 0) return preferred;
    preferred = null;
    let best = null; for (const m of members) if (m.ratio > 0 && (!best || m.ratio > best.ratio)) best = m;
    return best;
  };
  const update = () => { const a = pick(); for (const m of members) m.set(m === a); };
  return {add: m => members.add(m), remove: m => { members.delete(m); update(); }, update, prefer: m => { preferred = m; update(); }};
}

/* mountAll(scope): mounts every [data-demo] element under scope (data-mode="smooth|old|both" optional,
   data-look='{"top":"strands"}' optional JSON merged over the default look, data-body-only="1" optional). Returns the
   controllers. */
export function mountAll(scope = document, options = {}) {
  return [...scope.querySelectorAll('[data-demo]')].map(el => {
    let look = options.look;
    if (el.dataset.look) { try { look = {...DEFAULT_LOOK, ...JSON.parse(el.dataset.look)}; } catch (e) { /* ignore a bad look */ } }
    return mountDemo(el, el.dataset.demo, {...options, ...(el.dataset.mode ? {mode: el.dataset.mode} : {}), ...(look ? {look} : {}), ...(el.dataset.bodyOnly ? {bodyOnly: true} : {})});
  });
}
export {ANIMS};
