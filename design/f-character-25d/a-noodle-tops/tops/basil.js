// A basil sprig on the crown: a short stem, a pair of big opposite leaves and a small bud leaf on top (the way a
// basil tip grows). Glossy, cupped leaves: a lit half and a shaded half either side of the midrib, side veins, a shine.
// Mood: the leaves lift and spread when happy, hang down when slumped, stand bolt upright in a panic, wilt when sleepy.
// Under a beanie it pokes out of the knit beside the pompom; with the chef hat it is a garnish tucked in the band.
module.exports = T => {
  const {f, pt, clamp} = T;
  const LEAF = '#45a64a', STEM = '#62ad48';
  const RL = T.ramp(LEAF), RS = T.ramp(STEM);
  const RAD = Math.PI / 180;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, s) => [a[0] * s, a[1] * s];
  const len = a => Math.hypot(a[0], a[1]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const tail = Q => { let s = ''; for (let i = 1; i < Q.length - 1; i++) s += 'Q' + pt(Q[i]) + ' ' + pt([(Q[i][0] + Q[i + 1][0]) / 2, (Q[i][1] + Q[i + 1][1]) / 2]); return s + 'L' + pt(Q[Q.length - 1]); };

  // key shapes: [stem length, stem lean (x), left leaf angle from up (deg), right leaf angle, leaf curl (+ tips up),
  //              bud angle, leaf size, bud length, leaf spread round the stem (deg, towards / away from the viewer)]
  const KEYS = {
    norm:   [7.4, .6, -70, 66, .9, 38, 1, 5.2, 26],
    perky:  [8.4, 0, -60, 58, 2.0, 46, 1.06, 5.6, 22],
    droop:  [5.6, 5.2, -128, 116, -1.6, 90, .96, 4.6, 34],
    sprung: [10.4, 0, -18, 16, .2, 14, 1, 5.6, 10],
  };

  // one leaf in screen space from base B to tip Tp; c = bend of the midrib (+ = towards screen up); hw = half width
  function leaf(ctx, k, B, Tp, c, hw, o = {}) {
    const ax = sub(Tp, B), L0 = len(ax), u = nrm(ax);
    let n = [-u[1], u[0]]; if (n[1] > 0 || (n[1] === 0 && n[0] < 0)) n = mul(n, -1);   // n points up the screen
    const C = add(add(B, mul(ax, .5)), mul(n, c));
    const M = t => { const v = 1 - t; return [v * v * B[0] + 2 * v * t * C[0] + t * t * Tp[0], v * v * B[1] + 2 * v * t * C[1] + t * t * Tp[1]]; };
    const Tg = t => nrm([2 * (1 - t) * (C[0] - B[0]) + 2 * t * (Tp[0] - C[0]), 2 * (1 - t) * (C[1] - B[1]) + 2 * t * (Tp[1] - C[1])]);
    // basil: ovate, widest a third of the way up, a pointed tip, a narrow base
    const prof = t => Math.max(.28, Math.pow(t, .5) * Math.pow(1 - t, .8) / .54);
    const N = 12, Lp = [], Rp = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = M(t), g = Tg(t), nn = [-g[1], g[0]], w = i === N ? 0 : hw * prof(t);
      Lp.push(add(p, mul(nn, w))); Rp.push(sub(p, mul(nn, w)));
    }
    const d = 'M' + pt(Lp[0]) + tail(Lp) + tail(Rp.slice().reverse()) + 'Z';
    const small = k.lod === 'small';
    // which half faces away from the light
    const g5 = Tg(.4), nn5 = [-g5[1], g5[0]], darkL = (nn5[0] * k.L[0] + nn5[1] * k.L[1]) < 0;
    const Dk = darkL ? Lp : Rp, Lt = darkL ? Rp : Lp, sgn = darkL ? 1 : -1;
    const mid = Array.from({length: N + 1}, (_, i) => M(i / N));
    let inner = `<path d="M${pt(mid[0])}${tail(mid)}${tail(Dk.slice().reverse())}Z" fill="${RL.core}" opacity=".38"/>`;
    // the cup: the lit half bulges, so a band of light runs along its middle
    const bul = Array.from({length: N - 1}, (_, i) => { const t = (i + 1) / N, p = M(t), g = Tg(t), nn = [-g[1], g[0]]; return add(p, mul(nn, -sgn * hw * prof(t) * .5)); });
    inner += `<path d="M${pt(mid[1])}${tail(bul)}" fill="none" stroke="${RL.light}" stroke-width="${f(hw * .7)}" stroke-linecap="round" opacity=".55"/>`;
    if (!small) {
      // side veins, swept towards the tip
      for (const t of [.26, .46, .64]) {
        const p = M(t), g = Tg(t), nn = [-g[1], g[0]], w = hw * prof(t) * .72;
        for (const s of [1, -1]) {
          const e = add(add(p, mul(nn, s * w)), mul(g, w * .7));
          inner += `<path d="M${pt(p)} Q${pt(add(p, mul(nn, s * w * .6)))} ${pt(e)}" fill="none" stroke="${RL.core}" stroke-width=".32" stroke-linecap="round" opacity=".55"/>`;
        }
      }
    }
    // midrib
    inner += `<path d="M${pt(mid[0])}${tail(mid.slice(0, N - 1))}" fill="none" stroke="${RL.core}" stroke-width="${small ? .6 : .42}" stroke-linecap="round" opacity=".8"/>`;
    // the shine on the cupped, lit half
    if (L0 > 3) {
      const sh = [.2, .32, .44, .56].map(t => { const p = M(t), g = Tg(t), nn = [-g[1], g[0]]; return add(p, mul(nn, -sgn * hw * prof(t) * .5)); });
      inner += `<path d="M${pt(sh[0])}${tail(sh)}" fill="none" stroke="${RL.spec}" stroke-width="${small ? .7 : .55}" stroke-linecap="round" opacity=".85"/>`;
    }
    return T.blob(ctx, d, RL, o.wc || hw * 1.6, {L: k.L, ow: k.lw, inner}).svg;
  }

  // the whole sprig. root3: 3D head-space root; up3: unit "up" for the stem (3D); sc: scale; tilt (deg, screen) for hats
  function sprig(ctx, k, root3, sc, o = {}) {
    const K = T.moodShape(KEYS, k.mood);
    let [sl, lean, aL, aR, cu, bud, ls, bl, spread] = K;
    const small = k.lod === 'small';
    sl *= sc; lean = (lean + (o.lean || 0)) * sc; const lsz = ls * sc * (small ? 1.12 : 1);
    // the stem: a quadratic from the root to the tip node; the big pair sits 40% up it, the small pair at the tip
    const top3 = [root3[0] + lean, root3[1] - sl, root3[2]];
    const c3 = [root3[0] + lean * .1, root3[1] - sl * .6, root3[2]];
    const Q = t => { const v = 1 - t; return [0, 1, 2].map(i => v * v * root3[i] + 2 * v * t * c3[i] + t * t * top3[i]); };
    const low3 = Q(.42);
    const P = p => T.P3(k, p);
    const dir = (a, s) => [Math.sin(a * RAD) * Math.cos(s * RAD), -Math.cos(a * RAD), Math.sin(Math.abs(a) * RAD) * Math.sin(s * RAD) * Math.sign(a)];
    const mk = (n3, a, s, l, hw, curl) => {
      const D = dir(a, s), at = t => [n3[0] + D[0] * t, n3[1] + D[1] * t, n3[2] + D[2] * t];
      const B = P(at(.7 * sc)), Tp = P(at(l));
      return {z: Tp[2], svg: leaf(ctx, k, [B[0], B[1]], [Tp[0], Tp[1]], curl * lsz, hw)};
    };
    const LL = 8.2 * lsz, HW = 3.4 * lsz, lean_a = Math.atan2(lean, sl) / RAD;
    const lfL = mk(low3, aL + lean_a * .5, spread, LL, HW, cu), lfR = mk(low3, aR + lean_a * .5, spread, LL, HW, cu);
    // the top: a small pair turned a quarter round from the big pair (basil pairs alternate), and a bud
    const bs = bl * sc * (small ? 1.1 : 1), bw = 2.2 * lsz, ta = lean_a * 1.3;
    const b1 = mk(top3, -bud + ta, spread + 60, bs, bw, cu * .5), b2 = mk(top3, bud + ta, spread - 60, bs * .94, bw * .95, cu * .5);
    const bd = small ? null : mk(top3, ta * 1.1, 0, bs * .62, bw * .7, 0);
    const [far, near] = lfL.z < lfR.z ? [lfL, lfR] : [lfR, lfL];
    const [bf, bn] = b1.z < b2.z ? [b1, b2] : [b2, b1];
    const r2 = P(root3), m2 = P(c3), n2 = P(top3);
    const stem = T.tube(ctx, `M${pt(r2)} Q${pt(m2)} ${pt(n2)}`, (small ? 2.1 : 1.45) * Math.max(.8, sc), RS, {L: k.L, ow: k.lw});
    return far.svg + stem + (bd ? bd.svg : '') + bf.svg + bn.svg + near.svg;
  }

  return {
    key: 'basil', name: 'Basil sprig', line: 'A sprig of basil growing from his crown: two big leaves and a bud, glossy and cupped.',
    draw(ctx, k) {
      return {front: sprig(ctx, k, [0, -13.4, 0], 1)};
    },
    hat(ctx, k, kind) {
      if (kind === 'beanie') {
        // poking out of the knit, to one side of the pompom
        const x = 6.2 + Math.sin(k.yaw) * 3;
        return {front: sprig(ctx, {...k, yaw: 0, pitch: 0}, [x, -17.6, 0], .78, {lean: .8})};
      }
      if (kind === 'chef') {
        // a garnish tucked into the band
        const s = sprig(ctx, {...k, yaw: 0, pitch: 0, L: T.rotv(k.L, -38)}, [0, 0, 0], .72, {lean: .3});
        const band = `<path d="M-1.4 1.6 L1.6 1.6" stroke="${T.OUT}" stroke-width="${f(k.lw * 2 + 1.6)}" stroke-linecap="round"/><path d="M-1.2 1.6 L1.4 1.6" stroke="#f8f3ef" stroke-width="1.6" stroke-linecap="round"/>`;
        return {front: `<g transform="rotate(10 0 -14) translate(5.4 -16.6) rotate(38)">${s}${band}</g>`};
      }
    },
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), up = k.mood.fright > .5, down = p < -.3;
      const lw = k.lw, C = LEAF, S = STEM;
      // flat leaves: base, tip, half width
      const lf = (B, Tp, hw) => {
        const u = nrm(sub(Tp, B)), n = [-u[1], u[0]], m = add(B, mul(sub(Tp, B), .38));
        const a = add(m, mul(n, hw)), b = sub(m, mul(n, hw));
        return `M${pt(B)} Q${pt(add(a, mul(u, -1.2)))} ${pt(a)} Q${pt(add(a, mul(u, 2.6)))} ${pt(Tp)} Q${pt(add(b, mul(u, 2.6)))} ${pt(b)} Q${pt(add(b, mul(u, -1.2)))} ${pt(B)}Z`;
      };
      let L1, L2, Bd, stem;
      if (up) { stem = 'M0 -11 L0 -15'; L1 = lf([-.6, -15], [-3.4, -20.6], 2.6); L2 = lf([.6, -15], [3.4, -20.6], 2.6); Bd = null; }
      else if (down) { stem = 'M0 -11 Q.4 -13 1 -14'; L1 = lf([0, -14], [-7.6, -11.6], 2.8); L2 = lf([1.8, -14], [8.8, -10.8], 2.8); Bd = null; }
      else { stem = 'M0 -11 L0 -14.4'; L1 = lf([-.6, -14.4], [-8, -17.6], 3.2); L2 = lf([.6, -14.4], [8, -17.6], 3.2); Bd = lf([0, -14.6], [.6, -20], 2.2); }
      let s = T.stroke2(stem, 2.2, S, lw);
      // outline under, colour over (fill2 strokes on top and eats leaves this small)
      const F = d => `<path d="${d}" fill="${T.OUT}" stroke="${T.OUT}" stroke-width="${f(2 * lw)}" stroke-linejoin="round"/>`, Fc = d => `<path d="${d}" fill="${C}"/>`;
      const ls = [Bd, L1, L2].filter(Boolean);
      s += ls.map(F).join('') + ls.map(Fc).join('');
      // midribs, so it reads as leaves, not blobs
      return {front: s};
    },
  };
};
