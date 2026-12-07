// The antenna: one long strand of cooked spaghetti standing up out of the crown, an anime "ahoge" made of noodle.
// Thin, with a soft S-wave along its length and a tip that flops over gently with a round end, like a wet noodle
// (not a stalk: it is rooted off-centre and leans, so the head does not turn into a pumpkin). The most expressive
// of the head tops: a wavy arc at rest, tall and springy when happy, straight up with a tremble in a panic, draped
// over the side of the head when slumped, folded over and drooping when sleepy.
// The strand is a 3D curve rooted on the crown (projected with the head's turn and nod); it is cut square where it
// leaves the scalp, so it grows out of the head's outline.
module.exports = T => {
  const {f, pt, clamp, lerp} = T;

  // ---------------------------------------------------------------- key shapes (offsets from the root, head units)
  // x screen right (his left), y down, z towards the viewer. The root sits just under the scalp at the crown.
  const L3 = (a, b, t) => a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * t));
  const K = {
    flop:   [[0, 0, 0], [.4, -1.8, 0], [2, -3, -.2], [4.4, -3.1, -.4], [6.9, -2.3, -.6], [9.2, -.7, -.8], [11.2, 1.4, -.9], [12.9, 3.8, -1], [14.1, 6.4, -1], [14.8, 9.2, -.9]],
    norm:   [[0, 0, 0], [.1, -2.6, 0], [1.5, -4.8, 0], [3.9, -5.8, -.1], [6.5, -5.4, -.3], [9.1, -3.8, -.5], [11.3, -1.6, -.7], [12.9, 1.2, -.8], [13.9, 4.1, -.8], [14.6, 6.8, -.7]],
    perky:  [[0, 0, 0], [-.2, -3.2, 0], [.8, -6.4, 0], [2.8, -8.4, -.1], [5.4, -9, -.3], [8, -8, -.5], [10.2, -6, -.7], [11.8, -3.6, -.8], [13.3, -1.9, -.8], [15, -1.6, -.7]],
    sprung: [[0, 0, 0], [.22, -1.7, 0], [-.22, -3.4, 0], [.22, -5.1, 0], [-.22, -6.8, 0], [.22, -8.5, 0], [-.22, -10.2, 0], [.2, -11.9, .1], [-.1, -13.4, .3], [.2, -14.6, .6]],
  };
  // cooked spaghetti is never a clean arc (a clean arc reads as a handle): a soft wave across the strand
  const wave = (P, amp) => P.map((q, i) => {
    if (i === 0 || i === P.length - 1) return q;
    const a = P[i - 1], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const u = amp * Math.sin(i * 2.1) * Math.min(1, i / 3);
    return [q[0] - dy / l * u, q[1] + dx / l * u, q[2]];
  });
  for (const key of ['flop', 'norm', 'perky']) K[key] = wave(K[key], .75);
  K.loop = L3(K.norm, K.flop, .6);
  K.proud = L3(K.norm, K.perky, .55);
  K.tight = L3(K.perky, K.sprung, .35);
  // perk is read along a line of stops (so slumped and sleepy can differ), then fright and effort pull on top
  const STOPS = [[-1, 'flop'], [-.62, 'loop'], [0, 'norm'], [.5, 'proud'], [1, 'perky']];
  function shape(mood, keys = K) {
    const m = mood || {}, p = clamp(m.perk || 0, -1, 1), fr = clamp(m.fright || 0), tk = clamp(m.tight || 0);
    let r = keys[STOPS[0][1]];
    for (let i = 1; i < STOPS.length; i++) {
      const [a, ka] = STOPS[i - 1], [b, kb] = STOPS[i];
      if (p <= b) { r = L3(keys[ka], keys[kb], clamp((p - a) / (b - a))); break; }
    }
    r = L3(r, keys.tight, tk * (1 - fr));
    return L3(r, keys.sprung, fr);
  }

  // ---------------------------------------------------------------- one noodle strand, rooted on the head
  // root: the crown point (th, az); offs: offsets from just under the scalp. Draws the shaded tube, cut square where
  // it leaves the scalp (so it grows out of the head); the tip keeps the tube's round end (o.cut: square, cut face).
  function strand(ctx, k, th, az, offs, w, o = {}) {
    const R = o.R || k.R, lw = k.lw;
    const base = T.surf(th, az, 12.6);
    const P3 = offs.map(q => T.add3(base, q));
    const P = P3.map(q => { const v = T.P3(k, q); return [v[0], v[1]]; });
    const C = T.curve(P);
    // tip: a square cut; its plane faces along the strand's last tangent
    const tip = P[P.length - 1], tg = C.tan(1), nn = [-tg[1], tg[0]];
    const t3 = T.P3(k, T.add3([0, 0, 0], P3[P3.length - 1].map((v, i) => v - P3[P3.length - 2][i])));
    const l3 = Math.hypot(...t3) || 1, face = clamp(Math.abs(t3[2]) / l3 * 1.1, .34, .9);
    const hw = w / 2 + lw + .8;
    const q = (a, b) => [tip[0] + tg[0] * a + nn[0] * b, tip[1] + tg[1] * a + nn[1] * b];
    const cutBox = `M${pt(q(0, -hw))}L${pt(q(w * 1.6, -hw))}L${pt(q(w * 1.6, hw))}L${pt(q(0, hw))}Z`;
    // root: cut square where it leaves the scalp, so it grows out of the head (out of the outline at the crown)
    const sp = T.P3(k, T.surf(th, az, 14)), s0 = [sp[0], sp[1]], g0 = C.tan(0), n0 = [-g0[1], g0[0]];
    const r = (a, b) => [s0[0] + g0[0] * a + n0[0] * b, s0[1] + g0[1] * a + n0[1] * b];
    const rootBox = `M${pt(r(0, -hw))}L${pt(r(0, hw))}L${pt(r(-w * 2, hw))}L${pt(r(-w * 2, -hw))}Z`;
    const cut = ctx.raw(i => `<clipPath id="${i}"><path clip-rule="evenodd" d="M-60 -70H60V60H-60Z ${o.cut ? cutBox + ' ' : ''}${rootBox}"/></clipPath>`);
    let s = `<g clip-path="url(#${cut})">${T.tube(ctx, C.d, w, R, {L: k.L, ow: lw, spec: k.lod ? undefined : C.part(.1, .82, 18)})}</g>`;
    // the cut face: a flat round end, a touch paler than the skin of the noodle, seen at a slant
    const ang = Math.atan2(tg[1], tg[0]) * 180 / Math.PI, ry = w / 2 + lw * .5, rx = Math.max(.55, ry * face);
    const fc = T.mix(R.light, '#fff2e0', .35);
    if (!o.cut) return s;
    s += `<g transform="translate(${pt(tip)}) rotate(${f(ang)})">`;
    s += `<ellipse rx="${f(rx)}" ry="${f(ry)}" fill="${fc}" stroke="${T.OUT}" stroke-width="${f(lw)}"/>`;
    if (!k.lod) s += `<ellipse cx="${f(rx * .18)}" cy="${f(ry * .12)}" rx="${f(rx * .5)}" ry="${f(ry * .55)}" fill="${R.base}" opacity=".55"/>`;
    s += '</g>';
    return s;
  }

  const W = k => k.lod ? 3.4 : 2.4;
  // the root: off the very top, forward and to his right, so it leans over the head instead of standing as a stem
  const TH = 14, AZ = -30;

  return {
    key: 'antenna', name: 'The antenna', line: 'One long strand of cooked spaghetti standing up from the crown, wavy, its end flopping over.',
    draw(ctx, k) {
      return {front: strand(ctx, k, TH, AZ, shape(k.mood), W(k))};
    },
    // poking out through the top of the beanie, beside the pompom: the strand will not stay down
    hat(ctx, k, kind) {
      if (kind !== 'beanie') return null;
      const m = k.mood || {}, p = clamp(m.perk || 0, -1, 1), fr = clamp(m.fright || 0);
      // a short stub through the knit at about 1 o'clock, leaning out; up when perky / scared, bent when wilted
      const keys = {
        flop: [[0, 0, 0], [1.4, -1.6, 0], [3.2, -2.2, 0], [5, -1.6, 0], [6.2, -.2, 0]],
        norm: [[0, 0, 0], [1.4, -2, 0], [2, -3.8, 0], [3.4, -5.4, 0], [5.2, -5.4, 0]],
        perky: [[0, 0, 0], [1, -2.2, 0], [1.4, -4.4, 0], [2.6, -6.4, 0], [4.4, -6.8, 0]],
        sprung: [[0, 0, 0], [.6, -1.6, 0], [.9, -3.2, 0], [1.4, -4.8, 0], [1.6, -6.2, 0]],
      };
      let sh = p < 0 ? L3(keys.norm, keys.flop, -p) : L3(keys.norm, keys.perky, p);
      sh = L3(sh, keys.sprung, fr);
      const yaw = k.yaw || 0, ax = 7.4 + Math.sin(yaw) * 3;
      const P = sh.map(q => [ax + q[0], -17.4 + q[1]]);
      const w = W(k), C = T.curve(P);
      let s = T.tube(ctx, C.d, w, k.R, {L: k.L, ow: k.lw});
      // the hole in the knit it comes through: a dark slot
      const h0 = P[0];
      s = `<ellipse cx="${f(h0[0] + .2)}" cy="${f(h0[1] + .5)}" rx="${f(w * .7)}" ry="${f(w * .32)}" transform="rotate(28 ${pt(h0)})" fill="${T.OUT}" opacity=".55"/>` + s;
      return {front: s};
    },
    // hood up: the hood presses it down into a lower, flatter arc that stays inside the hood
    hood(ctx, k) {
      const sh = shape(k.mood), top = Math.min(...sh.map(q => q[1])), lim = -6.2;
      const sc = top < lim ? lim / top : 1;
      const pressed = sh.map(q => [q[0] * (1 + (1 - sc) * .5), q[1] * sc, q[2]]);
      return {front: strand(ctx, k, TH, AZ, pressed, W(k))};
    },
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), fr = k.mood.fright > .5, x = -3;
      const d = fr ? `M${x} -12 L${x} -19.4`
        : p < -.3 ? `M${x} -12 Q${x + 1} -17.6 ${x + 6} -16.8 Q${x + 10} -16 ${x + 11.4} -11.4`
        : p > .6 ? `M${x} -12 Q${x - 1} -17 ${x + .6} -18.4 Q${x + 2} -19.6 ${x + 5.6} -18.6`
        : `M${x} -12 Q${x - 1} -16.4 ${x + .8} -17.8 Q${x + 2.6} -19.4 ${x + 6} -18.2 Q${x + 7.6} -17.4 ${x + 7.8} -15.8`;
      return {back: T.stroke2(d, 3.5, k.SK.base, k.lw)};
    },
  };
};
