// The topknot: a little ball of his own noodle wound on the crown, like a nest of tagliatelle, with the loose end of
// the strand sticking out. The ball is a shaded sphere with the windings laid over it as 3D bands (front halves only,
// so they slide round the ball when he turns and nods); the last winding runs on into the loose end, which carries
// the mood (a jaunty flick, a perky hook, hanging limp down the side, sprung straight up). The ball bobs with it.
module.exports = T => {
  const {f, clamp} = T;
  const D2R = Math.PI / 180;

  // ---------------------------------------------------------------- 3D bits (bun space = head space, centred on the bun)
  const rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
  const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
  const rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
  // a winding: a ring round the ball's centre, tilted by `tx` (about x, towards the viewer), `tz` (about z, on screen)
  // and spun by `ty`; t in degrees round the ring
  // (h: the ring's offset along its own axis, as a fraction of the radius, for windings laid side by side)
  const ring = (w, t, R) => { const h = (w.h || 0) * R, r = Math.sqrt(Math.max(0, R * R - h * h)); return rotY(rotZ(rotX([r * Math.cos(t * D2R), h, r * Math.sin(t * D2R)], w.tx * D2R), w.tz * D2R), (w.ty || 0) * D2R); };

  // the windings, oldest (under) first. The last one carries on into the loose end.
  const WIND = [
    {tx: 24, tz: 40, h: -.62, r: 1},
    {tx: 24, tz: 40, h: .62, r: 1},
    {tx: 24, tz: 40, h: 0, r: 1.04},
  ];
  const WIND_SMALL = [WIND[2]];
  // the last winding: a path over the ball by way of (th from the ball's top, az round from the front), crossing the
  // front from lower left and leaving the ball at its upper right, where it becomes the loose end
  const LAST = [[124, -80], [96, -40], [70, 0], [56, 40], [52, 76], [50, 96]];
  const dirOf = (th, az) => [Math.sin(th * D2R) * Math.sin(az * D2R), -Math.cos(th * D2R), Math.sin(th * D2R) * Math.cos(az * D2R)];

  // the loose end, in screen units from where it leaves the ball (the end's direction comes from the winding)
  const END = {
    norm:  [[0, 0], [1.6, -.6], [3, -1.8], [3.6, -3.4], [3, -4.6]],
    perky: [[0, 0], [1, -1.6], [1.8, -3.6], [1.4, -5.4], [.2, -5.8]],
    droop: [[0, 0], [1.4, .6], [2.2, 2], [2.4, 3.8], [2, 5.2]],
    sprung:[[0, 0], [.6, -2.4], [1, -5], [1, -7.6], [.8, -9.8]],
    tight: [[0, 0], [1.2, -1.4], [1.6, -3], [1, -4.2], [0, -4.4]],
  };
  // the ball's squash (x, y) and lift: perky stands tall, wilted sags wide, sprung stretches up
  const BALL = {norm: [1, 1, 0], perky: [.94, 1.1, .5], droop: [1.12, .84, -.6], sprung: [.88, 1.16, 1], tight: [1.08, .9, -.2]};

  function bun(ctx, k, o = {}) {
    const small = k.lod === 'small';
    const Rb = o.Rb || 5, w = small ? 2.9 : 2.2;
    const [sx, sy, lift] = T.moodShape(BALL, k.mood);
    const base = -13.2;                      // where the ball sits into the crown
    const C = [0, base - Rb * .78 * sy - lift * .4, 0];
    // a point of bun space (relative to the ball centre) -> head space, with the squash about the crown
    const toHead = p => [C[0] + p[0] * sx, C[1] + p[1] * sy, C[2] + p[2] * sx];
    const scr = p => T.P3(k, toHead(p));
    const c2 = T.P3(k, C);
    const front = (p) => T.P3(k, toHead(p))[2] - c2[2];

    let back = '', body = '', bands = '', tail = '';
    // the body: a shaded ball, squashed in screen space round its centre
    const rb = Rb + w * .32;
    body += `<g transform="translate(${f(c2[0])} ${f(c2[1])}) scale(${f(sx * 100) / 100} ${f(sy * 100) / 100})">` + T.sphere([0, 0], rb, k.R, k.lw / Math.sqrt(sx * sy), {L: k.L}) + '</g>';

    // the windings: front parts only (where they pass in front of the ball's centre)
    const wind = small ? WIND_SMALL : WIND;
    const runs = (w, a0, a1, r) => {
      const out = []; let cur = [];
      for (let t = a0; t <= a1 + 1e-6; t += 12) {
        const p = ring(w, t, r);
        if (front(p) > -.12 * Rb) cur.push(scr(p));
        else if (cur.length) { out.push(cur); cur = []; }
      }
      if (cur.length) out.push(cur);
      return out;
    };
    // the grooves between windings: a thinner line, warmed towards the pasta so the ball reads as one form
    const groove = {L: k.L, ow: k.lw * (small ? .7 : .55), line: T.mix(T.OUT, k.R.core, .3)};
    for (const wd of wind) {
      for (const seg of runs(wd, -180, 180 + 168, Rb * wd.r)) {
        // a full turn is sampled twice over (-180..348) to catch a front run that crosses the seam; keep one copy
        if (seg.length < 3) continue;
        bands += T.tube(ctx, T.curve(seg.map(q => [q[0], q[1]])).d, w, k.R, groove);
        break;
      }
    }
    // the last winding and its loose end, one strand
    const r = Rb * 1.08;
    const pts = [];
    for (let i = 0; i < LAST.length - 1; i++) for (let j = 0; j < 3; j++) {
      const a = dirOf(...LAST[i]), b = dirOf(...LAST[i + 1]), u = j / 3, q = [0, 1, 2].map(m => a[m] + (b[m] - a[m]) * u), l = Math.hypot(...q);
      pts.push(q.map(v => v / l * r));
    }
    pts.push(dirOf(...LAST[LAST.length - 1]).map(v => v * r));
    const vis = pts.map(p => front(p) > -.12 * Rb);
    const P = pts.map(scr);
    const e0 = P[P.length - 1], dir = T.nrm(T.sub(P[P.length - 1], P[P.length - 2]));
    // the loose end: turn the key shape so it leaves along the strand, but keep its mood (up / down) on screen
    const E = T.moodShape(END, k.mood);
    const lean = Math.sin(k.yaw) * 1.6;
    const tailPts = E.slice(1).map((q, i) => [e0[0] + q[0] + lean * (i + 1) / 4 + dir[0] * .6, e0[1] + q[1] + dir[1] * .6]);
    // the loose end gets the full outline (it stands against the background); the run over the ball gets the groove
    // line and is drawn over the end's root, so the strand reads as one piece leaving the ball
    const endTube = T.tube(ctx, T.curve([[P[P.length - 2][0], P[P.length - 2][1]], [e0[0], e0[1]], ...tailPts]).d, w, k.R, {L: k.L, ow: k.lw});
    if (vis[vis.length - 1]) tail = endTube; else back = endTube;
    let run = [];
    const flush = () => { if (run.length > 2) over += T.tube(ctx, T.curve(run).d, w, k.R, groove); run = []; };
    let over = '';
    P.forEach((q, i) => { if (vis[i]) run.push([q[0], q[1]]); else flush(); });
    flush();
    tail += over;
    return {behind: back, front: body + bands + tail};
  }

  // ---------------------------------------------------------------- flat tray version
  function trayBun(k) {
    // the icon's top edge is at y -21.8 here: the ball sits low into the crown and the end flies out sideways
    const p = clamp(k.mood.perk, -1, 1), up = k.mood.fright > .5 || p > .6, down = p < -.3, lw = k.lw;
    const cy = down ? -14.4 : -15, r = 3.6, sxx = down ? 1.15 : 1, ry = down ? r * .9 : r;
    const col = k.SK.base;
    const ball = `M${f(-r * sxx)} ${f(cy)}A${f(r * sxx)} ${f(ry)} 0 1 1 ${f(r * sxx)} ${f(cy)}A${f(r * sxx)} ${f(ry)} 0 1 1 ${f(-r * sxx)} ${f(cy)}Z`;
    // one groove: a winding across the ball
    const groove = `M${f(-r * sxx * .75)} ${f(cy - 1.4)}Q${f(-.4)} ${f(cy + .6)} ${f(r * sxx * .55)} ${f(cy + 2.4)}`;
    const ex = r * sxx * .8, ey = cy - ry * .45;
    const end = up ? `M${f(ex - 1)} ${f(ey + .8)}Q${f(ex + 1.6)} ${f(ey - .4)} ${f(ex + 2.4)} ${f(ey - 2.4)}`
      : down ? `M${f(ex - 1)} ${f(ey + .4)}Q${f(ex + 2.4)} ${f(ey + .2)} ${f(ex + 2.6)} ${f(ey + 3.8)}`
      : `M${f(ex - 1)} ${f(ey + .6)}Q${f(ex + 2.4)} ${f(ey + .2)} ${f(ex + 3.4)} ${f(ey - .8)}`;
    return {front: T.stroke2(end, 3.4, col, lw) + T.fill2(ball, col, lw) + `<path d="${groove}" fill="none" stroke="${k.SK.core}" stroke-width="1.6" stroke-linecap="round"/>`};
  }

  return {
    key: 'topknot', name: 'Topknot', line: 'A little ball of his own noodle wound on the crown, the loose end sticking out.',
    draw(ctx, k) {
      const b = bun(ctx, k);
      return {front: b.behind + b.front};
    },
    // under a beanie: the loose end pokes out through the top, beside the pompom
    hat(ctx, k, kind) {
      if (kind !== 'beanie') return null;
      const E = T.moodShape(END, k.mood), w = k.lod === 'small' ? 2.9 : 2.2, x0 = 5.8 + Math.sin(k.yaw) * 2, y0 = k.hatTop + 1.2;
      const pts = [[x0 - .4, y0 + 1.4], ...E.map(q => [x0 + q[0] * .8, y0 + q[1] * .8])];
      return {front: T.tube(ctx, T.curve(pts).d, w, k.R, {L: k.L, ow: k.lw})};
    },
    tray: trayBun,
  };
};
