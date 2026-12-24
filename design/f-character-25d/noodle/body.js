/* The body: torso with soft shoulders, the garments on it, legs and shoes, arms (tapered hoses) with their sleeves, and
   the gloves (hands.js). Takes the skeleton from skeleton.js; returns depth-sorted parts for render.js to assemble.
   Parts: {z, svg, sil?, cast?, recv?, key, castOn?, castOff?}. z: <30 behind the torso, 30 torso, 30-40 in front of
   it, 40 head, >40 in front of the head. */
import {OUT, LIGHT, W, H, GROUND, f, pt, add, sub, mul, len, nrm, lerp, dot, rotv, clamp, mix, ramp, curve, smooth, prof,
  acrossAng, angDiff, ribbon, sideLight, use, TUBE_BANDS, tubeLine, tubeFill, G, tube, blobParts, blob, profTube, sm, sphere} from './kit.js';
import {flower, clothRamp} from './cloth.js';
import * as Hands from './hands.js';
import {SHOES} from './garments.js';
import {DIM, ROOT_IN} from './skeleton.js';

const HAND_LINE = .84;   // a hand's forms are small: its outline is a little lighter than the body's
// sole of the shoe in foot space: a line from heel to toe with round ends of this radius; a flat planted sole bottoms out at y = 240.8
const SOLE = [[-9.5, 5.6], [12.5, 5.6]], SOLE_R = 1.8, SOLE_FLOOR = GROUND + .8;
function soleLow(foot, dir, fs, ang) {
  const q = SOLE.map(c => { const r = rotv(c, ang); return [foot[0] + r[0] * dir * fs, foot[1] + r[1] * fs + SOLE_R * fs]; });
  return q[0][1] >= q[1][1] ? q[0] : q[1];
}
// a shoe in foot space: ankle at 0,0, toe towards +x (SHOES in garments.js)
function shoe(ctx, kind, col, ow, L) {
  const S = SHOES[kind] || SHOES.sneaker, R = ramp(col);
  let s = '';
  const ids = S.parts.map(q => ({i: ctx.def(smooth([q.p[0], ...(q.p.length > 2 ? q.p.slice(1, -1) : [lerp(q.p[0], q.p[1], .5)]), q.p[q.p.length - 1]])), w: q.w}));
  if (S.sole) { const i = ctx.def('M-9.5 5.6 L12.5 5.6'); s += tubeLine(ctx, i, 3.6, {L, ow}) + tubeFill(ctx, i, 3.6, ramp('#fff2e6'), {L}); }
  s += ids.map(q => tubeLine(ctx, q.i, q.w, {L, ow})).join('') + ids.map(q => tubeFill(ctx, q.i, q.w, R, {L})).join('');
  if (S.detail) s += `<path d="${S.detail.d}" stroke="${R.core}" stroke-width="${S.detail.w}"/>`;
  return G(s);
}
// a mask that fades a part out inside a circle (a limb's root growing out of the body)
function rootFade(ctx, c, r) {
  const fade = ctx.raw(i => `<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}"><stop offset=".55" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient>`);
  return ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}" fill="url(#${fade})"/></mask>`);
}

// ---------- robes
const HEM_Y = 225;       // a robe's hem: level, just above the ankles, the feet showing under it
// the curve a robe's body lies on: the spine, then on down to between the feet. t is the spine's (px / the spine's length)
function robeCurve(p, spine) {
  const feet = (p.legs || []).map(l => l.foot[0]), end = spine.at(1);
  const mid = feet.length ? (Math.min(...feet) + Math.max(...feet)) / 2 : end[0];
  const Q = curve([...p.spine, lerp(end, [mid, HEM_Y], .5), [mid, HEM_Y]]), k = spine.total / Q.total;
  const C = {...Q, at: t => Q.at(t * k), tan: t => Q.tan(t * k), total: spine.total};
  // how far out from the hem's middle the leg on one side reaches (a foot under the hem, a knee above it), with room to spare
  const reach = sx => clamp(Math.max(0, ...(p.legs || []).flatMap(l => [(l.foot[0] - mid) * sx, (l.knee[0] - mid) * sx - 3])) + DIM.legW / 2 + DIM.ow + 5, 0, 44);
  return {C, t1: 1 / k, reach};
}
// a small four-petal flower print laid on a curve (a robe's body, a sleeve): staggered rows, so many px apart
function flowersOn(C, t0, t1, hw, o, lod, off = 0) {
  if (lod === 'small') return '';
  const L = C.total, dy = 15, dx = 17; let s = '', row = 0;
  for (let d = t0 * L + off; d < t1 * L; d += dy, row++) {
    const t = d / L, c = C.at(t), g = C.tan(t), n = [g[1], -g[0]], w = hw(t) + 4;
    for (let u = (row % 2 ? dx / 2 : 0) - Math.ceil(w / dx) * dx; u <= w; u += dx) if (u >= -w) s += flower(add(add(c, mul(n, u)), [0, (row + Math.round(u / dx)) % 2 ? 1.2 : -1]), o, row * 40 + u * 3);
  }
  return s;
}

/* S: skeleton (skeleton.js). w: {top, bot, shoes, SK} (resolved garments, shoe {kind, colour}, the skin ramp).
   opts: {lod, noUnion, noHands}. Returns {parts, contacts}. */
export function drawBody(ctx, S, w, opts = {}) {
  const {p, M, spine, yaw, bw, TW, across, hemAng, hipAt, gS, armW, baseHw, limbR, gloveFrame, ARMS} = S;
  const {top, bot, SK} = w, D = DIM, ow = ctx.ow;
  const TR = top ? (top.robe ? clothRamp : ramp)(top.colour) : null;
  const recvList = p.recv || [];
  const parts = [];
  // ---------- a robe (top.robe) runs past the pelvis to a level hem just above the ankles, so its body follows the spine
  // and then falls to between the feet. GC is the curve a garment's body lies on, with the spine's own t (0 neck, 1 pelvis).
  const robe = !!(top && top.robe), RB = robe ? robeCurve(p, spine) : null, GC = robe ? RB.C : spine;
  // ---------- sleeves. A sleeve is a ribbon on the arm, its width the arm's own taper plus the garment's ease.
  // a flared sleeve (wider at the cuff, the raincoat) on a raised arm falls back towards the shoulder: the flare closes and
  // the cuff slides down the arm, so an overhead arm doesn't carry a wide wedge of coat up past the head
  const sEase = top && top.sleeve ? prof(top.sleeve.hw) : null, e0 = sEase ? sEase(0) : 0;
  const sleeveFall = C => {
    const hwt = top.sleeve.hw, flare = hwt[hwt.length - 1][1] - hwt[0][1];
    return flare > 1 ? clamp((C.at(0)[1] - C.at(1)[1] - 8) / 30) : 0;
  };
  const sleeveT1 = C => top.sleeve.t1 - (top.sleeve.stay ? 0 : .16 * sleeveFall(C));   // stay: the cuff keeps at the wrist, no bare forearm
  const sleeveHW = C => { const k = sleeveFall(C), h0 = top.sleeve.hw[0][1]; return t => armW(t) / 2 + sEase(t) + (h0 - sEase(t)) * k * .8; };
  // which edge of an arm's ribbon is its underside (the armpit's side): inward when it hangs, down when it is level,
  // outward when it is overhead. +1 = the ribbon's left edge.
  const underSide = A => dot([-A.out[1], A.out[0]], gS) > 0 ? 1 : -1;
  // the radius of the shoulder mass an arm grows out of: the body's ball (or the arm's own root) plus the sleeve's ease
  const rootR = () => (M.ball || armW(0) / 2) + e0;
  // a side arm is drawn from a little way inside the body, so its lit side runs on into the body's instead of ending
  // in a round cap under the body's shade (see the union below)
  const rootT = A => A.join ? -ROOT_IN / A.C.total : 0;
  // from: where the ribbon starts along the arm (default its root); a later start is the forearm's own copy (below)
  // (start: the start's shape; default a dome at the root, flat for a later start)
  const sleeveD = (A, from, start) => {
    const C = A.C, t1 = sleeveT1(C), slant = top.sleeve.slant ? underSide(A) * top.sleeve.slant : 0;
    return ribbon(C, from === undefined ? rootT(A) : from, t1, sleeveHW(C), {start: start || (from === undefined ? 'dome' : 'flat'), end: 'arc', endBulge: 2.2, steps: 14, ...(slant ? {endAng: acrossAng(C, t1) + slant} : {})});
  };
  const sleeveDraw = (A, from, start) => {
    const C = A.C, sv = {...top.sleeve, t1: sleeveT1(C)}, lw = sleeveHW(C), dirL = sideLight(C, .3, .55, p.softLight || 0), wc = armW(0) + 8;
    let inner = '';
    if (top.flowers) inner += flowersOn(C, 6 / C.total, sv.t1, lw, top.flowers, opts.lod, 5);
    if (top.stripes) {
      // the body's stripes carried down the arm: the same width and spacing in px, the first one where the body's first
      // stripe meets a hanging arm, so the two line up across the armhole when the arm is down
      const Ls = spine.total, per = (top.stripes[1] - top.stripes[0]) * Ls, wd = .07 * Ls / C.total, end = sv.t1 - (sv.rib || 0) - .01;
      for (let s0 = Math.max(4, (top.stripes[0] - A.tJ) * Ls * 1.08); s0 / C.total + wd < end; s0 += per) { const t = s0 / C.total; inner += blob(ctx, ribbon(C, t, t + wd, lw, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 1.6}), ramp(top.stripe), wc, {dir: dirL, noLine: true}).svg; }
    }
    if (sv.hem) { const th = sv.hem / C.total; inner += blob(ctx, ribbon(C, sv.t1 - th - .03, sv.t1 + .03, t => lw(t) + 1, {start: 'arc', startBulge: 1.2, end: 'flat'}), ramp(mix(top.colour, '#3a1530', .1)), wc, {dir: dirL, noLine: true}).svg; }
    const b = blobParts(ctx, sleeveD(A, from, start), TR, wc, {dir: dirL});
    let extra = '';
    if (sv.rib) extra = blob(ctx, ribbon(C, sv.t1 - sv.rib, sv.t1, t => lw(t) - .4, {start: 'arc', startBulge: 1.6, end: 'arc', endBulge: 2}), ramp(mix(top.colour, '#3a1530', .12)), wc - 1, {dir: dirL}).svg;
    return {...b, inner, extra, svg: b.line + b.rim + `<g clip-path="url(#${b.clip})">${b.lv.join('')}${inner}</g>` + extra};
  };
  // each arm's drawing is made before the torso: the torso draws the root of a side arm a second time, as part of itself
  for (const A of ARMS) {
    const t0 = rootT(A);
    A.tube = profTube(ctx, A.C, t0, 1, t => armW(t) / 2, t => armW(t) / 2, SK, {spec: A.C.total > 50 ? A.C.part(.2, .38, 4) : null});
    if (top && top.sleeve) A.sleeve = sleeveDraw(A);
    // a joined front arm hides its root where it lies over the body (the torso draws it there, below). That mask is cut
    // in screen space, so a forearm folding back over the chest (a shush, a watch, a grip) would be hidden with it: the
    // forearm, elbow to wrist, is drawn a second time on its own, with its own line, over the masked arm
    if (A.kind === 'front' && A.join && !opts.noUnion) {
      let tE = 0, bd = 1e9;
      for (let i = 0; i <= 100; i++) { const d = len(sub(A.C.at(i / 100), A.a.e)); if (d < bd) { bd = d; tE = i / 100; } }
      A.fore = profTube(ctx, A.C, tE, 1, t => armW(t) / 2, t => armW(t) / 2, SK, {}); A.foreT = tE; A.foreAt = A.C.at(tE);
      if (top && top.sleeve && sleeveT1(A.C) > tE + .03) A.foreSleeve = sleeveDraw(A, tE);
    }
  }

  // ---------- torso: skin, then the bottom's seat, then the top
  // with a bottom on, the skin stops early so its round end stays inside the seat instead of poking out between the legs
  const tEnd = bot ? 1 + 3 / spine.total - (TW / 2 + ow) / spine.total : 1;
  const tN0 = -.13, tN1 = .03;                     // the neck: from under the head to where the body is its full width
  // how much shoulder the body shows on an arm's side: all of it for an arm at the flank, some for a far arm that comes
  // from behind none where the pose puts the joint well inside the body
  const massK = A => A.kind === 'far' ? .55 : A.lat > baseHw(A.tJ) - 8 ? 1 : 0;
  const SIDE = {}; for (const A of ARMS) SIDE[A.sx] = A;
  // the half width of the upper body on one side, for the skin (ease 0) or a garment: the base width, a swell out to the
  // tip of the shoulder (the joint's distance from the spine plus the shoulder's radius), and the neck under the head
  const edge = (sx, ease, r) => {
    const A = SIDE[sx], k = A ? massK(A) : 0, Ls = spine.total;
    const A0 = k ? (A.lat + r - baseHw(A.tJ) - ease(A.tJ)) * k : 0, Dn = A ? M.Dn + 14 * A.raise : 0;
    return t => {
      let h = baseHw(t) + ease(t);
      if (A0 > 0) { const s = (t - A.tJ) * Ls; if (s > -M.U && s < Dn) h += A0 * (s < 0 ? sm((s + M.U) / M.U) : 1 - sm(s / Dn)); }
      if (M.neck && t < tN1) h = M.neck + ease(t) + (h - M.neck - ease(t)) * sm((t - tN0) / (tN1 - tN0));
      return h;
    };
  };
  const zero = () => 0;
  // THE UNION. A side arm grows out of the flank: its root is drawn again in the torso's own layer, and the two are shaded
  // as one form. Shading is laid in levels (rim, core, mid, base, light); at each level the body's band goes down first and
  // the arm's band on top, so a point takes the lighter of the two: the arm's lit side runs on into the body, its shade
  // side dies where the body is lit, and the body's line under the arm is covered. No masks, no fades. The arm proper
  // (with its line) is drawn behind the torso as before; only inside a disc round each shoulder does its fill come forward.
  const sides = opts.noUnion ? [] : ARMS.filter(A => A.join);   // noUnion: the sheet's diagram, arms simply behind the torso
  for (const A of sides) A.reach = Math.max(24, len(sub(A.a.e, A.s)) * .86);
  const discId = sides.length ? ctx.raw(i => `<clipPath id="${i}">${sides.map(A => `<circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach)}"/>`).join('')}</clipPath>`) : null;
  const inDisc = s => s && discId ? `<g clip-path="url(#${discId})">${s}</g>` : '';
  let tsvg, tsil, skinShape = null;
  {
    let line, bands, spec;
    // a body with shoulders: the same tube, its width swelling out to each shoulder and narrowing to the neck
    const b = profTube(ctx, spine, tN0, tEnd, edge(-1, zero, M.ball), edge(1, zero, M.ball), SK, {spec: spine.part(.1, .22, 5), steps: 17, inset: TW / 2});
    line = b.line; bands = b.bands; spec = b.spec; tsil = b.sil; skinShape = b.edgeId;
    // under a top the skin's shoulders are covered, so only a bare body needs its arms joined on
    // (the union is drawn as one group inside the discs, over the plain body: clipped once, its edge leaves no seam)
    tsvg = line + bands.join('') + (top ? '' : inDisc(bands.map((s, i) => s + sides.map(A => A.tube.bands[i]).join('')).join(''))) + spec;
  }
  const sideL = sideLight(spine, .5, .55, p.softLight || 0);
  if (bot) {
    const hw = prof(TW / 2 + 2.2);
    const d = ribbon(spine, bot.seat[0], bot.seat[1], hw, {start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 5, startAng: hemAng(bot.seat[0], 1), endAng: hemAng(1, 1), steps: 16});
    const R = ramp(bot.colour);
    tsvg += blob(ctx, d, R, TW + 4, {dir: sideL}).svg;
    tsil += `<path d="${d}" stroke-width="${f(2 * ow)}"/>`;
  }
  let topB = null, robeEdge = null, union0 = '', union1 = '';
  const hk = top ? clamp((top.t1 - .6) / .4) : 0, eAng = robe ? 0 : top ? hemAng(Math.min(top.t1, 1), hk) : undefined;
  if (top) {
    // the garment's body: the same shape as the body under it plus its ease, so the outline runs neck, shoulder, flank in
    // one line; its top is round like the tube's own and sits under the head
    // (a robe's also swings out to whichever foot stands furthest, so no leg shows beside it)
    const ease = t => prof(top.body)(t) * bw, spread = sx => { const e0 = edge(sx, ease, rootR()); if (!robe) return e0; const k = Math.max(0, RB.reach(sx) - baseHw(RB.t1) - ease(RB.t1)); return t => e0(t) + k * sm((t - .55) / (RB.t1 - .55)); };
    const hl = spread(-1), hr = spread(1), t1 = robe ? RB.t1 : top.t1, wT = robe ? TW + 26 : TW + 8;
    const d = ribbon(GC, M.neck ? tN0 : 0, t1, null, {left: hl, right: hr, start: 'dome', end: 'arc', endBulge: robe ? 4 : top.style === 'rain' ? 5 : 3.2, endAng: eAng, steps: robe ? 30 : 22});
    let inner = '';
    if (robe) {
      robeEdge = {hl, hr};
      if (top.flowers) inner += flowersOn(GC, top.drape ? .3 : .02, t1, t => Math.max(hl(t), hr(t)), top.flowers, opts.lod);
      // cloth: a few long folds that open towards the hem, and a stitched hem line
      const F = (u0, u1, a, w) => { const P = Array.from({length: 7}, (_, i) => { const t = a + (t1 - .01 - a) * i / 6, u = u0 + (u1 - u0) * i / 6; return add(GC.at(t), mul([GC.tan(t)[1], -GC.tan(t)[0]], u * (u < 0 ? hl(t) : hr(t)))); }); return `<path d="${smooth(P)}" fill="none" stroke="${TR.core}" stroke-width="${w}" stroke-linecap="round" opacity=".75"/>`; };
      inner += opts.lod === 'small' ? F(.3, .36, 1.2, 1.8) : F(-.3, -.42, 1.12, 1.3) + F(.12, .1, 1.3, 1.1) + F(.42, .55, .98, 1.4);
    }
    if (top.stripes) {
      const SR = ramp(top.stripe), sl = sideLight(spine, .45, .55, p.softLight || 0);
      // each stripe is a ribbon on the same spine and is shaded with the same slide, so the shade lines up across stripes
      for (const t of top.stripes) inner += blob(ctx, ribbon(spine, t, t + .07, null, {left: hl, right: hr, start: 'arc', startBulge: 2.6, end: 'arc', endBulge: 2.6}), SR, TW + 6, {dir: sl, noLine: true}).svg;
    }
    if (top.print) { const c = add(spine.at(.3), mul(across(.3), yaw * 12)); inner += `<g transform="translate(${pt(c)}) rotate(${f(acrossAng(spine, .3))}) scale(${f(Math.cos(yaw))} 1)"><circle r="5.2" fill="${top.print}"/><circle r="2.2" fill="${top.colour}"/><path d="M-3 -3.6 A5.2 5.2 0 0 1 3.2 -3.4" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/></g>`; }
    topB = blobParts(ctx, d, TR, wT, {dir: sideL});
    // the same union as the skin's, for cloth: body and sleeves are one garment. Each keeps its own slide of light, clipped
    // to itself, and the levels are interleaved. Stripes and hems are drawn after: the body's inside the body, a sleeve's
    // only outside it, so the two patterns meet on the body's edge. That edge, inside a sleeve, is the armhole seam.
    const sl = sides.filter(A => A.sleeve), inSleeve = (A, s) => `<g clip-path="url(#${A.sleeve.clip})">${s}</g>`;
    tsvg += topB.line + topB.rim + `<g clip-path="url(#${topB.clip})">${topB.lv.join('')}</g>`;
    if (sl.length) union0 = inDisc(topB.rim + sl.map(A => A.sleeve.rim).join('') + topB.lv.map((s, i) => `<g clip-path="url(#${topB.clip})">${s}</g>` + sl.map(A => inSleeve(A, A.sleeve.lv[i])).join('')).join(''));
    tsvg += union0;
    if (inner) tsvg += `<g clip-path="url(#${topB.clip})">${inner}</g>`;
    if (sl.some(A => A.sleeve.inner)) {
      const off = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><use xlink:href="#${topB.id}" fill="#000"/></mask>`);
      union1 = inDisc(`<g mask="url(#${off})">${sl.map(A => A.sleeve.inner ? inSleeve(A, A.sleeve.inner) : '').join('')}</g>`);
      tsvg += union1;
    }
    if (top.armhole === 'set') tsvg += inDisc(sl.map(A => inSleeve(A, use(topB.id, `fill="none" stroke="${TR.core}" stroke-width="1.3"`))).join(''));
    if (top.armhole === 'raglan') for (const A of sl) {
      // a raglan seam runs from the collar to the armpit
      const hole = rootR(), nk = add(spine.at(.01), mul(across(.01), A.sx * (M.neck || baseHw(0) * .62))), ap = add(A.s, add(mul(gS, hole * .95), mul(A.out, -hole * .25)));
      tsvg += `<path d="M${pt(nk)}Q${pt(add(lerp(nk, ap, .55), mul(A.out, 2.4)))} ${pt(ap)}" fill="none" stroke="${TR.core}" stroke-width="1.2" stroke-linecap="round" clip-path="url(#${topB.clip})"/>`;
    }
    tsil += `<use xlink:href="#${topB.id}" stroke-width="${f(2 * ow)}"/>`;
    if (top.rib) { // ribbed hem
      const R2 = ramp(mix(top.colour, '#3a1530', .12)), t1 = top.t1, tm = t1 - top.rib / 2;
      const rd = ribbon(spine, t1 - top.rib, t1, null, {left: t => hl(t) - .6, right: t => hr(t) - .6, start: 'arc', startBulge: 3, end: 'arc', endBulge: 3.2, startAng: hemAng(t1 - top.rib, hk), endAng: eAng});
      const ga = spine.tan(tm), ac = across(tm), tk = eAng === undefined ? 0 : Math.tan(angDiff(eAng, acrossAng(spine, tm)) * Math.PI / 180);
      const ribs = Array.from({length: 7}, (_, i) => { const u = (i - 3) * 4.6 * bw + yaw * 6, q = add(add(spine.at(tm), mul(ac, u)), mul(ga, u * tk)); return `<path d="M${pt(sub(q, mul(ga, 3)))} L${pt(add(q, mul(ga, 4)))}" stroke="${R2.core}" stroke-width=".9" opacity=".6"/>`; }).join('');
      tsvg += blob(ctx, rd, R2, TW + 8, {dir: sideL, inner: ribs}).svg;
    }
  }
  if (top) {
    // collars
    if (top.neck === 'crew') {
      // a rib band that hugs the underside of the head, so it follows a tilted neck
      const cv = nrm(sub(spine.at(.06), p.head)), a0 = Math.atan2(cv[1], cv[0]), rr = D.R + ow * .55 + 1.6, sp = .66, R2 = ramp(mix(top.colour, '#3a1530', .1));
      const P0 = add(p.head, [Math.cos(a0 + sp) * rr, Math.sin(a0 + sp) * rr]), P1 = add(p.head, [Math.cos(a0 - sp) * rr, Math.sin(a0 - sp) * rr]);
      const arc = `M${pt(P0)}A${f(rr)} ${f(rr)} 0 0 0 ${pt(P1)}`;
      tsvg += `<g clip-path="url(#${topB.clip})" fill="none"><path d="${arc}" stroke="${R2.core}" stroke-width="5.4"/><path d="${arc}" stroke="${R2.base}" stroke-width="3.6"/></g>`;
    }
    if (top.neck === 'roll') {
      // just under the chin, so it shows: the first spine point that clears the head by a few px
      let tq = top.t0 + .05;
      for (let t = top.t0; t < .3; t += .01) if (len(sub(spine.at(t), p.head)) > D.R + ow + 1) { tq = t; break; }
      const q = spine.at(tq), an = acrossAng(spine, tq), R2 = ramp(top.colour), X = v => f(v * bw);
      tsvg += `<g transform="translate(${pt(q)}) rotate(${f(an)})">` + blob(ctx, `M${X(-15)} -5 Q0 -10 ${X(15)} -5 Q${X(18)} 3 ${X(14)} 7 Q0 11 ${X(-14)} 7 Q${X(-18)} 3 ${X(-15)} -5Z`, R2, 34, {L: rotv(LIGHT, -an)}).svg + '</g>';
    }
    if (top.neck === 'collar') {
      // placed by the head, not the spine: just under the chin, square to the head-to-chest direction
      const cv = nrm(sub(spine.at(Math.max(top.t0, 0) + .1), p.head)), q = add(p.head, mul(cv, D.R - 6)), an = Math.atan2(-cv[0], cv[1]) * 180 / Math.PI;
      const R2 = ramp(mix(top.colour, '#ffffff', .1)), X = v => f(v * bw);
      let c = '';
      for (const sx of [-1, 1]) c += blob(ctx, `M${f(yaw * 6)} 2 L${X(sx * 17)} -3 Q${X(sx * 18)} 8 ${X(sx * 9)} 13Z`, R2, 14, {L: rotv(LIGHT, -an)}).svg;
      tsvg += `<g transform="translate(${pt(q)}) rotate(${f(an)})">${c}</g>`;
    }
    if (top.pocket) {
      const c = add(spine.at(.68), mul(across(.68), yaw * 9)), tg = spine.tan(.68), ang = Math.atan2(tg[1], tg[0]) * 180 / Math.PI - 90, R2 = ramp(mix(top.colour, '#3a1530', .08));
      tsvg += `<g transform="translate(${pt(c)}) rotate(${f(ang)}) scale(${f(Math.max(.6, Math.cos(yaw)) * bw)} 1)">` + blob(ctx, 'M-12 -7 L12 -7 L15.5 8 Q0 10.4 -15.5 8Z', R2, 18, {L: rotv(LIGHT, -ang), ow: ow * .8}).svg + '</g>';
    }
    if (top.strings) {
      const q = spine.at(.04), ac = across(.04);
      // anchored across the neck, hanging straight down
      for (const sx of [-1, 1]) { const b = add(q, mul(ac, sx * 5 + yaw * 7)), P = (u, v) => pt(add(b, [u, v])); tsvg += tube(ctx, `M${P(0, 0)} Q${P(sx * .8, 12)} ${P(sx * .2, 22)}`, 2.4, ramp('#fff2e0'), {ow: 1.2}); }
    }
    if (top.placket && opts.lod !== 'small') {
      // a short front opening with small buttons in the cloth's own colour
      const [a, b] = top.placket, u = t => yaw * 16, P = t => add(spine.at(t), mul(across(t), u(t)));
      tsvg += `<path d="M${pt(P(a))}Q${pt(P((a + b) / 2))} ${pt(P(b))}" fill="none" stroke="${TR.core}" stroke-width="1.5" stroke-linecap="round"/>`;
      for (const k of [.42, .78]) { const q = add(P(a + (b - a) * k), mul(across(a), 2.6)); tsvg += `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="1.35" fill="${TR.light}" stroke="${mix(TR.core, OUT, .35)}" stroke-width=".7"/>`; }
    }
    if (top.buttons) for (const t of top.buttons) tsvg += sphere(add(spine.at(t), mul(across(t), yaw * 10)), 2.6, ramp('#3d6b8f'), 1.3);
  }
  if (bot && bot.bib) {
    const R = ramp(bot.colour), x = yaw * 6, ac0 = across(.36), q0 = add(spine.at(.36), mul(ac0, x));
    const bib = ribbon(spine, .36, .78, t => (12 + 3 * (t - .36) / .42) * bw, {start: 'flat', end: 'flat', steps: 12});
    const an = acrossAng(spine, .36);
    tsvg += `<g transform="translate(${f(x * ac0[0])} ${f(x * ac0[1])})">` + blob(ctx, bib, R, 26, {dir: sideL, inner: `<path transform="translate(${pt(spine.at(.36))}) rotate(${f(an)})" d="M-6 8 h12 v7 q-6 3 -12 0Z" fill="none" stroke="${R.core}" stroke-width="1.1"/>`}).svg + '</g>';
    const top0 = spine.at(.02), ac2 = across(.02), g2 = spine.tan(.02);
    for (const sx of [-1, 1]) {
      const a0 = add(q0, mul(ac0, sx * 9 * bw)), a2 = sub(add(top0, mul(ac2, sx * 12 * bw + x * .5)), mul(g2, 2)), a1 = add(lerp(a0, a2, .5), mul(across(.2), sx * 3 * bw));
      tsvg += tube(ctx, `M${pt(add(a0, mul(spine.tan(.36), 1)))} Q${pt(a1)} ${pt(a2)}`, 4.4, R, {ow: ow * .8}) + sphere(add(a0, mul(spine.tan(.36), 2)), 2, ramp('#ffd54a'), 1);
    }
  }
  const shapeId = topB ? topB.id : skinShape;       // the outermost upper-body layer as a fill shape
  if (robe) {
    // a robe hangs in front of the legs and behind the hands: the whole of it lies under the side arms, and its shoulders
    // are drawn once more over them, down to the armpits, so the arms still grow out of it with no seam
    // (the under copy leaves the arms out: they are drawn over it whole, and the discs' edges would show as hairlines)
    parts.push({z: 11.9, svg: tsvg.replace(union0, '').replace(union1, ''), sil: tsil, recv: true, cast: true, castOn: ['legL', 'legR'], castOff: [2, 5], key: 'robe'});
    // the shoulders' copy ends in a slanted cut along each arm's underside, almost along its line: the line tapers in to
    // the armpit instead of stopping dead or fading like smoke
    // (each piece fades where only shading meets, so no step shows on the sleeve or in the shadow under the arm)
    const T0 = .26, T1 = .37, up = [GC.at(T1), across(T1)], cuts = [], fades = [[GC.at(T0), GC.at(T1)]];
    cuts.push([add(up[0], mul(up[1], -90)), add(up[0], mul(up[1], 90)), add(add(up[0], mul(up[1], 90)), mul(gS, -120)), add(add(up[0], mul(up[1], -90)), mul(gS, -120))]);
    for (const A of sides) {
      const C = A.C, t = 22 / C.total, g = C.tan(t), under = mul([-g[1], g[0]], underSide(A)), q = add(C.at(t), mul(under, armW(t) / 2 + (sEase ? sEase(t) : 0) + ow / 2));
      const r = add(mul(g, Math.cos(.2)), mul(under, -Math.sin(.2))), lo = add(q, mul(r, Math.min(16, A.reach - 26))), hi = sub(q, mul(r, 34));
      fades.push([lerp(q, lo, .1), lo]);
      cuts.push([lo, hi, sub(hi, mul(under, 60)), sub(lo, mul(under, 60))]);
    }
    // (a mask, not a clip: a clip is applied to each shape in turn and lets the lines under the fills bleed along its edge)
    const gr = fades.map(([a, b]) => ctx.raw(i => `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`));
    const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}">${cuts.map((c, k) => `<path d="M${c.map(pt).join('L')}Z" fill="url(#${gr[k]})"/>`).join('')}</mask>`);
    parts.push({z: 30, svg: `<g mask="url(#${m})">${tsvg}</g>`, sil: tsil, recv: true, key: 'torso'});
    if (top.drape) {
      // the isdal's upper layer: a cape from under the hood over the shoulders, moving with the body, not with the head
      const t1 = .52, tW = .2, hw = h => t => (h(Math.min(t, tW)) + 2.6 + 2 * sm(t / tW)) * Math.sqrt(1 - clamp((t - tW) / (t1 + .012 - tW)) ** 2.4), dl = hw(robeEdge.hl), dr = hw(robeEdge.hr);
      const d = ribbon(GC, tN0, t1, null, {left: dl, right: dr, start: 'dome', end: 'arc', endBulge: 1, steps: 40});
      let inn = top.flowers ? flowersOn(GC, tN0, t1 + .12, t => Math.max(dl(t), dr(t)), top.flowers, opts.lod, 9) : '';
      // two soft folds falling from the chin
      const F = (u0, u1, a, b) => { const P = q => add(GC.at(q[0]), mul([GC.tan(q[0])[1], -GC.tan(q[0])[0]], q[1])); return `<path d="M${pt(P([a, u0]))}Q${pt(P([(a + b) / 2, u0 + (u1 - u0) * .3]))} ${pt(P([b, u1]))}" fill="none" stroke="${TR.core}" stroke-width="${opts.lod === 'small' ? 1.8 : 1.4}" stroke-linecap="round" opacity=".8"/>`; };
      inn += F(-13, -21, .1, .36) + F(12, 17, .12, .4);
      const b = blob(ctx, d, TR, TW + 26, {dir: sideL, inner: inn});
      parts.push({z: 31, svg: b.svg, sil: `<use xlink:href="#${b.id}"/>`, cast: true, castOff: [3, 5], recv: true, key: 'drape'});
    }
  } else parts.push({z: 30, svg: tsvg, sil: tsil, recv: true, key: 'torso'});

  // ---------- legs: hip (from the pelvis unless given), knee, ankle; the shoe pitches about the ankle
  const contacts = [];
  for (const l of p.legs || []) {
    const dir = l.dir || (l.side === 'L' ? -1 : 1), fs = 1.05 + (l.z > 20 ? .04 : 0), ang = l.ang || 0;
    const hip = l.hip || hipAt(l.side);
    let foot = l.foot;
    if (l.snap) { const lo = soleLow(foot, dir, fs, ang); foot = [foot[0], foot[1] + SOLE_FLOOR - lo[1]]; }
    const lo = soleLow(foot, dir, fs, ang), touch = l.ground !== undefined ? l.ground : Math.abs(lo[1] - SOLE_FLOOR) < 2.5;
    if (touch) contacts.push(Math.abs(ang) < 5 ? {x: foot[0] + 2, rx: 12, foot} : {x: lo[0] + (lo[0] > foot[0] ? -2 : 2), rx: 7, foot});
    const C = curve([hip, l.knee, foot]);
    const v1 = nrm(sub(l.knee, hip)), v2 = nrm(sub(foot, l.knee)), bend = Math.acos(clamp(dot(v1, v2), -1, 1)) * 180 / Math.PI;
    // a straight leg is lit square to it; a bent one by the key light itself, so thigh and shin both get their shade side
    const dirL = bend > 35 ? mul(LIGHT, .85) : sideLight(C, .5, .55, p.softLight || 0), steps = bend > 25 ? 22 : 12;
    let s = tube(ctx, C.d, D.legW, SK, {});
    let sil = `<use xlink:href="#${ctx.def(C.d)}" fill="none" stroke-width="${f(D.legW + 2 * ow)}" stroke-linecap="round"/>`;
    if (bot) {
      const R = ramp(bot.colour), hw = prof(bot.leg.hw), lw = t => D.legW / 2 + hw(t);
      const ld = ribbon(C, -.06, bot.leg.t1, lw, {end: 'arc', endBulge: 2.4, steps});
      s += blob(ctx, ld, R, D.legW + 9, {dir: dirL}).svg;
      sil += `<path d="${ld}" stroke-width="${f(2 * ow)}"/>`;
      if (bot.turnup) s += blob(ctx, ribbon(C, bot.leg.t1 - .1, bot.leg.t1 + .005, t => lw(t) + .9, {start: 'arc', startBulge: 2, end: 'arc', endBulge: 2.4}), ramp(mix(bot.colour, '#ffffff', .12)), D.legW + 9, {dir: dirL}).svg;
    }
    // a leg in front of the torso grows out of the seat: fade its root
    if (l.z > 30) { const fm = rootFade(ctx, hip, D.legW + 4); s = `<g mask="url(#${fm})">${s}</g>`; sil = `<g mask="url(#${fm})">${sil}</g>`; }
    const sk = (w.shoes && w.shoes.kind) || 'sneaker', sc = (w.shoes && w.shoes.colour) || '#ff6f61';
    const footL = rotv([LIGHT[0] * dir, LIGHT[1]], -ang);
    s += `<g transform="translate(${pt(foot)}) scale(${f(dir * fs * 100) / 100} ${f(fs * 100) / 100})${ang ? ` rotate(${f(ang)})` : ''}">${shoe(ctx, sk, sc, ow / fs, footL)}</g>`;
    const key = 'leg' + l.side;
    parts.push({z: robe ? l.z - 15 : l.z, svg: s, key, sil: l.cast ? sil : null, cast: !!l.cast, recv: robe || recvList.includes(key)});
  }

  // ---------- arms and gloves
  for (const A of ARMS) {
    const {a, C} = A;
    const front = A.kind === 'front';
    let s = A.tube.line + A.tube.fill + A.tube.spec, sil = A.tube.sil;
    if (A.sleeve) { s += A.sleeve.svg; sil += `<use xlink:href="#${A.sleeve.id}" stroke-width="${f(2 * ow)}"/>`; }
    const watch = a.watch ? (q => sphere(q, 5, ramp('#7ef0c4'), 2) + `<path d="M${f(q[0])} ${f(q[1] - 2.6)} L${f(q[0])} ${f(q[1])} L${f(q[0] + 2)} ${f(q[1] + 1)}" stroke="${OUT}" stroke-width="1.3" fill="none" stroke-linecap="round"/>`)(C.at(typeof a.watch === 'number' ? a.watch : .86)) : '';
    // a front arm grows out of the shoulder: fade its root (line and fill) inside the shoulder mass, so it has no end
    // (its shadow silhouette fades the same way, or the shadow would show through the faded root)
    if (front && A.join && !opts.noUnion) {
      // joined at the shoulder but in front further on: inside the body, near the joint, the torso's layer draws it.
      // The shadow silhouette is masked the same way (the hidden root would cast a ghost of itself on the chest).
      // An arm in front of the head (z > 40) is hidden inside the head's outline there too: its root, started inside the
      // body, comes out above the torso where it narrows to the neck, and would draw its line over the chin and cheek
      const paint = use(shapeId, 'fill="#000"') + (a.z > 40 && p.head ? `<circle cx="${f(p.head[0])}" cy="${f(p.head[1])}" r="${f(D.R + ow / 2)}" fill="#000"/>` : '');
      const cl = ctx.raw(i => `<clipPath id="${i}"><circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach)}"/></clipPath>`);
      const fm = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><rect x="-60" y="-60" width="${W + 120}" height="${H + 120}" fill="#fff"/><g clip-path="url(#${cl})">${paint}</g></mask>`);
      // the forearm's own copy (see above), inside the disc only: outside it the arm is drawn whole anyway. The copy's cut
      // end (a round cap with a line) is cut off square at the elbow: its lines run to the elbow and stop at the crease,
      // where the whole arm's own outline takes over, and the cap behind it is not drawn
      const fs = A.foreSleeve, fore = A.fore.line + A.fore.fill + (fs ? fs.svg : ''), foreSil = A.fore.sil + (fs ? `<use xlink:href="#${fs.id}" stroke-width="${f(2 * ow)}"/>` : '');
      const P = A.foreAt, g = C.tan(A.foreT), nn = [-g[1], g[0]], BIG = 400;
      const back = [add(P, mul(nn, BIG)), sub(P, mul(nn, BIG)), sub(sub(P, mul(nn, BIG)), mul(g, BIG)), sub(add(P, mul(nn, BIG)), mul(g, BIG))];
      const cm = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${H + 120}"><circle cx="${f(A.s[0])}" cy="${f(A.s[1])}" r="${f(A.reach)}" fill="#fff"/><path d="M${back.map(pt).join('L')}Z" fill="#000"/></mask>`);
      s = `<g mask="url(#${fm})">${s}</g><g mask="url(#${cm})">${fore}</g>`;
      sil = `<g mask="url(#${fm})">${sil}</g><g mask="url(#${cm})">${foreSil}</g>`;
    } else if (front && !A.folded) {
      // an arm that leaves the shoulder inwards, across the chest (the shoulder stretch): the fade is slid back behind
      // the joint, so only the root's round end (on the shoulder) fades and the arm itself runs on from the shoulder.
      // Centred on the joint it hid the first half of the upper arm and left a soft ghost of it on the chest
      const r = (armW(0) / 2 + e0 + ow) / .55 + 1.5, k = sm((-dot(C.tan(0), A.out) - .55) / .3);
      const fm = rootFade(ctx, sub(C.at(0), mul(C.tan(0), r * .9 * k)), r);
      s = `<g mask="url(#${fm})">${s}</g>`; sil = `<g mask="url(#${fm})">${sil}</g>`;
    } else if (front) {
      // a forearm folded flat back up the upper arm, its hand at the shoulder (the watch; skeleton.js `folded`): no fade
      // (it would take the forearm and the wrist with the root) and no union; the root is under the hand. In one drawing
      // the upper arm's sleeve lies over the forearm, so the forearm is drawn again on top from the elbow. Its round start
      // (and its sleeve's, domed) is the elbow itself: the arm turns back there
      let tE = 0, bd = 1e9;
      for (let i = 0; i <= 100; i++) { const d = len(sub(C.at(i / 100), a.e)); if (d < bd) { bd = d; tE = i / 100; } }
      const ft = profTube(ctx, C, tE, 1, t => armW(t) / 2, t => armW(t) / 2, SK, {}), fs = top && top.sleeve && sleeveT1(C) > tE + .03 ? sleeveDraw(A, tE, 'dome') : null;
      s += ft.line + ft.fill + (fs ? fs.svg : '');
    }
    s += watch;
    // a hand in a pocket: no glove; the forearm is cut at the pocket mouth (a line through h, across the forearm, turned by
    // pocket deg when pocket is a number) and the mouth is drawn over the cut
    if (a.pocket) {
      const tg = C.tan(1), ang = typeof a.pocket === 'number' ? a.pocket : 18, m = rotv([-tg[1], tg[0]], ang), BIG = 60;
      const q = [add(a.h, mul(m, BIG)), sub(a.h, mul(m, BIG))], back = mul(tg, -BIG);
      const clip = ctx.clip(ctx.def('M' + [q[0], q[1], add(q[1], back), add(q[0], back)].map(pt).join('L') + 'Z'));
      const r = (top && top.sleeve && top.sleeve.t1 > .9 ? limbR(1) : armW(1) / 2) + ow + 1.6;
      const lip = (bot && bot.colour) || (top && top.colour) || null;
      const mouth = `<path d="M${pt(add(a.h, mul(m, r)))} Q${pt(add(a.h, mul(tg, 1.4)))} ${pt(sub(a.h, mul(m, r)))}" fill="none" stroke="${OUT}" stroke-width="${f(ow * .9)}" stroke-linecap="round"/>` +
        (lip ? `<path d="M${pt(add(add(a.h, mul(m, r - 1.5)), mul(tg, 1.6)))} Q${pt(add(a.h, mul(tg, 3)))} ${pt(add(sub(a.h, mul(m, r - 1.5)), mul(tg, 1.6)))}" fill="none" stroke="${ramp(lip).core}" stroke-width="1.2" stroke-linecap="round"/>` : '');
      parts.push({z: a.z, svg: `<g clip-path="url(#${clip})">${s}</g>` + mouth, sil: `<g clip-path="url(#${clip})">${sil}</g>`, cast: a.cast === false ? false : (front || p.cast), recv: !!A.held || recvList.includes(a.side) || recvList.includes('arm' + a.side), key: 'arm' + a.side});
      continue;
    }
    if (opts.noHands) { parts.push({z: a.z, svg: s, sil, cast: a.cast === false ? false : (front || p.cast), recv: recvList.includes(a.side), key: 'arm' + a.side}); continue; }
    // glove: rotation from the forearm unless the pose says otherwise
    const {rot, flip, sc, dlt} = gloveFrame(a, C);
    let Lh = rotv(LIGHT, -rot); Lh = [Lh[0], Lh[1] * flip];
    const gl = Hands.draw(ctx, a, {L: Lh, ow: ow * HAND_LINE / sc, cuffRel: dlt * flip, split: A.g ? A.g.split : undefined, lod: opts.lod});
    const tr = `translate(${pt(a.h)}) rotate(${f(rot)}) scale(${f(sc * 100) / 100} ${f(sc * flip * (a.squash || 1) * 100) / 100})`;
    const inHand = x => `<g transform="${tr}">${x}</g>`;
    const recv = robe || !!A.held || recvList.includes(a.side) || recvList.includes('arm' + a.side);
    const cast = a.cast === false ? false : (front || p.cast || robe || !!A.g);
    if (A.g) {
      // a gripping hand: the arm stays behind what it holds, the hand lies in front of it, and the forms that went round
      // the back (thumb, fingertips) are drawn behind it
      const tz = A.g.T.a.z;
      if (gl.under) parts.push({z: tz - .3, svg: inHand(gl.under), key: 'under' + a.side});
      // what a wrap grip does to the limb: two short squeeze creases on it, either side of the hand
      let pinch = '';
      if (A.g.kind === 'arm') {
        const {c, u, n, rs} = A.g, hw = 11.6 * A.g.sc;
        for (const sgn of [-1, 1]) for (const [d, k] of [[2.2, .62], [5, .34]]) {
          const q = add(c, mul(u, sgn * (hw + d)));
          pinch += `<path d="M${pt(add(q, mul(n, rs * k)))}Q${pt(add(q, mul(u, sgn * 1.6)))} ${pt(sub(q, mul(n, rs * k)))}" fill="none" stroke="${OUT}" stroke-width="1.1" stroke-linecap="round" opacity=".42"/>`;
        }
      }
      parts.push({z: A.g.kind === 'arm' ? a.z : a.z - .2, svg: s, sil, cast, recv, key: 'arm' + a.side});
      parts.push({z: Math.max(a.z, tz + .5), svg: pinch + inHand(gl.svg), sil: inHand(gl.sil), cast: true, castOn: ['arm' + A.g.T.a.side, 'hand' + A.g.T.a.side], castOff: [1.8, 2.6], key: 'hand' + a.side});
    } else if (A.held && A.held.g.kind === 'hand') {
      // a held hand is its own part, so the holding hand's under layer can go between it and nothing else
      parts.push({z: a.z, svg: s, sil, cast, recv, key: 'arm' + a.side});
      parts.push({z: a.z + .1, svg: inHand(gl.svg), sil: inHand(gl.sil), cast, recv: true, key: 'hand' + a.side});
    } else if (a.handZ !== undefined) {
      // the hand on its own depth: an arm that passes behind the head with its hand laid on the front of it
      parts.push({z: a.z, svg: s, sil, cast, recv, key: 'arm' + a.side});
      parts.push({z: a.handZ, svg: inHand(gl.svg), sil: inHand(gl.sil), cast: a.cast !== false, castOff: [2.4, 3.2], key: 'hand' + a.side});
    } else {
      parts.push({z: a.z, svg: s + inHand(gl.svg), sil: sil + inHand(gl.sil), cast, recv, key: 'arm' + a.side});
    }
  }

  return {parts, contacts};
}
