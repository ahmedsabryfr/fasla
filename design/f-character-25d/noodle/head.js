/* The head: sphere, face (a face kit from faces/), the head top (tops/) or the outfit's hat over it, the hood behind,
   glasses and headphones. Head units: radius 14, centre 0,0, y down. Pure functions. */
import {OUT, LIGHT, GLOVE, f, pt, clamp, rotv, use, closedQ, blobParts, mix, ramp, rrect, tube, blob, sphere, Ctx} from './kit.js';
import {skinRamp} from './palette.js';
import {T, drawTop, drawTopUnderHat} from './tops/index.js';
import {flower, clothRamp} from './cloth.js';

export const HEAD_R = 25, HEAD_OW = 2.7;   // the head's radius in pose space (px) and the body's outline width

/* HATS: what an outfit wears on its head (outfit.hat = {style, colour}). A hat hides the head top unless the top has a
   hat() drawing of its own. Each hat has a fit per face (the face kit's hatFit): the big eyes and their brows need the
   beanie worn higher, and that face pops a hat up in a fright (lift). draw(ctx, k) -> {back, front}; k: {hat, yaw, L, lw,
   lift (px), fit, under(kind, hatTop) -> svg of the top tucked under it}. */
export const HATS = {
  beanie: {
    fits: {
      dots: {crown: 'M-14 -7.6 C-14.8 -23.6 14.8 -23.6 14 -7.6Z', band: 'M-15 -13 Q0 -15.6 15 -13 L15.4 -7.4 Q0 -10.2 -15.4 -7.4Z', rib: [-13, -8.6], pom: -22.4, hatTop: -19.6},
      eyes: {crown: 'M-14.6 -6 C-15.4 -23.4 15.4 -23.4 14.6 -6Z', band: 'M-15.8 -11.4 Q0 -14.2 15.8 -11.4 L15.8 -6 Q0 -8.8 -15.8 -6Z', rib: [-11.4, -6.8], pom: -22.4, hatTop: -19, lift: true},
    },
    draw(ctx, k) {
      const F = k.fit, h = k.hat, yaw = k.yaw, L = k.L, lw = k.lw;
      const R = ramp(h.colour || '#ff6f61'), RB = ramp(mix(h.colour || '#ff6f61', '#000000', .1));
      let s = blob(ctx, F.crown, R, 30, {L, ow: lw}).svg;
      s += blob(ctx, F.band, RB, 22, {L, ow: lw, inner: [-10, -5, 0, 5, 10].map(x => `<path d="M${f(x + Math.sin(yaw) * 3)} ${F.rib[0]} L${f(x + Math.sin(yaw) * 3)} ${F.rib[1]}" stroke="${RB.core}" stroke-width="1"/>`).join('')}).svg;
      s += sphere([Math.sin(yaw) * 3, F.pom], 3.8, ramp('#fff2e0'), lw, {L});
      const u = k.under('beanie', F.hatTop);
      if (!F.lift) return {front: s + u};
      const g = x => `<g transform="translate(0 ${f(-k.lift)})">${x}</g>`;
      return {front: g(s) + (u ? g(u) : '')};
    },
  },
  chef: {
    fits: {dots: {hatTop: -29}, eyes: {hatTop: -29, lift: true}},
    draw(ctx, k) {
      const F = k.fit, L = k.L, lw = k.lw, R = ramp('#fbf7f2', {over: GLOVE});
      const body = blob(ctx, 'M-7 -18.6 L7 -18.6 L7.4 -12.4 L-7.4 -12.4Z', R, 14, {L: rotv(L, -10), ow: lw}).svg +
        blob(ctx, 'M-7 -18.4 C-12 -18.6 -12.2 -25.4 -7.2 -25.2 C-6.6 -30.4 .2 -31.4 1.6 -27.4 C4.8 -30.4 10.6 -27.2 8.2 -22.8 C11.8 -21.4 10.2 -17.4 7 -18.4Z', R, 18, {L: rotv(L, -10), ow: lw}).svg;
      const u = k.under('chef', F.hatTop);
      if (!F.lift) return {front: `<g transform="rotate(10 0 -14)">${body}</g>` + u};
      return {front: `<g transform="translate(0 ${f(-k.lift)}) rotate(10 0 -14)">${body}</g>` + (u ? `<g transform="translate(0 ${f(-k.lift)})">${u}</g>` : '')};
    },
  },
  // a crocheted prayer cap: a low round cap on the crown, the forehead showing. It stays put in a fright (no lift)
  taqiyah: {
    fits: {dots: {y: 0}, eyes: {y: -1.2}},
    draw(ctx, k) {
      const R = clothRamp(k.hat.colour || '#fff2e0'), INK = '#d9cdb8', sy = Math.sin(k.yaw) * 3;
      const row = (y, w, dip, n, off) => Array.from({length: n}, (_, i) => { const a = (i + off - (n - 1) / 2) / n * 2.7 + k.yaw * .6, x = w * Math.sin(a); return Math.cos(a) < .12 ? '' : `<ellipse cx="${f(x)}" cy="${f(y - dip * (1 - Math.cos(a)) * -1)}" rx="${f(.62 * Math.max(.4, Math.cos(a)))}" ry=".62" fill="${INK}"/>`; }).join('');
      let inner = `<path d="M-13 -9.9 Q${f(sy * .3)} -13.3 13 -9.9" fill="none" stroke="${INK}" stroke-width="${k.lod ? 1.5 : .9}"/>`;
      if (!k.lod) inner += row(-13.9, 11.6, 1.5, 8, 0) + row(-16.1, 9.6, 1.1, 7, .5);
      return {front: `<g transform="translate(0 ${k.fit.y})">${blob(ctx, 'M-12.9 -7.9 C-13.7 -20.6 13.7 -20.6 12.9 -7.9 Q0 -11.6 -12.9 -7.9Z', R, 20, {L: k.L, ow: k.lw, inner}).svg}</g>`};
    },
  },
  // the isdal's hood: cloth all round the face, no hair showing. The face opening is a loop on the sphere, so it turns
  // and nods with the face; the chin's edge runs into the drape (body.js) without a line
  isdal: {
    overFace: true,   // the hood lies over the brows too, so a far brow tucks under its edge
    fits: {dots: {side: 65, up: 46, down: 58}, eyes: {side: 68, up: 61, down: 60}},
    draw(ctx, k) {
      const F = k.fit, R = clothRamp(k.hat.colour || '#fff2e0'), L = k.L, lw = k.lw, RAD = Math.PI / 180;
      const O = 'M-16.9 3 C-17.6 -11.5 -10.6 -17.4 0 -17.4 C10.6 -17.4 17.6 -11.5 16.9 3 C16.6 10.5 12 17.4 0 18 C-12 17.4 -16.6 10.5 -16.9 3Z';
      const P = Array.from({length: 28}, (_, i) => {
        const a = -i / 28 * 2 * Math.PI, lon = F.side * Math.cos(a) * RAD, lat = Math.sin(a) * (Math.sin(a) > 0 ? F.up : F.down) * RAD;
        const q = T.P3(k, [14.7 * Math.sin(lon) * Math.cos(lat), -14.7 * Math.sin(lat), 14.7 * Math.cos(lon) * Math.cos(lat)]);
        if (q[2] >= 0) return [q[0], q[1]];
        const r = Math.hypot(q[0], q[1]) || 1; return [q[0] / r * 14.7, q[1] / r * 14.7];   // gone round the rim: stay on it
      });
      const hole = closedQ(P), solid = blobParts(ctx, O, R, 30, {L, ow: lw});
      const ring = ctx.def(O + hole), clip = ctx.raw(i => `<clipPath id="${i}"><use xlink:href="#${ring}" clip-rule="evenodd"/></clipPath>`), hid = ctx.def(hole);
      const top = ctx.raw(i => `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="0" y1="10.5" x2="0" y2="14"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>`);
      const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-40" y="-40" width="80" height="80"><rect x="-40" y="-40" width="80" height="80" fill="url(#${top})"/></mask>`);
      let inn = '';
      if (k.hat.flowers && !k.lod) for (const [th, az] of [[22, 20], [38, -48], [44, 80], [62, -84], [72, 98], [96, -86], [104, 88]]) {
        const q = T.P3(k, T.surf(th, az, 16.4)); if (q[2] > -9) inn += flower([q[0], q[1]], k.hat.flowers, th, .56);
      }
      const band = use(hid, `fill="none" stroke="${R.core}" stroke-width="${f(k.lod ? 3.4 : 4.4)}"`), shade = use(hid, `fill="none" stroke="${R.mid}" stroke-width="${f(k.lod ? 2.6 : 3.6)}"`);
      const s = `<g mask="url(#${m})">${solid.line}</g><g clip-path="url(#${clip})">${solid.rim}${solid.lv.join('')}${inn}${band}${shade}</g>`;
      // one line round the face, and the cloth's turned edge beside it in its own darker tone
      return {front: s + use(hid, `fill="none" stroke="${OUT}" stroke-width="${f(lw * .72)}"`)};
    },
  },
};

const HOOD_D = 'M-18.4 7 C-20.6 -12 -10.6 -21.4 0 -21.4 C10.6 -21.4 20.6 -12 18.4 7 C17.6 13 12.4 16.6 0 16.6 C-12.4 16.6 -17.6 13 -18.4 7Z';

// everything round the sphere: o = {top: {style, colour}, hat, hood: colour | null, acc, pitch, mir}
function headPieces(ctx, FK, o, fl, yaw, L, lw, E, lod) {
  const back = [], front = [];
  const top = o.top || {style: 'bare'};
  const tq = extra => ({fl, SK: skinRamp(fl), yaw, pitch: o.pitch || 0, L, lw, mood: FK.mood(E), lod, mir: !!o.mir, hood: !!o.hood, ...extra});
  const H = o.hat && HATS[o.hat.style];
  if (H) {
    const fit = H.fits[FK.hatFit] || Object.values(H.fits)[0];
    const under = (kind, hatTop) => { const t = drawTopUnderHat(ctx, top, tq({hatTop}), kind); back.push(t.back); return t.front; };
    const r = H.draw(ctx, {hat: o.hat, yaw, pitch: o.pitch || 0, lod, L, lw, fit, lift: fit.lift ? FK.hatLift(E) : 0, under});
    if (r.back) back.push(r.back);
    front.push(r.front || '');
  } else {
    const t = drawTop(ctx, top, tq());
    back.push(t.back); front.push(t.front);
  }
  if (o.hood) back.push(blob(ctx, HOOD_D, ramp(o.hood), 36, {L, ow: lw}).svg);
  if (o.acc === 'glasses') front.push(FK.glasses(ctx, E, yaw, o.pitch || 0, lw));
  if (o.acc === 'headphones') {
    const R = ramp('#7ef0c4'), RB = ramp('#5c4152');
    front.push(tube(ctx, `M-16.4 2 C-17 -24 17 -24 16.4 2`, 3, RB, {L, ow: lw * .8}));
    for (const sx of [-1, 1]) {
      const a = sx * Math.PI / 2 + yaw, x = 15.6 * Math.sin(a), near = Math.cos(a) > -.05;
      const cw = 4 + 4 * Math.abs(Math.cos(a));
      (near ? front : back).push(blob(ctx, rrect(x - cw / 2, -5.5, cw, 12, Math.min(3, cw / 2)), R, 9, {L, ow: lw}).svg);
    }
  }
  return {back: back.join(''), front: front.join('')};
}

/* the whole head in head units -> {back (behind the body: hood, strands behind), front}.
   FK: face kit; E: prepared expression; o: {top, hat, hood, acc, mir}; q: {yaw, pitch, L, lw, lod, blink, noFace} */
export function headSvg(ctx, FK, E, o, fl, SK, q) {
  const {yaw = 0, pitch = 0, L = LIGHT, lw = HEAD_OW / (HEAD_R / 14), lod} = q;
  const hp = headPieces(ctx, FK, {...o, pitch}, fl, yaw, L, lw, E, lod);
  const F = q.noFace ? {under: '', over: '', marks: ''} : FK.draw(ctx, E, {fl, SK, yaw, pitch, lod, blink: q.blink || 0, glasses: o.acc === 'glasses', hatted: !!(o.hat && HATS[o.hat.style]), lash: !!o.lash});
  let s = sphere([0, 0], 14, SK, lw, {L});
  s += `<ellipse cx="${f(-5 + L[0] * 2)}" cy="${f(-7.6 + L[1] * 1.5)}" rx="3.6" ry="1.8" transform="rotate(-32 -5 -7.6)" fill="${SK.spec}" opacity=".9"/>`;
  s += o.hat && HATS[o.hat.style] && HATS[o.hat.style].overFace ? F.under + F.over + hp.front : F.under + hp.front + F.over;
  const sq = FK.squash(E);
  if (sq) s = `<g transform="${sq}">${s}</g>`;
  return {back: hp.back, front: s + F.marks};
}
