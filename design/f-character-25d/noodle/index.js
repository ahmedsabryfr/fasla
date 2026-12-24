/* Noodle: the canonical 2.5D rig. One entry: render(pose, look, opts) -> a static SVG string, colours baked.
   No script, CSS, filters, blend modes or external references in the output (gradients, clip paths, masks and <use> by
   local id only), so it renders through librsvg. Pure functions, no DOM, no Node APIs, no module state: a browser page
   can import this file and call render() on every frame. See README.md for the data formats. */
import {OUT, LIGHT, CAST, SHADOW_INK, W, H, GROUND, VB, f, pt, add, rotv, clamp, mix, angDiff, ramp, curve, Ctx, use, tube} from './kit.js';
import * as Hands from './hands.js';
import {SKINS, skinOf, skinRamp} from './palette.js';
import {TOPS, BOTTOMS, SHOES, OUTFITS} from './garments.js';
import {FACES, faceOf} from './faces/index.js';
import {HEAD_TOPS, DEFAULT_TOP, trayTop} from './tops/index.js';
import {CHARACTERS, characterOf, prayerOutfit} from './characters.js';
import {HATS, headSvg} from './head.js';
import {DIM, BODY, ROOT_IN, solve} from './skeleton.js';
import {drawBody} from './body.js';
import {prop, chair, windowProp} from './props.js';
import {POSES, POSE_GROUPS} from './poses/index.js';
import {arm, leg, legs, SPINE0, mirror, lerpPose} from './pose.js';

export {CHARACTERS, characterOf, SKINS, TOPS, BOTTOMS, SHOES, OUTFITS, FACES, HEAD_TOPS, HATS, POSES, POSE_GROUPS, DIM, BODY, Hands,
  arm, leg, legs, SPINE0, mirror, lerpPose, skinRamp, ramp, curve, LIGHT, W, H, GROUND};
export {EASINGS, SWITCH_AT, tween, animDuration, sampleAnim, animFrames, resolveKeyPose} from './anim.js';

// ---------- the look: what the user picked. {who?, skin, face, top, outfit, prayer?, hat?, acc?}; a string is an outfit name.
// who: a key of CHARACTERS (missing or unknown = Noodle), which gives the default hair and outfit. prayer: true or a key of
// the character's prayer clothes, worn instead of the outfit and its hat.
export const DEFAULT_LOOK = {face: 'dots', top: DEFAULT_TOP, outfit: 'desk'};
export function resolveLook(look) {
  const L = typeof look === 'string' ? {outfit: look} : (look || {});
  const who = characterOf(L.who);
  const o = prayerOutfit(who, L.prayer) || (typeof L.outfit === 'object' && L.outfit ? L.outfit : OUTFITS[L.outfit] || who.outfit);
  const fl = {...skinOf(L.skin || o.skin || 'egg')}, SK = skinRamp(fl);
  const topIn = L.top === undefined ? who.top : L.top;
  const top = typeof topIn === 'string' ? {style: topIn} : (topIn || {style: 'bare'});
  const garTop = o.top && TOPS[o.top.style] ? {...TOPS[o.top.style], ...o.top} : null;
  const bot = o.bottom && BOTTOMS[o.bottom.style] ? {...BOTTOMS[o.bottom.style], ...o.bottom} : null;
  const hat = L.hat !== undefined && !L.prayer ? L.hat : (o.hat || null);
  return {faceKit: faceOf(L.face || DEFAULT_LOOK.face), fl, SK, top, garTop, bot, hat, acc: L.acc !== undefined ? L.acc : o.acc, shoes: o.shoes, outfit: o, who: who.key, lash: who.lash};
}

// a default id prefix from the inputs: pure, and two identical drawings in one page share identical defs (harmless)
function idFor(k, ...xs) {
  const s = JSON.stringify(xs); let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return k + h.toString(36) + '_';
}

// cast shadows: the receiver redrawn in its own colours pushed toward a muted plum grey (darkens and desaturates at once)
const SHADE_INK = '#5a4858', SHADE_K = .24;
const shadeSvg = svg => svg.replace(/(fill|stroke|stop-color)="#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})"/g, (m, k, c) => {
  const hex = '#' + (c.length === 3 ? c.split('').map(x => x + x).join('') : c).toLowerCase();
  return hex === OUT ? m : `${k}="${mix(hex, SHADE_INK, SHADE_K)}"`;
});

// the pose's face spec for a face kit: faceBy[kit] if the pose has one, else face
const faceSpec = (p, FK) => (p.faceBy && p.faceBy[FK.key] !== undefined ? p.faceBy[FK.key] : p.face);

/* render(pose, look, opts) -> SVG string, viewBox 0 -12 200 262 (a 200 x 250 canvas, ground at y = 240).
   pose: a name from POSES or a pose object. look: see resolveLook. opts:
     side 'L' | 'R' (R = mirrored)   expr (an expression overriding the pose's face)   look [x, y] (gaze target)
     blink 0..1 (true = 1)   lod 'small' (fatter, fewer details for 104 / 48 px)   idp (id prefix)
     viewBox   noGround   flat (no cast shadows)   noHands   noUnion   debug (construction lines) */
export function render(poseIn, lookIn, opts = {}) {
  let p = typeof poseIn === 'string' ? POSES[poseIn] : poseIn;
  if (!p) throw new Error('no pose ' + poseIn);
  if (opts.side === 'R') p = mirror(p);
  const L = resolveLook(lookIn), {faceKit: FK, fl, SK, garTop: top, bot} = L;
  const ctx = Ctx(opts.idp || idFor('n', p, lookIn, opts.expr, opts.look, opts.blink, opts.lod), DIM.ow);
  const D = DIM, ow = ctx.ow;
  const blink = opts.blink === true ? 1 : opts.blink !== undefined ? +opts.blink || 0 : +p.blink || 0;   // opts, else the pose's own
  const acc = p.acc || L.acc;
  const S = solve(p, top, opts.lod);
  const {parts, contacts} = drawBody(ctx, S, {top, bot, shoes: L.shoes, SK}, opts);
  // an arm's castK (animation only, 0..1): how dark the shadow it casts is, so a shadow can fade in as an arm comes
  // forward instead of appearing in one frame. Left out, nothing changes.
  for (const q of parts) {
    const km = /^(arm|hand)([LR])$/.exec(q.key || ''), a = km && p.arms.find(x => x.side === km[2]);
    if (a && a.castK !== undefined) q.castK = clamp(+a.castK, 0, 1);
  }
  const {spine, yaw, pitch} = S;

  // ---------- head
  {
    const E = FK.prepare(opts.expr !== undefined ? opts.expr : faceSpec(p, FK), !!p.mirrored, opts.look);
    const s = D.R / 14, lw = ow / s, Lh = rotv(LIGHT, -(p.tilt || 0));
    const hd = headSvg(ctx, FK, E, {top: L.top, hat: L.hat, hood: top && top.hood ? top.colour : null, acc, mir: !!p.mirrored, lash: L.lash}, fl, SK, {yaw, pitch, L: Lh, lw, lod: opts.lod, blink});
    const T = `translate(${pt(p.head)}) rotate(${f(p.tilt || 0)}) scale(${f(s * 1000) / 1000})`;
    if (hd.back) parts.push({z: 29, svg: `<g transform="${T}">${hd.back}</g>`, key: 'headBack'});
    const hc = add(p.head, [-1, 2]);
    parts.push({z: 40, svg: `<g transform="${T}">${hd.front}</g>`, sil: `<circle cx="${f(hc[0])}" cy="${f(hc[1])}" r="${f(D.R - 2)}"/>`, cast: true, key: 'head'});
  }

  // ---------- props and the chair
  let behind = '', infront = '';
  if (p.chair) { const c = chair(ctx, p.chair, !!p.mirrored); behind += c.back; parts.push({z: 25, svg: c.front, key: 'seat'}); }
  if (p.window) behind += windowProp(ctx, p.window);
  for (const q of p.props || []) { if (q.back) behind += prop(ctx, q); else infront += prop(ctx, q); }

  // ---------- assemble: sort by depth, then lay cast shadows from nearer parts onto each receiver
  parts.sort((a, b) => a.z - b.z);
  for (const q of parts) if (q.sil) q.silId = ctx.raw(i => `<g id="${i}">${q.sil}</g>`);
  let body = '';
  for (const q of parts) {
    body += q.svg;
    if (!q.recv || opts.flat) continue;
    // a caster may name its only receivers (a gripping hand's fingers shadow only the limb they hold)
    const casters = parts.filter(c => c.cast && c.z > q.z && c.silId && c !== q && (!c.castOn || c.castOn.includes(q.key)) && !(c.castK <= .004));
    if (!casters.length) continue;
    // the shadow is the receiver itself redrawn in its own darker colours, shown only where the nearer parts'
    // silhouettes, slid away from the light, fall on it: a crisp mask
    const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}">${casters.map(c => `<g transform="translate(${pt(c.castOff || CAST)})"${c.castK !== undefined && c.castK < 1 ? ` opacity="${Math.round(c.castK * 100) / 100}"` : ''}>${use(c.silId, 'fill="#fff" stroke="#fff"')}</g>`).join('')}</mask>`);
    body += `<g mask="url(#${m})">${shadeSvg(q.svg)}</g>`;
  }
  // the ground: one soft shadow under the figure and a darker contact under each shoe that touches it
  let ground = '';
  if (!opts.noGround) {
    const xs = contacts.length ? contacts.map(c => c.foot[0]) : (p.legs || []).map(l => l.foot[0]);
    const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : spine.at(1)[0];
    const g = ctx.raw(i => `<radialGradient id="${i}"><stop offset="0" stop-color="${SHADOW_INK}" stop-opacity=".42"/><stop offset=".6" stop-color="${SHADOW_INK}" stop-opacity=".2"/><stop offset="1" stop-color="${SHADOW_INK}" stop-opacity="0"/></radialGradient>`);
    ground += `<ellipse cx="${f(cx + 6)}" cy="${GROUND + 1}" rx="52" ry="8" fill="url(#${g})"/>`;
    for (const c of contacts) ground += `<ellipse cx="${f(c.x)}" cy="${GROUND}" rx="${c.rx}" ry="${c.rx > 10 ? 2.6 : 2.2}" fill="${SHADOW_INK}" opacity=".35"/>`;
  }
  // debug: the construction: spine, shoulder line, joints and the discs the arm-body union is drawn in
  if (opts.debug) {
    const c = '#7ef0c4', dot = (q, r) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${r}" fill="${c}" stroke="#0d090c" stroke-width=".6"/>`;
    infront += `<path d="${spine.d}" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="3 2"/>`;
    const js = S.ARMS.filter(A => !A.a.s);
    if (js.length === 2) infront += `<path d="M${pt(js[0].s)}L${pt(js[1].s)}" stroke="${c}" stroke-width="1"/>`;
    for (const A of S.ARMS) infront += dot(A.s, 2) + (A.join ? `<circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach || 24)}" fill="none" stroke="${c}" stroke-width=".7" stroke-dasharray="2 2"/><path d="M${pt(A.C.at(-ROOT_IN / A.C.total))}L${pt(A.s)}" stroke="#ff6f61" stroke-width="1.4"/>` : '');
  }
  const vb = opts.viewBox || VB;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}"><defs>${ctx.defs.join('')}</defs>${ground}${behind}${body}${infront}</svg>`;
}

/* renderHead(expr, look, opts): the head alone, viewBox -28 -34 56 60 (head units: centre 0,0, radius 14).
   expr: an expression name or spec for the look's face. opts: turn (-1..1), pitch, tilt (deg), blink, look [x, y],
   mirror, lod, acc, noFace, viewBox, idp. */
export function renderHead(expr, lookIn, opts = {}) {
  const L = resolveLook(lookIn), {faceKit: FK, fl, SK, garTop: top} = L;
  const ctx = Ctx(opts.idp || idFor('k', expr, lookIn, opts), DIM.ow);
  const mir = !!(opts.mirrored || opts.mirror);
  const E = FK.prepare(expr, mir, opts.look);
  const tilt = opts.tilt || 0, Lh = rotv(LIGHT, -tilt), lw = DIM.ow / (DIM.R / 14);
  const hd = headSvg(ctx, FK, E, {top: L.top, hat: L.hat, hood: top && top.hood ? top.colour : null, acc: opts.acc || L.acc, mir, lash: L.lash}, fl, SK,
    {yaw: (opts.turn || 0) * .75, pitch: opts.pitch || 0, L: Lh, lw, lod: opts.lod, blink: opts.blink === true ? 1 : +opts.blink || 0, noFace: opts.noFace});
  const g = tilt ? `<g transform="rotate(${f(tilt)})">${hd.back}${hd.front}</g>` : hd.back + hd.front;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${opts.viewBox || '-28 -34 56 60'}"><defs>${ctx.defs.join('')}</defs>${g}</svg>`;
}

/* renderTray(state, look, opts): the 16-24 px tray / top bar icon, 24 x 24. Always the bare head: the look's skin and
   face are used, its head top, hat and outfit are not. States: the face kit's TRAY keys (fresh lean slump headsUp due
   late held snoozed brk away paused). opts: mirror, idp. */
export const TRAY_STATES = Object.keys(FACES.dots.TRAY);
export function renderTray(state, lookIn, opts = {}) {
  const L = resolveLook(lookIn), FK = L.faceKit, {fl, SK} = L;
  const topTray = (mood, lw) => trayTop({style: 'bare'}, {fl, SK, yaw: 0, pitch: 0, L: LIGHT, lw, mood, mir: !!opts.mirror});
  return FK.renderTray(state, fl, SK, {idp: opts.idp || idFor('t', state, FK.key, fl, !!opts.mirror, ...(L.lash ? ['lash'] : [])), topTray, lash: L.lash});
}

// the bust: the same rig, cropped to head and chest
export function renderBust(pose, look, opts = {}) {
  const p = typeof pose === 'string' ? POSES[pose] : pose;
  const cx = p.head[0], cy = p.head[1];
  return render(p, look, {...opts, noGround: true, viewBox: `${f(cx - 44)} ${f(cy - 34)} 88 88`});
}

/* renderHand(hand, opts): one glove on a stub of forearm (a hand editor's preview). hand: a shape name or an arm-like
   {hand, view, turn, pitch}. opts: rot (deg, -90 = fingers up), flip, arm (deg the forearm points; default rot), skin,
   sc, vb, lod, mode: 'bones' | 'flat' | 'plain' | undefined (full), noArm, extra (svg in hand space), idp. */
export function renderHand(hand, opts = {}) {
  const ctx = Ctx(opts.idp || idFor('h', hand, opts), opts.ow || DIM.ow);
  const a = typeof hand === 'string' ? {hand} : hand, sc = opts.sc || 1, rot = opts.rot === undefined ? -90 : opts.rot, flip = opts.flip || 1;
  const fa = opts.arm === undefined ? rot : opts.arm, SK = skinRamp(skinOf(opts.skin || 'egg'));
  let Lh = rotv(LIGHT, -rot); Lh = [Lh[0], Lh[1] * flip];
  const d = rotv([1, 0], fa), pitch = Hands.resolve(a).pitch, stub = 30 * Math.max(.12, Math.cos(pitch * Math.PI / 180));
  const mode = opts.mode;
  const gl = Hands.draw(ctx, a, {L: Lh, ow: ctx.ow * .84 / sc, cuffRel: clamp(angDiff(fa, rot), -70, 70) * .75 * flip, lod: opts.lod, flat: mode === 'flat' || mode === 'bones', noDetail: mode === 'plain', split: opts.split});
  const tr = `transform="rotate(${f(rot)}) scale(${f(sc)} ${f(sc * flip)})"`;
  let body = opts.noArm ? '' : tube(ctx, `M${pt([d[0] * -stub, d[1] * -stub])}L0 0`, DIM.armW, SK, {});
  if (mode === 'bones') body += `<g ${tr} opacity=".45">${gl.under}${gl.svg}</g><g ${tr}>${Hands.bones(a)}</g>`;
  else body += `<g ${tr}>${gl.under}${gl.svg}${opts.extra || ''}</g>`;
  const c = [Math.cos(rot * Math.PI / 180) * 11 * sc, Math.sin(rot * Math.PI / 180) * 11 * sc], vb = opts.vb || `${f(c[0] - 30)} ${f(c[1] - 30)} 60 60`;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb}"><defs>${ctx.defs.join('')}</defs>${body}</svg>`;
}

// expressions helpers for a face kit by key
export const blendExpr = (face, a, b, t) => faceOf(face).blendExpr(a, b, t);
export const EXPRESSIONS = Object.fromEntries(Object.entries(FACES).map(([k, F]) => [k, F.EXPRESSIONS]));
