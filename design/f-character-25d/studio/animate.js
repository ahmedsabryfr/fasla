/* The Animate tab: the timeline (keyframes, play, scrub), each keyframe's timing, saving and exporting frames. */
import {h, icon, slider, seg, check, section, toast, textDialog, confirmDialog} from './ui.js';
import {clone} from './edit.js';
import {download} from './store.js';
import {zip} from './zip.js';

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/;
const BAD_SVG = [/<script/i, /filter/i, /style=/i, /<style/i, /@keyframes/i, /<animate/i, /<set\b/i, /mix-blend/i, /<image/i, /href="(?!#)/i, /url\((?!#)/i, /<foreignObject/i];
const EASE_NAMES = [['smooth', 'Smooth'], ['linear', 'Steady'], ['in', 'Start slow'], ['out', 'End slow'], ['step', 'Jump']];
const secs = ms => (ms / 1000).toFixed(ms % 100 ? 2 : 1).replace(/\.?0+$/, '') + ' s';
const slug = s => (s || 'animation').trim().replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'animation';

export function buildAnimate(app, {$}) {
  const {N, S} = app;
  const tl = $('timeline'), root = $('panel-animate');
  const sync = f => { app.syncs.push(f); return f; };
  const ctl = c => { sync(c.sync); return c.el; };
  const total = () => N.animDuration(S.anim);
  const keyStart = i => S.anim.keys.slice(0, i).reduce((s, k) => s + (+k.hold || 0) + (+k.move || 0), 0);
  const keyPose = k => (typeof k.pose === 'string' ? app.allPoses()[k.pose] : k.pose);
  const keyName = k => (typeof k.pose === 'string' ? app.pretty(k.pose) : k.from ? app.pretty(k.from) + '*' : 'Own pose');

  // ================================================================ player
  let rafId = 0, last = 0;
  function play() {
    if (!S.anim.keys.length) return;
    S.key = null; S.sel = null; S.playing = true;
    if (!S.anim.loop && S.time >= total() - 1) S.time = 0;
    last = performance.now();
    const step = t => {
      if (!S.playing) return;
      S.time += Math.min(100, t - last); last = t;
      const T = total();
      if (S.anim.loop) S.time = T > 0 ? S.time % T : 0;
      else if (S.time >= T) { S.time = T; stop(); return; }
      app.redraw();
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    app.redraw(); app.sync();
  }
  function stop() { S.playing = false; cancelAnimationFrame(rafId); app.redraw(); app.sync(); }
  const toggle = () => (S.playing ? stop() : play());
  function selectKey(i) {
    if (S.playing) stop();
    const k = S.anim.keys[i]; if (!k) return;
    const p = keyPose(k); if (!p) { toast('This keyframe\'s pose is missing', 'bad'); return; }
    S.key = i; S.sel = null; S.pose = clone(p); S.time = keyStart(i);
    app.redraw(); app.sync();
  }

  // ================================================================ timeline
  const playBtn = h('button', {type: 'button', class: 'play', 'aria-label': 'Play', on: {click: toggle}});
  const clock = h('div', {class: 'clock'});
  const scrub = h('input', {type: 'range', class: 'scrub', min: 0, max: 1000, step: 10, value: 0, 'aria-label': 'Time', on: {input: () => {
    if (S.playing) stop();
    S.key = null; S.sel = null; S.time = +scrub.value; app.redraw(); app.sync();
  }}});
  const track = h('div', {class: 'track'});
  const tools = h('div', {class: 'keytools'});
  tl.append(h('div', {class: 'transport'}, playBtn, clock, scrub), track, tools);

  let sig = '';
  function buildTrack() {
    const s = JSON.stringify([S.anim.keys, S.anim.loop, S.key, S.look, Object.keys(S.user.poses)]);
    if (s === sig) return; sig = s;
    const K = S.anim.keys, kids = [];
    K.forEach((k, i) => {
      let src = ''; try { src = app.thumb('key', N.resolveKeyPose(k, app.allPoses())); } catch { /* missing pose */ }
      kids.push(h('button', {type: 'button', class: 'key' + (S.key === i ? ' on' : ''), 'data-k': i, 'aria-label': `Keyframe ${i + 1}: ${keyName(k)}`, on: {click: () => selectKey(i)}},
        k.mirror ? h('span', {class: 'flipmark', title: 'Mirrored', html: icon('flip').innerHTML}) : null,
        src ? h('img', {src, alt: ''}) : h('div', {style: 'height:64px'}),
        h('span', {class: 'kname'}, `${i + 1} · ${keyName(k)}`), h('span', {class: 'khold'}, 'stay ' + secs(+k.hold || 0))));
      const lastKey = i === K.length - 1;
      if (!lastKey || S.anim.loop) {
        const mv = +k.move || 0, w = Math.max(34, Math.min(140, 28 + mv / 12));
        kids.push(h('button', {type: 'button', class: 'link' + (lastKey ? ' loop' : ''), 'data-l': i, style: `width:${w}px`, title: lastKey ? 'Back to the first keyframe' : 'The move to the next keyframe',
          on: {click: () => { if (S.playing) stop(); S.key = null; S.sel = null; S.time = keyStart(i) + (+k.hold || 0) + mv / 2; app.redraw(); app.sync(); }}},
          h('span', {}, secs(mv)), h('span', {class: 'line'}), lastKey ? h('span', {}, 'to 1') : null));
      }
    });
    kids.push(h('button', {type: 'button', class: 'addkey', on: {click: addKey}}, icon('plus'), 'Add this pose'));
    track.replaceChildren(...kids);
    const on = track.querySelector('.key.on'); if (on) on.scrollIntoView({block: 'nearest', inline: 'nearest'});
  }
  function buildTools() {
    const i = S.key, K = S.anim.keys;
    if (i === null || !K[i]) { tools.replaceChildren(h('span', {class: 'note'}, K.length ? 'Tap a keyframe to change it. Tap a move to see the in-between.' : 'Pose Noodle, then add the pose as the first keyframe.')); return; }
    const b = (ic, t, fn, dis) => h('button', {type: 'button', class: 'tbtn', title: t, 'aria-label': t, disabled: dis || null, on: {click: fn}}, icon(ic), h('span', {class: 't'}, t));
    tools.replaceChildren(h('span', {class: 'lbl'}, `Keyframe ${i + 1}`),
      b('left', 'Earlier', () => moveKey(i, -1), i === 0), b('right', 'Later', () => moveKey(i, 1), i === K.length - 1),
      b('copy', 'Duplicate', () => dupKey(i)), b('trash', 'Delete', () => delKey(i)));
  }
  function tick() {
    const T = total();
    playBtn.replaceChildren(icon(S.playing ? 'pause' : 'play')); playBtn.setAttribute('aria-label', S.playing ? 'Pause' : 'Play');
    playBtn.disabled = !S.anim.keys.length;
    scrub.max = Math.max(10, T); if (!scrub.matches(':active')) scrub.value = S.time;
    clock.innerHTML = `<b>${(S.time / 1000).toFixed(2)}</b> / ${(T / 1000).toFixed(2)} s`;
    // which keyframe or move is showing
    let live = null;
    if (S.anim.keys.length && S.tab === 'animate') { try { const r = N.sampleAnim(S.anim, S.time, app.allPoses()); live = r ? [r.phase, r.key] : null; } catch { live = null; } }
    for (const el of track.querySelectorAll('.key')) el.classList.toggle('live', !!live && live[0] === 'hold' && +el.dataset.k === live[1] && S.key === null);
    for (const el of track.querySelectorAll('.link')) el.classList.toggle('live', !!live && live[0] === 'move' && +el.dataset.l === live[1]);
  }
  sync(() => { buildTrack(); buildTools(); tick(); });

  // ================================================================ keyframe edits
  function addKey() {
    if (S.playing) stop();
    const src = S.key === null && S.source.name ? app.allPoses()[S.source.name] : null;
    const pose = src && JSON.stringify(src) === JSON.stringify(S.pose) ? S.source.name : clone(S.pose);
    const k = {pose, hold: 500, move: 500, ease: 'smooth', at: 'middle'};
    if (typeof pose !== 'string' && S.source.name && S.key === null) k.from = S.source.name;
    if (S.key !== null && S.anim.keys[S.key]) { const c = S.anim.keys[S.key]; Object.assign(k, {pose: clone(c.pose), from: c.from, mirror: c.mirror}); }
    const at = S.key !== null ? S.key + 1 : S.anim.keys.length;
    S.anim.keys.splice(at, 0, k);
    selectKey(at); app.commit();
  }
  function moveKey(i, d) { const K = S.anim.keys, j = i + d; if (j < 0 || j >= K.length) return; [K[i], K[j]] = [K[j], K[i]]; selectKey(j); app.commit(); }
  function dupKey(i) { S.anim.keys.splice(i + 1, 0, clone(S.anim.keys[i])); selectKey(i + 1); app.commit(); }
  function delKey(i) { S.anim.keys.splice(i, 1); S.key = null; S.sel = null; S.time = Math.min(S.time, total()); app.redraw(); app.commit(); }
  const K = () => S.anim.keys[S.key] || {};
  const editKey = (fn, fin = true) => { if (S.key === null) return; fn(S.anim.keys[S.key]); if (fin) app.commit(); else app.sync(); app.redraw(); };

  // ================================================================ panels
  // the animation
  const nameIn = h('input', {class: 'field', placeholder: 'Name this animation', maxlength: 40, 'aria-label': 'Animation name', on: {input: () => { S.anim.name = nameIn.value; syncName(); }, change: () => app.commit()}});
  const loop = check({label: 'Play on repeat', get: () => S.anim.loop, set: v => { S.anim.loop = v; S.time = Math.min(S.time, total()); app.commit(); app.redraw(); }});
  const saveBtn = h('button', {type: 'button', class: 'btn primary', on: {click: saveAnim}}, icon('save'), 'Save animation');
  const newBtn = h('button', {type: 'button', class: 'btn', on: {click: newAnim}}, icon('plus'), 'New');
  const nameMsg = h('p', {class: 'note'});
  function syncName() {
    if (document.activeElement !== nameIn) nameIn.value = S.anim.name || '';
    const n = (S.anim.name || '').trim();
    saveBtn.disabled = !n || !SAFE_NAME.test(n) || !S.anim.keys.length;
    nameMsg.textContent = !S.anim.keys.length ? 'Add at least one keyframe first.' : !n ? 'Give it a name to save it.' : !SAFE_NAME.test(n) ? 'Use letters, numbers, spaces, - or _.' : S.user.animations[n] ? 'Saving replaces your saved animation with this name.' : '';
    nameMsg.hidden = !nameMsg.textContent;
  }
  sync(syncName);
  async function saveAnim() {
    const n = (S.anim.name || '').trim(); if (!n || !SAFE_NAME.test(n)) return;
    S.user.animations = {...S.user.animations, [n]: {...clone(S.anim), name: n, look: clone(S.look), side: S.side}};
    try { const r = await app.store.save('animations', S.user.animations); toast(r.where === 'folder' ? `Saved “${n}” to the project folder` : `Saved “${n}” in this browser`); }
    catch (e) { toast('Could not save: ' + e.message, 'bad'); }
    buildMine(); app.sync();
  }
  function newAnim() {
    if (S.playing) stop();
    S.anim = {name: '', loop: true, keys: []}; S.key = null; S.time = 0; S.sel = null; app.redraw(); app.commit();
  }
  function openAnim(n) {
    if (S.playing) stop();
    const a = clone(S.user.animations[n]);
    S.anim = {name: a.name || n, loop: a.loop !== false, keys: a.keys || []}; S.key = null; S.time = 0; S.sel = null;
    if (a.look) app.setLook(a.look); if (a.side) S.side = a.side;
    app.redraw(); app.commit(); toast(`Opened “${n}”`);
  }
  async function delAnim(n) {
    if (!(await confirmDialog(`Delete the animation “${n}”?`))) return;
    const rest = {...S.user.animations}; delete rest[n]; S.user.animations = rest;
    try { await app.store.save('animations', S.user.animations); toast(`Deleted “${n}”`); } catch (e) { toast('Could not save: ' + e.message, 'bad'); }
    buildMine(); app.sync();
  }
  const myList = h('div', {class: 'list'});
  function buildMine() {
    const names = Object.keys(S.user.animations);
    myList.replaceChildren(...(names.length ? names.map(n => h('div', {class: 'item'}, h('span', {class: 'name'}, n),
      h('span', {class: 'note'}, `${(S.user.animations[n].keys || []).length} keyframes`),
      h('button', {type: 'button', class: 'btn', style: 'min-height:34px', on: {click: () => openAnim(n)}}, 'Open'),
      h('button', {type: 'button', class: 'icon-btn', title: 'Delete', 'aria-label': 'Delete ' + n, on: {click: () => delAnim(n)}}, icon('trash')))) : [h('div', {class: 'empty'}, 'No saved animations yet.')]));
  }
  buildMine();
  const animJson = () => JSON.stringify(S.user.animations, null, 1);
  const fileIn = h('input', {type: 'file', accept: '.json,application/json', hidden: true, on: {change: async () => {
    const f = fileIn.files[0]; if (!f) return; fileIn.value = '';
    try {
      const data = JSON.parse(await f.text()), add = {};
      for (const [k, v] of Object.entries(data)) if (v && Array.isArray(v.keys)) add[k] = v;
      if (!Object.keys(add).length) throw new Error('no animations in that file');
      S.user.animations = {...S.user.animations, ...add}; await app.store.save('animations', S.user.animations); buildMine(); toast(`Added ${Object.keys(add).length}`);
    } catch (e) { toast('Could not read that file: ' + e.message, 'bad'); }
  }}});
  const copyText = async (title, text) => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { textDialog(title, text, 'Select all and copy.'); } };
  const animSec = section('Animation', true, nameIn, ctl(loop), h('div', {class: 'row'}, saveBtn, newBtn), nameMsg,
    h('div', {class: 'sub'}, 'My animations'), myList,
    h('details', {}, h('summary', {class: 'note', style: 'cursor:pointer;min-height:32px;display:flex;align-items:center'}, 'Copies and files'),
      h('div', {class: 'row', style: 'margin-top:8px'},
        h('button', {type: 'button', class: 'btn', on: {click: () => download('animations.json', animJson())}}, icon('down'), 'Download my animations'),
        h('button', {type: 'button', class: 'btn', on: {click: () => copyText('My animations', animJson())}}, icon('copy'), 'Copy'),
        h('button', {type: 'button', class: 'btn', on: {click: () => fileIn.click()}}, 'Load a file…'), fileIn)));

  // the picked keyframe
  const poseSel = h('select', {class: 'field', 'aria-label': 'Pose for this keyframe', on: {change: () => { if (poseSel.value) editKey(k => { k.pose = poseSel.value; delete k.from; }); const p = keyPose(K()); if (p) S.pose = clone(p); app.redraw(); app.sync(); }}});
  sync(() => {
    const all = Object.keys(app.allPoses()), k = K(), cur = typeof k.pose === 'string' ? k.pose : '';
    const sigP = all.join(',') + '|' + cur + '|' + (typeof k.pose);
    if (poseSel.dataset.sig !== sigP) {
      poseSel.dataset.sig = sigP;
      poseSel.replaceChildren(...(cur ? [] : [h('option', {value: ''}, k.from ? `Changed from ${app.pretty(k.from)}` : 'Its own pose')]),
        ...all.map(n => h('option', {value: n}, (app.isBuiltin(n) ? '' : '★ ') + app.pretty(n))));
    }
    poseSel.value = cur;
  });
  const hold = slider({label: 'Stay for (seconds)', min: 0, max: 4, step: .05, get: () => (+K().hold || 0) / 1000, set: (v, f) => editKey(k => { k.hold = Math.round(v * 1000); }, f)});
  const move = slider({label: 'Move to the next in (seconds)', min: 0, max: 3, step: .05, get: () => (+K().move || 0) / 1000, set: (v, f) => editKey(k => { k.move = Math.round(v * 1000); }, f)});
  const ease = seg({label: 'How it moves', options: EASE_NAMES, get: () => K().ease || 'smooth', set: v => editKey(k => { k.ease = v; })});
  const at = seg({label: 'Things that cannot slide change', options: [['start', 'At the start'], ['middle', 'Halfway'], ['end', 'At the end']], get: () => K().at || 'middle', set: v => editKey(k => { k.at = v; })});
  const atNote = h('p', {class: 'note'}, 'Hand shapes, palm or back, extras, the chair, facing and marks like sweat drops cannot slide, so they swap at one moment. A hand that turns from back to palm rolls over at that moment. A hand that holds on only in one keyframe lets go (or takes hold) right at that keyframe.');
  const mirror = check({label: 'Mirror this keyframe', get: () => !!K().mirror, set: v => { editKey(k => { if (v) k.mirror = true; else delete k.mirror; }); }});
  const editBtn = h('button', {type: 'button', class: 'btn', on: {click: () => app.setTab('pose')}}, icon('edit'), 'Change the pose');
  const lastNote = h('p', {class: 'note'});
  const keyBody = h('div', {class: 'sec-b', style: 'padding:0'}, h('label', {class: 'ctl'}, h('span', {class: 'ctl-label'}, 'Pose'), poseSel), h('div', {class: 'row'}, editBtn),
    ctl(hold), ctl(move), lastNote, ctl(ease), ctl(at), atNote, ctl(mirror));
  const keyEmpty = h('p', {class: 'note'}, 'Tap a keyframe on the timeline to set its pose and timing.');
  sync(() => {
    const has = S.key !== null && !!S.anim.keys[S.key];
    keyEmpty.hidden = has; keyBody.hidden = !has;
    if (!has) return;
    const last = S.key === S.anim.keys.length - 1;
    const noMove = last && !S.anim.loop;
    move.el.hidden = noMove; ease.el.hidden = noMove; at.el.hidden = noMove; atNote.hidden = noMove;
    lastNote.textContent = noMove ? 'The last keyframe: with Play on repeat off, the animation ends here.' : last ? 'The last keyframe moves back to the first.' : '';
    lastNote.hidden = !lastNote.textContent;
  });
  const keySec = section('Keyframe', true, keyEmpty, keyBody);

  // export
  const fps = seg({label: 'Frames per second', options: [[8, '8'], [10, '10'], [12, '12'], [15, '15'], [24, '24']], get: () => S.fps, set: v => { S.fps = v; app.sync(); }});
  const detail = seg({label: 'Detail', options: [['full', 'Full'], ['small', 'Small sizes (104 and 48 px)']], get: () => S.lod, set: v => { S.lod = v; app.sync(); }});
  const expInfo = h('p', {class: 'note'});
  sync(() => {
    if (!S.anim.keys.length) { expInfo.textContent = 'Add keyframes to export.'; return; }
    let n = 0; try { n = N.animFrames(S.anim, S.fps, app.allPoses()).length; } catch { n = 0; }
    expInfo.textContent = `${n} picture${n === 1 ? '' : 's'} for ${secs(total())}. Pictures that would look the same in a row are merged into one that shows for longer.`;
  });
  function makeFrames() {
    const frames = N.animFrames(S.anim, S.fps, app.allPoses()), files = {}, list = [];
    frames.forEach((f, i) => {
      const file = `frame-${String(i).padStart(3, '0')}.svg`;
      const svg = N.render(f.pose, S.look, {side: S.side, lod: S.lod === 'small' ? 'small' : undefined, idp: `f${i}_`});
      const bad = BAD_SVG.find(re => re.test(svg)); if (bad) throw new Error(`${file} is not a plain picture (${bad})`);
      files[file] = svg; list.push({file, ms: f.ms});
    });
    const name = (S.anim.name || '').trim() || 'animation';
    files['manifest.json'] = JSON.stringify({name, fps: S.fps, loop: !!S.anim.loop, total: total(), frames: list, viewBox: '0 -12 200 262', width: 200, height: 262,
      detail: S.lod, look: S.look, side: S.side, made: 'Noodle Studio'}, null, 1) + '\n';
    return {dir: slug(name), files, count: list.length};
  }
  const saveFrames = h('button', {type: 'button', class: 'btn primary', on: {click: async () => {
    try { const {dir, files, count} = makeFrames(); const r = await app.store.exportFiles(dir, files); toast(`Saved ${count} pictures to ${r.folder}`); expDone.textContent = `Last export: ${count} pictures and manifest.json in ${r.folder}`; expDone.hidden = false; }
    catch (e) { toast('Could not export: ' + e.message, 'bad'); }
  }}}, icon('folder'), 'Save frames to the project folder');
  const dlFrames = h('button', {type: 'button', class: 'btn', on: {click: () => {
    try { const {dir, files} = makeFrames(); download(dir + '.zip', zip(Object.entries(files).map(([name, text]) => ({name: `${dir}/${name}`, text})))); }
    catch (e) { toast('Could not export: ' + e.message, 'bad'); }
  }}}, icon('down'), 'Download frames (.zip)');
  const expDone = h('p', {class: 'note', hidden: true});
  sync(() => { saveFrames.hidden = !app.store.server; const none = !S.anim.keys.length; saveFrames.disabled = none; dlFrames.disabled = none; });
  const expSec = section('Export', false, ctl(fps), ctl(detail), expInfo, h('div', {class: 'row'}, saveFrames, dlFrames), expDone,
    h('p', {class: 'note'}, 'Each frame is a plain SVG picture, the kind GNOME can show. manifest.json lists the pictures in order with how long each one shows, and whether it repeats.'));

  root.append(animSec, keySec, expSec);
  return {tick, toggle, stop};
}
