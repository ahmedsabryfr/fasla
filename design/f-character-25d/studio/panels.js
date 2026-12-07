/* The Pose tab: start from a pose, the picked point, face, head and body, hands, legs, extras, saving. */
import {h, svgUrl, icon, slider, seg, check, section, toast, textDialog, confirmDialog} from './ui.js';
import {clone, setGrip, solved, PROP_NAMES} from './edit.js';
import {moveSelected, placeSelected, selectedHandle} from './app.js';
import {download, local} from './store.js';

const deg = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
const GROUP_NAMES = {states: 'App moments', stretch: 'Stretches', grips: 'Holding on', extras: 'Hand acting', shoulders: 'Shoulders'};
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,39}$/;
// some things in the panels follow the hand / leg picked in that section
const armOf = (S, side) => S.pose.arms.find(a => a.side === side);
const legOf = (S, side) => (S.pose.legs || []).find(l => l.side === side);

export function buildPosePanels(app) {
  const {N, S} = app, root = document.getElementById('panel-pose');
  const sync = f => { app.syncs.push(f); return f; };
  const ctl = c => { sync(c.sync); return c.el; };

  // ================================================================ start from
  const gallery = h('div', {class: 'gallery'});
  function buildGallery() {
    const groups = Object.entries(N.POSE_GROUPS).map(([g, set]) => [GROUP_NAMES[g] || app.pretty(g), Object.keys(set)]);
    const mine = Object.keys(S.user.poses);
    if (mine.length) groups.unshift(['My poses', mine]);
    gallery.replaceChildren(...groups.flatMap(([title, names]) => [h('div', {class: 'sub'}, title),
      h('div', {class: 'grid poses'}, names.map(n => h('button', {type: 'button', class: 'pick', 'data-pose': n, title: app.pretty(n), on: {click: () => app.loadPose(n)}},
        h('img', {src: app.thumb(n), alt: ''}), h('span', {}, app.pretty(n)))))]));
  }
  sync(() => {
    const cur = S.key !== null && S.anim.keys[S.key] ? (typeof S.anim.keys[S.key].pose === 'string' ? S.anim.keys[S.key].pose : null) : S.source.name;
    for (const b of gallery.querySelectorAll('.pick')) b.classList.toggle('on', b.dataset.pose === cur);
  });
  buildGallery();
  app.onLook.push(buildGallery); app.onPoseList.push(buildGallery);
  const startNote = h('p', {class: 'note'});
  sync(() => { startNote.textContent = S.key !== null ? 'Picking a pose here puts it on the keyframe you are changing.' : 'Pick a pose to start from. Your changes never alter the built-in poses.'; });

  // ================================================================ the picked point
  const selTitle = h('div', {class: 'ctl-label', style: 'font-size:15px'});
  const nx = h('input', {type: 'number', step: 1, class: 'field', style: 'height:38px', 'aria-label': 'Across', on: {change: () => placeFromFields()}});
  const ny = h('input', {type: 'number', step: 1, class: 'field', style: 'height:38px', 'aria-label': 'Up and down', on: {change: () => placeFromFields()}});
  const placeFromFields = () => { const H = selectedHandle(); if (!H) return; const side = app.editSide(); const x = side === 'R' ? 200 - +nx.value : +nx.value; placeSelected(x, +ny.value); };
  const nudge = (dx, dy, lbl) => h('button', {type: 'button', class: 'btn', 'aria-label': lbl, title: lbl, style: 'min-width:44px;padding:0', on: {click: () => moveSelected(dx, dy)}}, icon(dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'left' : 'right', dy ? 'rot90' : ''));
  const up = nudge(0, -1, 'Up'), down = nudge(0, 1, 'Down');
  up.querySelector('.ic').style.transform = 'rotate(90deg)'; down.querySelector('.ic').style.transform = 'rotate(90deg)';
  const xyRow = h('div', {class: 'row'},
    h('label', {class: 'ctl', style: 'flex:1'}, h('span', {class: 'ctl-label'}, 'Across'), nx),
    h('label', {class: 'ctl', style: 'flex:1'}, h('span', {class: 'ctl-label'}, 'Up and down'), ny));
  const nudges = h('div', {class: 'row'}, nudge(-1, 0, 'Left'), up, down, nudge(1, 0, 'Right'), h('span', {class: 'note'}, 'one step each'));
  const angle = slider({label: 'Angle', min: -180, max: 180, step: 1, get: () => selAngle(), set: (v, fin) => setSelAngle(v, fin)});
  const selNote = h('p', {class: 'note'});
  const unpin = h('button', {type: 'button', class: 'btn', on: {click: () => {
    const H = selectedHandle(); if (!H) return;
    app.edit(p => { const side = H.side; if (H.id.startsWith('s')) delete p.arms.find(a => a.side === side).s; if (H.id.startsWith('hip')) delete p.legs.find(l => l.side === side).hip; });
  }}}, 'Let it follow the body again');
  const keep = check({label: 'Keep arm and leg lengths when moving a wrist or foot', get: () => S.keep, set: v => { S.keep = v; app.sync(); }});
  const selEmpty = h('p', {class: 'note'}, 'Tap a dot on Noodle to pick it. Then drag it, or use the numbers here.');
  const selBody = h('div', {class: 'sec-b', style: 'padding:0'}, selTitle, xyRow, nudges, angle.el, selNote, unpin);
  function selAngle() {
    const H = selectedHandle(); if (!H) return 0;
    const flip = app.editSide() === 'R';
    if (H.id === 'tilt') return Math.round((flip ? -1 : 1) * (S.pose.tilt || 0));
    if (/^r[LR]$/.test(H.id)) { const a = armOf(S, H.id[1]), Sk = solved(S.pose); const i = S.pose.arms.indexOf(a); const r = a.rot !== undefined ? a.rot : Sk ? deg(Sk.ARMS[i].C.tan(1)) : 0; const v = flip ? 180 - r : r; return Math.round(((v + 540) % 360) - 180); }
    return 0;
  }
  function setSelAngle(v, fin) {
    const H = selectedHandle(); if (!H) return; const flip = app.editSide() === 'R';
    if (H.id === 'tilt') app.edit(p => { p.tilt = flip ? -v : v; }, fin);
    if (/^r[LR]$/.test(H.id)) app.edit(p => { p.arms.find(a => a.side === H.id[1]).rot = flip ? 180 - v : v; }, fin);
  }
  sync(() => {
    const H = selectedHandle();
    selEmpty.hidden = !!H; selBody.hidden = !H;
    if (!H) return;
    const sideTxt = H.side ? (app.sideWord(H.side) === 'left' ? ' on the left' : ' on the right') : '';
    selTitle.textContent = H.label + sideTxt;
    const flip = app.editSide() === 'R';
    if (document.activeElement !== nx) nx.value = Math.round(flip ? 200 - H.p[0] : H.p[0]);
    if (document.activeElement !== ny) ny.value = Math.round(H.p[1]);
    const isAngle = H.id === 'tilt' || /^r[LR]$/.test(H.id);
    angle.el.hidden = !isAngle; xyRow.hidden = isAngle || H.locked; nudges.hidden = isAngle || H.locked; angle.sync();
    unpin.hidden = !(/^(s|hip)[LR]$/.test(H.id) && !H.ghost);
    selNote.textContent = H.locked ? 'This hand is holding on, so its place comes from what it holds. Change that under Hands.'
      : H.ghost ? 'This point follows the body. Moving it pins it in place.'
      : H.id === 'move' ? 'Moves all of Noodle at once.'
      : /^(h|f)[LR]$/.test(H.id) && S.keep ? 'The elbow or knee bends to follow.' : '';
    selNote.hidden = !selNote.textContent;
  });
  const selSec = section('Picked point', true, selEmpty, selBody, ctl(keep));

  // ================================================================ face
  const faceGrid = h('div', {class: 'grid faces'});
  const exprName = () => { const s = app.faceSpec(); return typeof s === 'string' ? s : s && s.expr ? s.expr : null; };
  function buildFaces() {
    const F = N.FACES[S.look.face || 'dots'];
    faceGrid.replaceChildren(...Object.keys(F.EXPRESSIONS).map(e => h('button', {type: 'button', class: 'pick', 'data-expr': e, title: app.pretty(e), on: {click: () => setExpr(e)}},
      h('img', {src: svgUrl(N.renderHead(e, S.look, {idp: 'fx' + e})), alt: ''}), h('span', {}, app.pretty(e)))));
  }
  function setExpr(e) {
    app.edit(p => {
      const old = app.faceSpec(p), look = old && typeof old === 'object' ? old.look : null;
      p.face = look ? {expr: e, look} : e; delete p.faceBy;
    });
  }
  sync(() => { const n = exprName(); for (const b of faceGrid.querySelectorAll('.pick')) b.classList.toggle('on', b.dataset.expr === n); });
  buildFaces(); app.onLook.push(buildFaces);
  // the gaze: a look target on the face spec in use (faceBy for this face if the pose has one)
  const getLook = () => { const s = app.faceSpec(); return s && typeof s === 'object' && s.look ? s.look : [0, 0]; };
  const setLook = (i, v, fin) => app.edit(p => {
    const k = S.look.face || 'dots', inBy = p.faceBy && p.faceBy[k] !== undefined;
    let s = inBy ? p.faceBy[k] : p.face;
    s = typeof s === 'string' ? {expr: s} : {...(s || {expr: 'neutral'})};
    const l = (s.look || [0, 0]).slice(); l[i] = v; s.look = l;
    if (inBy) p.faceBy[k] = s; else p.face = s;
  }, fin);
  const flipX = () => (app.editSide() === 'R' ? -1 : 1);
  const gx = slider({label: 'Look left or right', min: -24, max: 24, step: 1, ends: ['left', 'right'], get: () => getLook()[0] * flipX(), set: (v, f) => setLook(0, v * flipX(), f)});
  const gy = slider({label: 'Look up or down', min: -24, max: 24, step: 1, ends: ['up', 'down'], get: () => getLook()[1], set: (v, f) => setLook(1, v, f)});
  const lookMe = h('button', {type: 'button', class: 'btn', on: {click: () => app.edit(p => {
    const strip = s => { if (s && typeof s === 'object' && s.look) { const {look, ...r} = s; return Object.keys(r).length === 1 && r.expr ? r.expr : r; } return s; };
    p.face = strip(p.face); if (p.faceBy) for (const k of Object.keys(p.faceBy)) p.faceBy[k] = strip(p.faceBy[k]);
  })}}, 'Look straight ahead');
  const blink = slider({label: 'Eyes closed', min: 0, max: 1, step: .05, ends: ['open', 'shut'], get: () => S.pose.blink || 0, set: (v, f) => app.edit(p => { if (v) p.blink = v; else delete p.blink; }, f)});
  const faceNote = h('p', {class: 'note'});
  sync(() => { const s = app.faceSpec(); faceNote.textContent = s && typeof s === 'object' && s.mix ? 'This pose uses a blend of two expressions. Picking one replaces it.' : ''; faceNote.hidden = !faceNote.textContent; });
  const faceSec = section('Face', true, faceGrid, faceNote, ctl(gx), ctl(gy), h('div', {class: 'row'}, lookMe), ctl(blink));

  // ================================================================ head and body
  const num = (get, set, o) => ctl(slider({...o, get, set}));
  const Sk = () => solved(S.pose);
  const fl = () => (app.editSide() === 'R' ? -1 : 1);
  const bodySec = section('Head and body', false,
    num(() => (S.pose.tilt || 0) * fl(), (v, f) => app.edit(p => { p.tilt = v * fl(); }, f), {label: 'Head tilt', min: -60, max: 60, step: 1, ends: ['to the left', 'to the right']}),
    num(() => (S.pose.turn || 0) * fl(), (v, f) => app.edit(p => { p.turn = v * fl(); }, f), {label: 'Head turn', min: -1, max: 1, step: .02, ends: ['to the left', 'to the right']}),
    num(() => S.pose.pitch || 0, (v, f) => app.edit(p => { p.pitch = v; }, f), {label: 'Nod', min: -.4, max: .6, step: .02, ends: ['chin up', 'chin down']}),
    num(() => S.pose.bodyW || 1, (v, f) => app.edit(p => { p.bodyW = v; }, f), {label: 'Body width', min: .8, max: 1.25, step: .01, ends: ['slim', 'wide']}),
    h('div', {class: 'sub'}, 'Hips'),
    num(() => { const t = (S.pose.pelvis || {}).tilt; return (t !== undefined ? t : (Sk() ? Sk().pAng : 0)) * fl(); }, (v, f) => app.edit(p => { p.pelvis = {...(p.pelvis || {}), tilt: Math.round(v * fl())}; }, f),
      {label: 'Hips tilt', min: -35, max: 35, step: 1, ends: ['left side up', 'right side up'], auto: {is: () => (S.pose.pelvis || {}).tilt === undefined, clear: () => app.edit(p => { if (p.pelvis) delete p.pelvis.tilt; })}}),
    num(() => (S.pose.pelvis || {}).w || 7.5, (v, f) => app.edit(p => { p.pelvis = {...(p.pelvis || {}), w: v}; }, f), {label: 'Hip width', min: 4, max: 13, step: .5}),
    h('div', {class: 'sub'}, 'Shoulders'),
    num(() => { const t = (S.pose.shoulders || {}).tilt; return (t !== undefined ? t : (Sk() ? deg(Sk().sa) : 0)) * fl(); }, (v, f) => app.edit(p => { p.shoulders = {...(p.shoulders || {}), tilt: Math.round(v * fl())}; }, f),
      {label: 'Shoulders tilt', min: -35, max: 35, step: 1, ends: ['left side up', 'right side up'], auto: {is: () => (S.pose.shoulders || {}).tilt === undefined, clear: () => app.edit(p => { if (p.shoulders) delete p.shoulders.tilt; })}}),
    num(() => (S.pose.shoulders || {}).w || 13.5, (v, f) => app.edit(p => { p.shoulders = {...(p.shoulders || {}), w: v}; }, f), {label: 'Shoulder width', min: 9, max: 20, step: .5}),
    num(() => (S.pose.shoulders || {}).t === undefined ? .2 : S.pose.shoulders.t, (v, f) => app.edit(p => { p.shoulders = {...(p.shoulders || {}), t: v}; }, f), {label: 'Shoulder height', min: .08, max: .4, step: .01, ends: ['higher', 'lower']}),
  );

  // ================================================================ hands
  const handGrid = h('div', {class: 'grid hands'});
  const shapeName = a => (a ? (typeof a.hand === 'string' ? a.hand : a.hand && a.hand.shape) : null);
  function buildHands() {
    const skin = N.resolveLook(S.look).fl;
    handGrid.replaceChildren(...Object.keys(N.Hands.SHAPES).map(n => h('button', {type: 'button', class: 'pick', 'data-shape': n, title: app.pretty(n), on: {click: () => app.edit(p => { const a = armOf({pose: p}, S.handSide); a.hand = n; })}},
      h('img', {src: svgUrl(N.renderHand(n, {skin, idp: 'hd' + n})), alt: ''}), h('span', {}, app.pretty(n)))));
  }
  buildHands(); app.onLook.push(buildHands);
  const A = () => armOf(S, S.handSide) || {};
  const editArm = (fn, f = true) => app.edit(p => { fn(p.arms.find(a => a.side === S.handSide), p); }, f);
  const whichHand = seg({options: [['L', 'Hand on the left'], ['R', 'Hand on the right']], get: () => (app.editSide() === 'R' ? (S.handSide === 'L' ? 'R' : 'L') : S.handSide),
    set: v => { S.handSide = app.editSide() === 'R' ? (v === 'L' ? 'R' : 'L') : v; app.sync(); }});
  const gripKind = a => (a.grip ? (a.grip.arm ? 'arm' : a.grip.hand ? 'hand' : 'tap') : 'none');
  const holding = seg({label: 'Holding on', options: [['none', 'Nothing'], ['arm', 'The other arm'], ['hand', 'The other hand'], ['tap', 'Taps the other arm']],
    get: () => gripKind(A()), set: v => app.edit(p => setGrip(p, solved(p), S.handSide, v === 'none' ? null : v))});
  const gripNum = (key, o, dflt) => slider({...o, get: () => { const g = A().grip || {}; return g[key] === undefined ? dflt : g[key]; }, set: (v, f) => editArm(a => { if (a.grip) a.grip[key] = v; }, f)});
  const gArm = [gripNum('t', {label: 'Where on the arm', min: .05, max: .95, step: .01, ends: ['near the shoulder', 'near the hand']}, .4),
    gripNum('slide', {label: 'Slide along', min: -12, max: 12, step: .5}, 0), gripNum('reach', {label: 'How far round', min: 6, max: 24, step: .5}, 14),
    gripNum('lean', {label: 'Lean', min: -45, max: 45, step: 1}, 0)];
  const gHand = [gripNum('at', {label: 'Where on the fingers', min: 0, max: 30, step: .5}, 21), gripNum('ang', {label: 'Angle', min: -40, max: 60, step: 1}, 12)];
  const gTap = [gripNum('t', {label: 'Where on the arm', min: .05, max: 1, step: .01, ends: ['near the shoulder', 'near the hand']}, .86)];
  const tapOff = [0, 1].map(i => slider({label: i ? 'Fingertip up or down' : 'Fingertip along', min: -16, max: 16, step: .5, get: () => ((A().grip || {}).off || [0, 0])[i], set: (v, f) => editArm(a => { if (a.grip) { const o = (a.grip.off || [0, 0]).slice(); o[i] = v; a.grip.off = o; } }, f)}));
  const thumb = seg({label: 'Thumb goes', options: [[1, 'Towards the shoulder'], [-1, 'Towards the hand']], get: () => ((A().grip || {}).thumb === 1 ? 1 : -1), set: v => editArm(a => { if (a.grip) a.grip.thumb = v; })});
  const gripBox = h('div', {class: 'sec-b', style: 'padding:0'}, [...gArm, ...gHand, ...gTap, ...tapOff, thumb].map(c => ctl(c)));
  sync(() => {
    const k = gripKind(A());
    gripBox.hidden = k === 'none';
    gArm.forEach(c => { c.el.hidden = k !== 'arm'; }); gHand.forEach(c => { c.el.hidden = k !== 'hand'; });
    gTap.forEach(c => { c.el.hidden = k !== 'tap'; }); tapOff.forEach(c => { c.el.hidden = k !== 'tap'; }); thumb.el.hidden = k === 'tap' || k === 'none';
  });
  sync(() => { const n = shapeName(A()); for (const b of handGrid.querySelectorAll('.pick')) b.classList.toggle('on', b.dataset.shape === n); });
  const resolved = () => { try { return N.Hands.resolve(A()); } catch { return {view: 'back', turn: 0, pitch: 0}; } };
  const view = seg({label: 'We see the', options: [['back', 'Back of the hand'], ['palm', 'Palm']], get: () => resolved().view, set: v => editArm(a => { a.view = v; })});
  const thumbSide = seg({label: 'Thumb side', options: [[1, 'Thumb up'], [-1, 'Thumb down']], get: () => { const a = A(); return a.flip !== undefined ? a.flip : a.side === 'L' ? 1 : -1; }, set: v => editArm(a => { a.flip = v; })});
  const DEPTHS = [[8, 'Behind him'], [12.5, 'At his side'], [35, 'Over his body'], [46, 'In front of his face']];
  const depth = seg({label: 'Arm depth', options: DEPTHS.map(([z, t]) => [z, t]), get: () => { const z = A().z || 12; return DEPTHS.reduce((b, d) => (Math.abs(d[0] - z) < Math.abs(b[0] - z) ? d : b))[0]; },
    set: v => editArm(a => { a.z = v === 12.5 ? (a.side === 'L' ? 12 : 13) : v + (a.side === 'L' ? 0 : 1); })});
  const roll = slider({label: 'Roll', min: -90, max: 90, step: 1, ends: ['one way', 'the other'], get: () => resolved().turn, set: (v, f) => editArm(a => { a.turn = v; }, f)});
  const tip = slider({label: 'Fingers towards us', min: -60, max: 60, step: 1, ends: ['away', 'towards us'], get: () => resolved().pitch, set: (v, f) => editArm(a => { a.pitch = v; }, f)});
  const size = slider({label: 'Hand size', min: .7, max: 1.4, step: .02, get: () => A().size || 1, set: (v, f) => editArm(a => { a.size = v; }, f)});
  const watch = check({label: 'Wears a watch', get: () => !!A().watch, set: v => editArm(a => { if (v) a.watch = .78; else delete a.watch; })});
  sync(() => { const g = !!A().grip && !A().grip.tap; thumbSide.el.hidden = g; });
  const handsSec = section('Hands', false, ctl(whichHand), ctl(holding), gripBox, h('div', {class: 'sub'}, 'Hand shape'), handGrid,
    ctl(view), ctl(thumbSide), ctl(roll), ctl(tip), ctl(size), ctl(depth), ctl(watch));

  // ================================================================ legs
  const Lg = () => legOf(S, S.legSide) || {};
  const editLeg = (fn, f = true) => app.edit(p => { fn(p.legs.find(l => l.side === S.legSide)); }, f);
  const whichLeg = seg({options: [['L', 'Leg on the left'], ['R', 'Leg on the right']], get: () => (app.editSide() === 'R' ? (S.legSide === 'L' ? 'R' : 'L') : S.legSide),
    set: v => { S.legSide = app.editSide() === 'R' ? (v === 'L' ? 'R' : 'L') : v; app.sync(); }});
  const toes = seg({label: 'Toes point', options: [[-1, 'Left'], [1, 'Right']], get: () => { const l = Lg(); return (l.dir || (l.side === 'L' ? -1 : 1)) * fl(); }, set: v => editLeg(l => { l.dir = v * fl(); })});
  const footAng = slider({label: 'Foot angle', min: -30, max: 90, step: 1, ends: ['toes down', 'toes up'], get: () => Lg().ang || 0, set: (v, f) => editLeg(l => { l.ang = v; }, f)});
  const sole = check({label: 'Sole flat on the ground', get: () => !!Lg().snap, set: v => editLeg(l => { if (v) l.snap = true; else delete l.snap; })});
  const legFront = check({label: 'Leg in front of the body', get: () => (Lg().z || 20) > 30, set: v => editLeg(l => { l.z = v ? 35 : (l.side === 'L' ? 20 : 21); })});
  const legsSec = section('Legs and feet', false, ctl(whichLeg), ctl(toes), ctl(footAng), ctl(sole), ctl(legFront));

  // ================================================================ extras
  const propList = h('div', {class: 'list'});
  sync(() => {
    const P = S.pose.props || [];
    propList.replaceChildren(...(P.length ? P.map((q, i) => h('div', {class: 'item'}, h('span', {class: 'name'}, PROP_NAMES[q.t] || 'Extra'),
      h('button', {type: 'button', class: 'icon-btn', title: 'Remove', 'aria-label': 'Remove ' + (PROP_NAMES[q.t] || 'extra'), on: {click: () => app.edit(p => { p.props.splice(i, 1); })}}, icon('trash')))) : [h('div', {class: 'empty'}, 'No extras on this pose.')]));
  });
  const addProp = (t, mk) => h('button', {type: 'button', class: 'btn', on: {click: () => app.edit(p => { const hd = p.head; p.props = [...(p.props || []), mk(hd)]; })}}, icon('plus'), t);
  const chair = check({label: 'Sitting on a chair', get: () => !!S.pose.chair, set: v => app.edit(p => { if (v) p.chair = [p.spine.at(-1)[0], p.spine.at(-1)[1] + 22]; else delete p.chair; })});
  const extrasSec = section('Extras', false, propList,
    h('div', {class: 'row'}, addProp('Sparkle', hd => ({t: 'spark', p: [hd[0] + 44, hd[1] - 14], s: .8})), addProp('Sweat drop', hd => ({t: 'sweat', p: [hd[0] + 34, hd[1] - 20], s: 1.1, r: 20})),
      addProp('Question mark', hd => ({t: 'q', p: [hd[0] + 50, hd[1] - 20]})), addProp('Little lines', hd => ({t: 'lines', pts: [[hd[0] + 40, hd[1] - 6], [hd[0] + 48, hd[1] - 10]]}))),
    h('p', {class: 'note'}, 'Turn on Extras above the stage to drag them.'), ctl(chair));

  // ================================================================ save
  const nameIn = h('input', {class: 'field', placeholder: 'Name this pose', maxlength: 40, 'aria-label': 'Pose name', on: {input: () => { S.name = nameIn.value; syncSave(); }}});
  const saveNew = h('button', {type: 'button', class: 'btn primary', on: {click: () => savePose(false)}}, icon('save'), 'Save as a new pose');
  const saveOver = h('button', {type: 'button', class: 'btn', on: {click: () => savePose(true)}}, 'Save changes');
  const saveMsg = h('p', {class: 'note'});
  function syncSave() {
    const n = (S.name || '').trim(), exists = n && S.user.poses[n], builtin = n && app.isBuiltin(n);
    if (document.activeElement !== nameIn) nameIn.value = S.name || '';
    saveNew.disabled = !n || builtin || !SAFE_NAME.test(n) || !!exists;
    saveOver.hidden = !exists; saveOver.textContent = `Save changes to “${n}”`;
    saveMsg.textContent = !n ? '' : builtin ? 'That name belongs to a built-in pose. Pick another name.' : !SAFE_NAME.test(n) ? 'Use letters, numbers, spaces, - or _.' : exists ? 'A pose of yours already has this name. Save changes to replace it, or pick a new name.' : '';
    saveMsg.hidden = !saveMsg.textContent;
  }
  sync(syncSave);
  async function savePose(over) {
    const n = (S.name || '').trim();
    if (!n || app.isBuiltin(n) || !SAFE_NAME.test(n)) return;
    if (!over && S.user.poses[n]) return;
    S.user.poses = {...S.user.poses, [n]: clone(S.pose)};
    try {
      const r = await app.store.save('poses', S.user.poses);
      if (S.key === null) S.source = {name: n, user: true};
      toast(r.where === 'folder' ? `Saved “${n}” to the project folder` : `Saved “${n}” in this browser`);
    } catch (e) { toast('Could not save: ' + e.message, 'bad'); }
    app.posesChanged(); app.commit(); app.sync();
  }
  const myList = h('div', {class: 'list'});
  function buildMine() {
    const names = Object.keys(S.user.poses);
    myList.replaceChildren(...(names.length ? names.map(n => h('div', {class: 'item'}, h('img', {src: app.thumb(n), alt: ''}), h('span', {class: 'name'}, n),
      h('button', {type: 'button', class: 'btn', style: 'min-height:34px', on: {click: () => app.loadPose(n)}}, 'Open'),
      h('button', {type: 'button', class: 'icon-btn', title: 'Delete', 'aria-label': 'Delete ' + n, on: {click: () => deletePose(n)}}, icon('trash')))) : [h('div', {class: 'empty'}, 'Nothing saved yet.')]));
  }
  async function deletePose(n) {
    if (!(await confirmDialog(`Delete the pose “${n}”? Animations that use it keep their own copy.`))) return;
    const p = S.user.poses[n];
    // animations that name this pose keep a copy of it
    const fix = an => { for (const k of an.keys || []) if (k.pose === n) { k.pose = clone(p); k.from = n; } };
    fix(S.anim); let animsChanged = false;
    for (const an of Object.values(S.user.animations)) { const before = JSON.stringify(an); fix(an); if (JSON.stringify(an) !== before) animsChanged = true; }
    const rest = {...S.user.poses}; delete rest[n]; S.user.poses = rest;
    if (S.source.name === n) S.source = {name: null, user: false};
    try { await app.store.save('poses', S.user.poses); if (animsChanged) await app.store.save('animations', S.user.animations); toast(`Deleted “${n}”`); } catch (e) { toast('Could not save: ' + e.message, 'bad'); }
    app.posesChanged(); app.commit();
  }
  buildMine(); app.onPoseList.push(buildMine); app.onLook.push(buildMine);
  // the picture of this pose
  const exportSvg = async () => {
    const n = ((S.name || '').trim() || (S.source.name || 'pose')).replace(/[^A-Za-z0-9_-]+/g, '-');
    const svg = N.render(S.pose, S.look, {side: app.editSide(), idp: 'p_'});
    download(n + '.svg', svg, 'image/svg+xml');
    if (app.store.server) { try { await app.store.exportFiles('poses', {[n + '.svg']: svg}, false); toast(`Also saved to noodle/user/exports/poses/${n}.svg`); } catch (e) { toast('Could not save the picture: ' + e.message, 'bad'); } }
  };
  // a copy of the saved poses, for when the folder is not reachable
  const fileIn = h('input', {type: 'file', accept: '.json,application/json', hidden: true, on: {change: async () => {
    const f = fileIn.files[0]; if (!f) return; fileIn.value = '';
    try {
      const data = JSON.parse(await f.text()), add = {};
      for (const [k, v] of Object.entries(data)) if (v && v.spine && v.arms && !app.isBuiltin(k)) add[k] = v;
      if (!Object.keys(add).length) throw new Error('no poses in that file');
      S.user.poses = {...S.user.poses, ...add}; await app.store.save('poses', S.user.poses);
      toast(`Added ${Object.keys(add).length} pose${Object.keys(add).length > 1 ? 's' : ''}`); app.posesChanged(); app.sync();
    } catch (e) { toast('Could not read that file: ' + e.message, 'bad'); }
  }}});
  const posesJson = () => JSON.stringify(S.user.poses, null, 1);
  const copyText = async (title, text) => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { textDialog(title, text, 'Select all and copy.'); } };
  const bring = h('div', {class: 'row'});
  sync(() => {
    const lo = app.localOnly && app.localOnly.poses.filter(n => !S.user.poses[n] && !app.isBuiltin(n));
    bring.replaceChildren(...(lo && lo.length && app.store.server ? [h('button', {type: 'button', class: 'btn', on: {click: async () => {
      for (const n of lo) S.user.poses[n] = app.browserCopy.poses[n];
      await app.store.save('poses', S.user.poses); app.localOnly.poses = []; app.posesChanged(); app.sync(); toast('Copied into the project folder');
    }}}, `Bring in ${lo.length} pose${lo.length > 1 ? 's' : ''} kept in this browser`)] : []));
  });
  const backup = h('details', {class: 'more'}, h('summary', {class: 'note', style: 'cursor:pointer;min-height:32px;display:flex;align-items:center'}, 'Copies and files'),
    h('div', {class: 'row', style: 'margin-top:8px'},
      h('button', {type: 'button', class: 'btn', on: {click: () => download('poses.json', posesJson())}}, icon('down'), 'Download my poses'),
      h('button', {type: 'button', class: 'btn', on: {click: () => copyText('My poses', posesJson())}}, icon('copy'), 'Copy'),
      h('button', {type: 'button', class: 'btn', on: {click: () => fileIn.click()}}, 'Load a file…'), fileIn),
    h('p', {class: 'note', style: 'margin-top:8px'}, app.store.server ? 'Your poses are saved in noodle/user/poses.json.' : 'The studio server is not running, so poses stay in this browser. Download them to keep them, or to put them in noodle/user/poses.json.'));
  const saveSec = section('Save', true, nameIn, h('div', {class: 'row'}, saveNew, saveOver), saveMsg,
    h('div', {class: 'row'}, h('button', {type: 'button', class: 'btn', on: {click: exportSvg}}, icon('down'), 'Picture of this pose')),
    h('div', {class: 'sub'}, 'My poses'), myList, bring, backup);

  root.append(section('Start from', !window.matchMedia('(max-width: 960px)').matches, startNote, gallery), selSec, faceSec, bodySec, handsSec, legsSec, extrasSec, saveSec);
}
