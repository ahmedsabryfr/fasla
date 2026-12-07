// The swirl: a strand of his pasta coiled flat into the top of his head, like the spiral of a fusilli pressed into the
// scalp (or a baby's crown whorl). It does not change the silhouette. Every point of the spiral is laid on the sphere
// (th from the crown, az round from the front) and projected with the head's turn and nod, so it slides, wraps over the
// crown and foreshortens; the strokes stay full width on screen, so it still reads small. (T.decal's affine squashes the
// stroke width with the surface, which turned the strand into a hairline near the crown, so this file maps per point.)
// Mood: the coil winds up tighter and turns when he is perky or wound up, loosens and lets its tail slide when wilted.
module.exports = T => {
  const {f, clamp} = T;
  const D2R = Math.PI / 180;
  // a cartoon cheat: the coil is drawn taller down the surface than across, so the crown's foreshortening leaves it
  // a readable oval from the front instead of a sliver (seen from above, nodded, it is an upright oval)
  const VS = 1.45;
  // [turns, outer radius, spin (deg), tail length, tail sag]
  const SW = {
    norm:   [1.7, 4.2, 0, 2.4, 0],
    perky:  [2.05, 4.4, 40, 3, -1],
    droop:  [1.2, 4.8, -50, 3.4, 2.4],
    sprung: [2.5, 4, 120, 1.4, 0],
    tight:  [2.4, 3.8, 70, 1.6, 0],
  };
  // a point in the swirl's flat space (u right, v down the surface towards the face), laid on the head
  const onHead = (u, v, th0, az0) => {
    const th = th0 + v / 14 / D2R, s = Math.sin(Math.abs(th) * D2R);
    return T.surf(th, az0 + (u / 14 / Math.max(.2, s)) / D2R * Math.sign(th || 1));
  };
  function pts(k, small) {
    const [turns, R0, spin, tail, sag] = T.moodShape(SW, k.mood);
    const th0 = 33, az0 = 4;
    const n = Math.round(turns * 18), out = [];
    // spiral from the centre out (anticlockwise on screen), then the tail runs off down his left side
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = (spin + t * turns * 360) * D2R, r = .5 + (R0 - .5) * Math.pow(t, .9);
      out.push([r * Math.cos(a), r * Math.sin(a) * VS]);
    }
    const a1 = (spin + turns * 360) * D2R, e = out[out.length - 1], tg = [-Math.sin(a1), Math.cos(a1)];
    for (let j = 1; j <= 3; j++) out.push([e[0] + tg[0] * tail * j / 3, e[1] + tg[1] * tail * j / 3 + sag * (j / 3) * (j / 3)]);
    return out.map(q => T.P3(k, onHead(q[0], q[1], th0, az0)));
  }
  function swirl(ctx, k, o = {}) {
    const small = k.lod === 'small';
    const P = pts(k, small), w = small ? 2.6 : 1.7;
    // runs on the near side of the head only
    const runs = []; let cur = [];
    for (const q of P) { if (q[2] > .6) cur.push([q[0], q[1]]); else { if (cur.length > 2) runs.push(cur); cur = []; } }
    if (cur.length > 2) runs.push(cur);
    const line = T.mix(T.OUT, k.R.core, small ? .15 : .35);
    // a soft shadow groove under the strand, then the strand itself (a shaded tube with a thin warm outline)
    const clip = ctx.raw(id => `<clipPath id="${id}"><circle r="14"/></clipPath>`);
    let s = '';
    for (const r of runs) s += T.tube(ctx, T.curve(r).d, w, k.R, {L: k.L, ow: k.lw * (small ? .75 : .55), line});
    return `<g clip-path="url(#${clip})">${s}</g>`;
  }
  return {
    key: 'swirl', name: 'Crown swirl', line: 'A strand of his pasta coiled flat into the top of his head, like a fusilli.',
    draw(ctx, k) { return {front: swirl(ctx, k)}; },
    // the hood leaves the crown in view: draw as is (default)
    tray(k) {
      // flat: a fat open spiral low on the crown, in the skin's shade colour; must stay clear of the eyes
      const p = clamp(k.mood.perk, -1, 1), wound = k.mood.fright > .5 || p > .6, loose = p < -.3;
      const d = wound ? 'M-.6 -10.6 A1.6 1.2 0 1 1 1.6 -11.4 A3.4 2.4 0 1 1 -3.6 -10.8'
        : loose ? 'M-.4 -10.8 A1.8 1.2 0 1 1 1.8 -11 Q2.6 -8.8 -1 -8.6 Q-4.6 -8.8 -5.4 -11.2'
        : 'M-.6 -10.8 A1.8 1.2 0 1 1 1.8 -11.2 A3.6 2.6 0 1 1 -4 -10.2';
      return {front: `<path d="${d}" fill="none" stroke="${k.SK.core}" stroke-width="2.4" stroke-linecap="round"/>`};
    },
  };
};
