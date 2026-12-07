// The strands: a little mop of freshly cooked spaghetti. Four loose strands of different lengths flop from the crown
// (one over each side, a short one on top, one behind for volume); they splay up when he is happy, hang limp along
// the head when slumped and all stand straight up in a panic. Each is a 3D curve rooted on the scalp (so the mop
// turns and nods with the head), cut square at the tip with the flat cut face showing. They stay clear of the eyes
// and brows: the side strands fall outside the face, the top one stays above the brow line.
module.exports = T => {
  const {f, pt, clamp} = T;

  // ---------------------------------------------------------------- the strands: root (th, az) and key shapes
  // offsets from the root (just under the scalp), x right (his left), y down, z towards the viewer
  const S = [
    {id: 'back', th: 20, az: 190, back: true, keys: {
      norm:   [[0, 0, 0], [.6, -3, -.3], [2.4, -5.4, -.6], [5, -6.2, -.9], [7.6, -5.2, -1.2], [9.4, -3, -1.4], [10.4, -.2, -1.5]],
      perky:  [[0, 0, 0], [.5, -3.6, -.3], [2.2, -6.2, -.6], [4.8, -7.2, -.9], [7.4, -6.4, -1.2], [9.2, -4.6, -1.4], [10.6, -4, -1.5]],
      droop:  [[0, 0, 0], [1, -2, -.3], [3, -2.8, -.6], [5.4, -2.4, -.9], [7.4, -.8, -1.2], [8.8, 1.6, -1.4], [9.6, 4.4, -1.5]],
      sprung: [[0.0, 0.0, -0.0], [0.23, -2.33, -0.1], [0.47, -4.67, -0.2], [0.7, -7.0, -0.3], [0.93, -9.33, -0.4], [1.17, -11.67, -0.5], [1.4, -14.0, -0.6]],
    }},
    {id: 'left', th: 22, az: -55, keys: {
      norm:   [[0, 0, 0], [-2.1, -3.7, 0], [-5.7, -3.9, -.3], [-8.7, -1.3, -.7], [-10.7, 2.7, -1.1], [-11.7, 7.1, -1.5], [-11.3, 11.1, -1.7]],
      perky:  [[0, 0, 0], [-1.8, -4.4, 0], [-5.2, -5, -.3], [-8.4, -3, -.7], [-10.2, .4, -1.1], [-11.4, 3, -1.4], [-12.9, 3.2, -1.6]],
      droop:  [[0, 0, 0], [-2.6, -2.2, 0], [-5.9, 0, -.3], [-8.6, 2.9, -.7], [-10.5, 6.5, -1.1], [-11.3, 10.4, -1.5], [-11.3, 14.3, -1.7]],
      sprung: [[-0.0, 0.0, 0.0], [-0.52, -2.33, 0.0], [-1.03, -4.67, 0.0], [-1.55, -7.0, 0.0], [-2.07, -9.33, 0.0], [-2.58, -11.67, 0.0], [-3.1, -14.0, 0.0]],
    }},
    {id: 'right', th: 18, az: 50, keys: {
      norm:   [[0, 0, 0], [2, -3.6, 0], [5.6, -4.2, -.3], [8.8, -2.2, -.7], [11, 1, -1.1], [12.6, 4, -1.4], [14, 5.2, -1.5]],
      perky:  [[0, 0, 0], [1.8, -4.4, 0], [5.2, -5, -.3], [8.2, -3, -.7], [10.2, -.2, -1.1], [11.4, 2, -1.4], [12.8, 1.9, -1.5]],
      droop:  [[0, 0, 0], [2.7, -2.2, 0], [6.4, -.1, -.3], [9.4, 3, -.7], [11.4, 6.8, -1.1], [12.1, 9.6, -1.4], [12.3, 11.8, -1.5]],
      sprung: [[0.0, -0.0, 0.0], [0.5, -2.27, 0.0], [1.0, -4.53, 0.0], [1.5, -6.8, 0.0], [2.0, -9.07, 0.0], [2.5, -11.33, 0.0], [3.0, -13.6, 0.0]],
    }},
    {id: 'top', th: 5, az: 10, keys: {
      norm:   [[0, 0, 0], [.4, -3, 0], [-.6, -5.6, .3], [-2.6, -6.6, .7], [-4.6, -6, 1.2], [-5.6, -4.4, 1.8], [-5.6, -2.8, 2.4]],
      perky:  [[0, 0, 0], [.2, -3.6, 0], [-.6, -7, .3], [-2.4, -8.8, .7], [-4.6, -8.8, 1.2], [-6, -7.6, 1.8], [-6.6, -6, 2.4]],
      droop:  [[0, 0, 0], [-.6, -2, .6], [-2.4, -2.8, 1.4], [-4.4, -2.4, 2.4], [-5.8, -1.2, 3.4], [-6.4, .2, 4.2], [-6.6, 1.4, 4.8]],
      sprung: [[0.0, -0.0, 0.0], [0.05, -2.43, 0.07], [0.1, -4.87, 0.13], [0.15, -7.3, 0.2], [0.2, -9.73, 0.27], [0.25, -12.17, 0.33], [0.3, -14.6, 0.4]],
    }},
  ];

  // ---------------------------------------------------------------- one noodle strand, rooted on the head
  // (as in antenna.js) the shaded tube, cut square where it leaves the scalp and at its tip, where the cut face shows
  function strand(ctx, k, th, az, offs, w, o = {}) {
    const R = o.R || k.R, lw = k.lw;
    const base = T.surf(th, az, 12.6);
    const P3 = offs.map(q => T.add3(base, q));
    const Q = P3.map(q => T.P3(k, q)), P = Q.map(v => [v[0], v[1]]);
    const C = T.curve(P);
    const tip = P[P.length - 1], tg = C.tan(1), nn = [-tg[1], tg[0]];
    const d3 = P3[P3.length - 1].map((v, i) => v - P3[P3.length - 2][i]), t3 = T.P3(k, d3);
    const face = clamp(Math.abs(t3[2]) / (Math.hypot(...t3) || 1) * 1.1, .34, .9);
    const hw = w / 2 + lw + .8;
    const q = (a, b) => [tip[0] + tg[0] * a + nn[0] * b, tip[1] + tg[1] * a + nn[1] * b];
    const cutBox = `M${pt(q(0, -hw))}L${pt(q(w * 1.6, -hw))}L${pt(q(w * 1.6, hw))}L${pt(q(0, hw))}Z`;
    const sp = T.P3(k, T.surf(th, az, 14)), s0 = [sp[0], sp[1]], g0 = C.tan(0), n0 = [-g0[1], g0[0]];
    const r = (a, b) => [s0[0] + g0[0] * a + n0[0] * b, s0[1] + g0[1] * a + n0[1] * b];
    const rootBox = `M${pt(r(0, -hw))}L${pt(r(0, hw))}L${pt(r(-w * 2, hw))}L${pt(r(-w * 2, -hw))}Z`;
    const cut = ctx.raw(i => `<clipPath id="${i}"><path clip-rule="evenodd" d="M-60 -70H60V60H-60Z ${o.cut ? cutBox + ' ' : ''}${rootBox}"/></clipPath>`);
    let s = `<g clip-path="url(#${cut})">${T.tube(ctx, C.d, w, R, {L: k.L, ow: lw, spec: k.lod ? undefined : C.part(.15, .75, 12)})}</g>`;
    const ang = Math.atan2(tg[1], tg[0]) * 180 / Math.PI, ry = w / 2 + lw * .5, rx = Math.max(.5, ry * face);
    if (o.cut) s += `<g transform="translate(${pt(tip)}) rotate(${f(ang)})"><ellipse rx="${f(rx)}" ry="${f(ry)}" fill="${T.mix(R.light, '#fff2e0', .35)}" stroke="${T.OUT}" stroke-width="${f(lw)}"/>`;
    if (o.cut && !k.lod) s += `<ellipse cx="${f(rx * .18)}" cy="${f(ry * .12)}" rx="${f(rx * .5)}" ry="${f(ry * .55)}" fill="${R.base}" opacity=".55"/>`;
    if (o.cut) s += '</g>';
    // mean depth, to put a strand that has swung round the back behind the head
    return {svg: s, z: Q.reduce((a, v) => a + v[2], 0) / Q.length};
  }

  const W = k => k.lod ? 3.2 : 2.4;
  function drawAll(ctx, k, squeeze) {
    const back = [], front = [];
    for (const st of S) {
      let offs = T.moodShape(st.keys, k.mood);
      if (squeeze) offs = squeeze(offs);
      const r = strand(ctx, k, st.th, st.az, offs, W(k) * (st.back ? .95 : 1), {R: st.back ? {...k.R, base: k.R.mid, light: k.R.base} : k.R});
      (st.back || r.z < -1.5 ? back : front).push(r.svg);
    }
    return {back: back.join(''), front: front.join('')};
  }

  return {
    key: 'strands', name: 'The strands', line: 'A little mop of freshly cooked spaghetti: four loose strands flopping from the crown.',
    draw(ctx, k) { return drawAll(ctx, k); },
    // hood up: the hood presses the mop down, flatter and inside the hood's opening
    hood(ctx, k) {
      return drawAll(ctx, k, offs => {
        const top = Math.min(...offs.map(q => q[1])), lim = -6.4, sc = top < lim ? lim / top : 1;
        return offs.map(q => [q[0], q[1] < 0 ? q[1] * sc : q[1], q[2]]);
      });
    },
    // hats: tucked away underneath (beanie and chef hat both cover the crown)
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), up = k.mood.fright > .5;
      const ds = up ? ['M-3.4 -12 L-4.6 -17.6', 'M3.4 -12 L4.6 -17.6', 'M0 -12 L0 -17.8']
        : p < -.3 ? ['M-1 -13 Q-14 -17.4 -16.4 -5', 'M1 -13 Q14 -17.4 16.4 -5']
        : p > .6 ? ['M-1 -13 Q-9 -21 -15.8 -15', 'M1 -13 Q9 -21 15.8 -15', 'M0 -13 Q0 -19 -3.6 -17.8']
        : ['M-1 -13 Q-11 -20.6 -16.2 -10.4', 'M1 -13 Q11 -20.6 16.2 -10.4', 'M0 -13 Q0 -18 -4 -17.4'];
      return {back: ds.map(d => T.stroke2(d, 3.4, k.SK.base, k.lw)).join('')};
    },
  };
};
