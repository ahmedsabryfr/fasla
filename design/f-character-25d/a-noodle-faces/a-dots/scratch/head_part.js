// ============================================================ the head: sphere, face, hair / hat / accessory, marks
// Shared by render() (in pose space) and renderHead() (head units). Squash scales the sphere and the face about the chin.
function headSvg(ctx, E, o, fl, h) {
  const SK = h.SK || skinRamp(fl), L = h.L || LIGHT, lw = h.lw;
  const hp = headPieces(ctx, {hair: o.hair, hood: h.hood || null, acc: h.acc}, fl, h.yaw, L, lw, E);
  const F = faceSvg(E, fl, h.yaw, h.pitch || 0, {lod: h.lod, blink: h.blink || 0, SK, glasses: h.acc === 'glasses'});
  let s = sphere([0, 0], 14, SK, lw, {L});
  s += `<ellipse cx="${f(-5 + L[0] * 2)}" cy="${f(-7.6 + L[1] * 1.5)}" rx="3.6" ry="1.8" transform="rotate(-32 -5 -7.6)" fill="${SK.spec}" opacity=".9"/>`;
  s += F.under + hp.front + F.over;
  const sq = clamp(E.squash, -.25, .25), ky = 1 - sq;
  if (Math.abs(sq) > .004) s = `<g transform="matrix(${f((1 + sq) * 1000) / 1000} 0 0 ${f(ky * 1000) / 1000} 0 ${f(12 * (1 - ky))})">${s}</g>`;
  return {back: hp.back, front: s + F.marks};
}
// head only, for the sheet and for review: viewBox -28 -34 56 60, head centre 0,0, radius 14
function renderHead(expr, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn || OUTFITS.desk;
  const fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  const ctx = Ctx(opts.idp || ('h' + (SERIAL++).toString(36) + '_'), DIM.ow);
  const E = faceOf(expr, !!opts.mirrored, opts.look);
  const tilt = opts.tilt || 0, Lh = rotv(LIGHT, -tilt), lw = DIM.ow / (DIM.R / 14);
  const top = o.top && TOPS[o.top.style] ? {...TOPS[o.top.style], ...o.top} : null;
  const hd = headSvg(ctx, E, o, fl, {yaw: (opts.turn || 0) * .75, pitch: opts.pitch || 0, L: Lh, lw, acc: opts.acc || o.acc, hood: top && top.hood ? top.colour : null, lod: opts.lod, blink: opts.blink === true ? 1 : +opts.blink || 0, SK});
  const g = tilt ? `<g transform="rotate(${f(tilt)})">${hd.back}${hd.front}</g>` : hd.back + hd.front;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="-28 -34 56 60"><defs>${ctx.defs.join('')}</defs>${g}</svg>`;
}

// ============================================================ the tray icon: its own drawing, 24 x 24
// One big head, flat two-tone skin, a thick line, a fat curl or the headphones. The face uses lod 'tray': bigger eyes,
// lines of 2.2 units or more (1.5 px at 24), one highlight. The expression is the whole message.
// Keys are the states of quip in core/copy.js.
const TRAY = {
  fresh:   {expr: 'fresh'},
  lean:    {expr: {expr: 'bored', gaze: [-8, 0]}, tilt: 12},
  slump:   {expr: 'slump', tilt: 26, dx: .8, dy: 1.4},
  headsUp: {expr: {expr: 'nudge', ba: [2, 14], by: [-6.2, -8.2], gaze: [10, -3], smile: .6, mo: 0, mw: 1.6, tilt: .5}},
  due:     {expr: 'surprised'},
  late:    {expr: 'panic'},
  held:    {expr: 'shush', phones: true},
  snoozed: {expr: 'sulk'},
  brk:     {expr: 'celebrate'},
  away:    {expr: 'proud'},
  paused:  {expr: 'sleepy', phones: true, tilt: -10},
};
function renderTray(state, outfitIn, opts = {}) {
  const o = typeof outfitIn === 'string' ? OUTFITS[outfitIn] : outfitIn, fl = FLAV[o.skin] || FLAV.egg, SK = skinRamp(fl);
  const S = TRAY[state];
  if (!S) throw new Error('no tray state ' + state);
  const E = exprOf(S.expr), s = 9.9 / 14, lw = 1.5 / s;
  // head: line, shade, body, one light
  let h = `<circle r="${f(14 + lw)}" fill="${OUT}"/><circle r="14" fill="${SK.core}"/><circle cx="-1.8" cy="-2.2" r="11.8" fill="${SK.base}"/><ellipse cx="-5.6" cy="-7.8" rx="3.4" ry="2" transform="rotate(-32 -5.6 -7.8)" fill="${SK.spec}"/>`;
  const F = faceSvg(E, fl, 0, 0, {lod: 'tray', SK});
  h += F.under + F.over;
  const sq = clamp(E.squash, -.2, .2) * .6;
  if (Math.abs(sq) > .004) h = `<g transform="matrix(${f((1 + sq) * 1000) / 1000} 0 0 ${f((1 - sq) * 1000) / 1000} 0 ${f(12 * sq)})">${h}</g>`;
  if (S.phones) h += `<path d="M-15.6 2 C-16 -23 16 -23 15.6 2" fill="none" stroke="${OUT}" stroke-width="5"/><path d="M-15.6 2 C-16 -23 16 -23 15.6 2" fill="none" stroke="#7a5a6c" stroke-width="2"/><rect x="-20.6" y="-5" width="7.6" height="11" rx="3.4" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.2"/><rect x="13" y="-5" width="7.6" height="11" rx="3.4" fill="#7ef0c4" stroke="${OUT}" stroke-width="2.2"/>`;
  else if (o.hair && o.hair.style === 'curl') {
    // the curl: one fat hook, its pose from the expression (perky, wilted, sprung)
    const d = curlPath(-1.5, E);
    h = `<path d="${d}" fill="none" stroke="${OUT}" stroke-width="${f(3.6 + 2 * lw)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${SK.base}" stroke-width="3.6" stroke-linecap="round"/>` + h;
  }
  h += F.marks;
  const dy = S.phones ? 1 : 2.4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g transform="translate(${f(12 + (S.dx || 0))} ${f(11.6 + dy + (S.dy || 0))}) rotate(${S.tilt || 0}) scale(${f(s * 1000) / 1000})">${h}</g></svg>`;
}

