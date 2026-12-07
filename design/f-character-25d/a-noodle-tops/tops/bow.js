// A farfalle (bow-tie pasta) worn like a hair bow, clipped on the crown a little to one side. The pinched, pleated
// centre and the pinked zigzag ends are what make it farfalle. Semolina cream by default, the outfit's hair colour if set.
// Mood: the wings perk up when happy, flop down when slumped, and the whole bow spins crooked in a fright.
module.exports = T => {
  const {f, pt, clamp} = T;
  const CREAM = '#fde6ad';
  const RAD = Math.PI / 180;
  const rot = (p, a) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };
  const tail = Q => { let s = ''; for (let i = 1; i < Q.length - 1; i++) s += 'Q' + pt(Q[i]) + ' ' + pt([(Q[i][0] + Q[i + 1][0]) / 2, (Q[i][1] + Q[i + 1][1]) / 2]); return s + 'L' + pt(Q[Q.length - 1]); };

  // key shapes: [wing lift (deg, + = ends up), whole-bow rotation (deg), lift off the head, scale, flare of the ends]
  const KEYS = {
    norm:   [5, -14, 0, 1, 1],
    perky:  [17, -20, -.8, 1.06, 1.1],
    droop:  [-30, -4, 1.4, .96, .88],
    sprung: [2, 36, -2.2, 1.04, 1.14],
    tight:  [-4, -14, .4, .94, .9],
  };

  // one wing, pointing +x from the pinch, in bow space (before the wing lift)
  function wing(teeth, fl) {
    const H0 = 1.3, H1 = 3.5 * fl, X0 = .9, X1 = 6.6;
    const top = [[X0, -H0], [X0 + 1.8, -H0 - .5], [X1 - 2, -H1 + .2], [X1, -H1]];
    const pts = [];
    // the pinked end: a zigzag down the outer edge
    for (let i = 0; i <= teeth * 2; i++) { const y = -H1 + 2 * H1 * i / (teeth * 2); pts.push([i % 2 ? X1 - 1.05 : X1, y]); }
    const bot = [[X1 - 2, H1 - .2], [X0 + 1.8, H0 + .5], [X0, H0]];
    return {top, pts, bot};
  }
  function bow(ctx, k, c, o = {}) {
    const K = T.moodShape(KEYS, k.mood);
    const [lift, spin, dy, sc0, fl] = K;
    const small = k.lod === 'small';
    const sc = sc0 * (o.sc || 1) * (small ? 1.12 : 1), sx = o.sx || 1;
    const R = k.hair && k.hair.colour ? k.R : T.ramp(CREAM, {depth: 1.45});
    const teeth = small ? 3 : 4;
    const P = (p, w) => {   // wing space -> screen: lift the wing, mirror the left one, spin the bow, scale, place
      let q = rot(p, w * -lift); if (w < 0) q = [-q[0], q[1]];
      q = rot([q[0] * sx, q[1]], spin + (o.spin || 0));
      return [c[0] + q[0] * sc, c[1] + dy * (o.dyK === undefined ? 1 : o.dyK) + q[1] * sc];
    };
    let s = '';
    for (const w of [-1, 1]) {
      const W = wing(teeth, fl);
      // the near (lower) edge is the wing's main line; write it as a polyline with smoothed long edges
      const A = W.top.map(p => P(p, w)), Z = W.pts.map(p => P(p, w)), B = W.bot.map(p => P(p, w));
      const d = 'M' + pt(A[0]) + tail(A) + Z.map(p => 'L' + pt(p)).join('') + tail([Z[Z.length - 1], ...B]) + 'Z';
      let inner = '';
      if (!small) {
        // pleats fanning out of the pinch
        for (const y of [-.55, .55]) {
          const a = P([1.4, y * 1.2], w), m = P([3.4, y * 3.2 * fl], w), e = P([4.6, y * 4.6 * fl], w);
          inner += `<path d="M${pt(a)} Q${pt(m)} ${pt(e)}" fill="none" stroke="${R.core}" stroke-width=".42" stroke-linecap="round" opacity=".7"/>`;
        }
        // a ridge of light along each pinked end
        const r0 = P([5.3, -2.6 * fl], w), r1 = P([5.3, 2.6 * fl], w);
        inner += `<path d="M${pt(r0)} L${pt(r1)}" stroke="${R.light}" stroke-width=".7" stroke-linecap="round" opacity=".8"/>`;
      }
      s += T.blob(ctx, d, R, 7 * sc, {L: k.L, ow: k.lw, inner}).svg;
    }
    // the pinch: a little puckered knot with a fold across it
    const kc = P([0, 0], 1), kr = 1.75 * sc;
    const kd = (() => { const q = [[0, -2.1], [1.4, -1.2], [1.3, 1.2], [0, 2.1], [-1.3, 1.2], [-1.4, -1.2]].map(p => { const r = rot([p[0] * sx, p[1]], spin + (o.spin || 0)); return [kc[0] + r[0] * sc, kc[1] + r[1] * sc]; }); return 'M' + pt(q[0]) + q.slice(1).map((p, i) => 'Q' + pt(p) + ' ' + pt([(p[0] + q[(i + 2) % 6][0]) / 2, (p[1] + q[(i + 2) % 6][1]) / 2])).join('') + 'Z'; })();
    let kin = '';
    if (!small) { const a = P([-.6, -1], 1), b = P([.7, .9], 1), m = P([.5, -.6], 1); kin = `<path d="M${pt(a)} Q${pt(m)} ${pt(b)}" fill="none" stroke="${R.core}" stroke-width=".45" stroke-linecap="round" opacity=".8"/>`; }
    s += T.blob(ctx, kd, R, kr * 1.4, {L: k.L, ow: k.lw, inner: kin}).svg;
    return s;
  }

  const AZ = 84, TH = 24;
  return {
    key: 'bow', name: 'Farfalle bow', line: 'A farfalle (bow-tie pasta) clipped on like a hair bow, a little to one side.',
    draw(ctx, k) {
      const q = T.P3(k, T.surf(TH, AZ, 14.4));
      const facing = Math.cos(((AZ - 40) * RAD) + (k.yaw || 0));   // how much it faces the viewer
      const s = bow(ctx, k, [q[0], q[1]], {sx: .72 + .28 * Math.max(0, facing)});
      return q[2] < -3 ? {back: s} : {front: s};
    },
    hat(ctx, k, kind) {
      if (kind === 'beanie') return {front: bow(ctx, k, [12.4 + Math.sin(k.yaw) * 2, -10.6], {sc: .78, spin: 4 - 22 * clamp(k.mood.fright || 0), dyK: .2})};
      if (kind === 'chef') return {front: `<g transform="rotate(10 0 -14)">${bow(ctx, {...k, L: T.rotv(k.L, -10)}, [6.6, -15.6], {sc: .78, spin: 10})}</g>`};
    },
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), fr = k.mood.fright > .5;
      const lift = fr ? 0 : p > .3 ? 14 : p < -.3 ? -26 : 4, spin = fr ? 34 : -14, c = [6.6, -13.6];
      const col = k.hair && k.hair.colour ? k.colour : CREAM;
      const P = (x, y, w) => { let q = rot([x, y], w * -lift); if (w < 0) q = [-q[0], q[1]]; q = rot(q, spin); return [c[0] + q[0] * 1.3, c[1] + q[1] * 1.3]; };
      let d = '';
      for (const w of [-1, 1]) d += `M${pt(P(.6, -1.2, w))} L${pt(P(6.4, -4, w))} L${pt(P(5.4, -1.4, w))} L${pt(P(6.4, 0, w))} L${pt(P(5.4, 1.4, w))} L${pt(P(6.4, 4, w))} L${pt(P(.6, 1.2, w))}Z`;
      const kn = `M${pt(P(0, -2.2, 1))} L${pt(P(1.6, 0, 1))} L${pt(P(0, 2.2, 1))} L${pt(P(-1.6, 0, 1))}Z`;
      const lw = k.lw, F = dd => `<path d="${dd}" fill="${T.OUT}" stroke="${T.OUT}" stroke-width="${f(2 * lw)}" stroke-linejoin="round"/>`;
      return {front: F(d) + F(kn) + `<path d="${d}" fill="${col}"/><path d="${kn}" fill="${col}" stroke="${T.OUT}" stroke-width="${f(lw * .6)}" stroke-linejoin="round"/>`};
    },
  };
};
