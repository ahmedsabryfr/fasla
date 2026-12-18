// Bobble: a classic mascot antenna, no pasta in it. A short bendy stalk in his own skin colour grows from just
// behind the crown, a shiny ball on the end (coral; mint on the tomato skin, where coral would melt in). The stalk
// stands up and leans forward when he is happy, flops over so the ball hangs by his temple when slumped, and in a
// panic springs bolt upright with a wiggle in it and a few wobble marks round the ball. Hats hide it (next to the
// beanie's pompom a second ball is clutter); the hood: it pokes out through the top of the hood.
module.exports = T => {
  const {f, pt, clamp, lerp} = T;
  const CORAL = '#ff6f61', MINT = '#7ef0c4';
  const hue = hex => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return -1;
    const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
  // the ball colour: hair.ball if given, else coral, or mint on a reddish skin
  const ballCol = k => k.hair.ball || ((h => h >= 0 && (h < 22 || h > 330))(hue(k.SK.base)) ? MINT : CORAL);

  // stalk centreline in head space, relative to the root on the scalp: 4 points [x, y, z] (x screen right, y up < 0)
  const KEYS = {
    norm:   [[0, 0, 0], [.1, -1.8, .1], [.5, -3.6, .3], [1.3, -5.3, .5], [2.4, -6.8, .8], [3.6, -8, 1]],
    perky:  [[0, 0, 0], [-.1, -2, .1], [-.1, -4, .3], [.1, -6, .6], [.7, -8, 1], [1.8, -9.8, 1.4]],
    droop:  [[0, 0, 0], [.6, -1.8, .2], [2, -3.2, .5], [4, -3.9, .9], [6.4, -3.6, 1.4], [8.6, -2.4, 2]],
    sprung: [[0, 0, 0], [1.4, -1.1, 0], [-1.4, -2.4, 0], [1.4, -3.7, 0], [-1.2, -5, 0], [.2, -6.6, 0]],
    tight:  [[0, 0, 0], [.1, -1.4, .1], [.3, -2.8, .2], [.7, -4.1, .3], [1.1, -5.4, .5], [1.6, -6.6, .6]],
  };

  const ROOT = [7, 196];   // th, az: just behind the very top, so the ball never sits on the face

  function stalk(k, o = {}) {
    const S = T.moodShape(KEYS, k.mood), sc = o.scale || 1;
    const r3 = o.root || T.surf(ROOT[0], ROOT[1], 13.4);
    const P3s = S.map(q => [r3[0] + q[0] * sc, r3[1] + q[1] * sc, r3[2] + q[2] * sc]);
    // the tip a touch past the last point along the stalk, so the ball sits on it rather than skewered
    return P3s.map(q => { const p = T.P3(k, q); return [p[0], p[1]]; });
  }
  function draw(ctx, k, o = {}) {
    const small = k.lod === 'small', fr = clamp(k.mood.fright || 0), p = clamp(k.mood.perk || 0, -1, 1);
    const P = stalk(k, o), sc = o.scale || 1;
    const tip = P[P.length - 1], C = T.curve(P);
    const w = (small ? 2.4 : 1.6) * Math.min(1, sc * 1.2);
    const br = (small ? 4 : 3.4) * (1 + .08 * Math.max(0, p) - .06 * Math.max(0, -p)) * (o.ball || 1);
    // the ball sits on the end of the stalk, pushed out along it by its radius (a droop hangs it below the tip)
    const g = C.tan(1), droop = Math.max(0, -p);
    const c = [tip[0] + g[0] * br * .7, tip[1] + g[1] * br * .7 + droop * br * .35];
    const R = T.ramp(ballCol(k));
    let s = T.tube(ctx, C.d, w, k.R, {L: k.L, ow: k.lw});
    s += T.sphere(c, br, R, k.lw, {L: k.L});
    // a crisp glint on the ball (dropped at the small size)
    if (!small) s += `<ellipse cx="${f(c[0] + k.L[0] * br * .45)}" cy="${f(c[1] + k.L[1] * br * .45)}" rx="${f(br * .26)}" ry="${f(br * .16)}" transform="rotate(-35 ${pt([c[0] + k.L[0] * br * .45, c[1] + k.L[1] * br * .45])})" fill="#ffffff" opacity=".9"/>`;
    // wobble marks round the ball in a fright: two little arcs each side, growing with it
    if (fr > .03 && !o.noMarks) {
      const e = fr * fr * (3 - 2 * fr), rr = br + 1.8, arcs = [];
      for (const sd of [-1, 1]) for (const [a0, a1, dr] of [[-40, 25, 0], [-30, 15, 1.8]]) {
        const A = (sd > 0 ? 0 : 180) + sd * a0, B = (sd > 0 ? 0 : 180) + sd * a1, r = rr + dr;
        const p0 = [c[0] + r * Math.cos(A * Math.PI / 180), c[1] + r * Math.sin(A * Math.PI / 180)], p1 = [c[0] + r * Math.cos(B * Math.PI / 180), c[1] + r * Math.sin(B * Math.PI / 180)];
        arcs.push(`M${pt(p0)}A${f(r)} ${f(r)} 0 0 ${sd > 0 ? 1 : 0} ${pt(p1)}`);
      }
      s += `<path d="${arcs.join('')}" fill="none" stroke="${T.OUT}" stroke-width="${f((small ? 1.6 : 1.25) * e)}" stroke-linecap="round" opacity="${f(e)}"/>`;
    }
    return s;
  }

  return {
    key: 'bobble', name: 'Bobble', line: 'A short bendy antenna with a shiny coral ball on the end.',
    draw(ctx, k) { return {front: draw(ctx, k)}; },
    // hats hide it (a second ball beside the beanie's pompom was clutter)
    // the hood: it pokes out through the top of the hood, a little shorter
    hood(ctx, k) { return {front: draw(ctx, {...k, pitch: 0}, {root: [.6, -19.6, 0], scale: .38, ball: .88})}; },
    // tray: a thick stalk and a big flat ball, upright (leaning when happy), flopped over when slumped, straight up
    // with two wobble ticks in a panic
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), fr = k.mood.fright, col = ballCol(k), lw = k.lw * .8, R = T.ramp(col);
      const pose = fr > .5 ? {d: 'M.4 -12 L.4 -15', c: [.4, -17.6]} : p < -.5 ? {d: 'M.4 -12 Q3.6 -16.4 7.4 -15', c: [9.8, -13.4]}
        : p > .4 ? {d: 'M.4 -12 Q.8 -15.4 3.2 -16', c: [5, -17.2]} : {d: 'M.4 -12 Q1.4 -14.6 4.4 -15.2', c: [6.6, -16.8]};
      const r = 2.9, c = pose.c;
      // the ball: line, colour, a shade crescent and a glint (in front, it may overlap the head's line)
      let ball = `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r + lw)}" fill="${T.OUT}"/><circle cx="${f(c[0])}" cy="${f(c[1])}" r="${r}" fill="${R.core}"/>`
        + `<circle cx="${f(c[0] - .5)}" cy="${f(c[1] - .5)}" r="${f(r - .6)}" fill="${col}"/><circle cx="${f(c[0] - 1)}" cy="${f(c[1] - 1)}" r=".95" fill="#ffffff"/>`;
      if (fr > .5) ball += `<path d="M-4.2 -18.6 l-2 -.6M5 -18.6 l2 -.6" stroke="${T.OUT}" stroke-width="1.8" stroke-linecap="round"/>`;
      return {back: T.stroke2(pose.d, 2.6, k.SK.base, lw), front: ball};
    },
  };
};
