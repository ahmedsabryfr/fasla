// The tuft: a small cowlick of three short pointed locks in his own skin colour, drawn as part of the head. Each lock
// is a tapered flick growing out of the scalp; it is clipped to outside the head's disc, so the head shows through
// where the lock meets it and the lock's outline runs straight into the head's outline (one form, not a thing
// stuck on). Mood: the locks flick up when he is happy, lie flat along the crown when slumped, bristle in a panic.
module.exports = T => {
  const {f, pt, clamp} = T;

  // locks, back to front: root (th, az) on the crown, base width, and spine key shapes (offsets from the root, which
  // sits a little under the scalp; x right, y down, z towards the viewer)
  const LOCKS = [
    {th: 9, az: 90, wb: 5, keys: {
      norm:   [[0, 0, 0], [.6, -3.8, 0], [2.6, -6, 0], [5.2, -6.2, 0]],
      perky:  [[0, 0, 0], [.4, -4.4, 0], [2.2, -7.2, 0], [4.8, -8, 0]],
      droop:  [[0, 0, 0], [1.8, -2.8, 0], [4.4, -3.2, 0], [7, -2.2, 0]],
      sprung: [[0, 0, 0], [1.2, -3.2, 0], [2.4, -6.4, 0], [3.6, -9.2, 0]],
    }},
    {th: 26, az: -90, wb: 5.2, keys: {
      norm:   [[0, 0, 0], [.2, -4.4, 0], [1.8, -7.2, 0], [4.2, -8.2, 0]],
      perky:  [[0, 0, 0], [0, -5, 0], [1.4, -8.6, 0], [3.8, -10.2, 0]],
      droop:  [[0, 0, 0], [1.6, -3.4, 0], [4.4, -4.4, 0], [7.4, -3.8, 0]],
      sprung: [[0, 0, 0], [-1.2, -3.2, 0], [-2.4, -6.4, 0], [-3.6, -9.4, 0]],
    }},
    {th: 10, az: -90, wb: 6, keys: {
      norm:   [[0, 0, 0], [.2, -4.8, 0], [2, -8.2, 0], [5, -9.4, 0]],
      perky:  [[0, 0, 0], [0, -5.4, 0], [1.4, -9.6, 0], [4.2, -11.6, 0]],
      droop:  [[0, 0, 0], [1.8, -3.6, 0], [4.8, -4.4, 0], [7.8, -3.4, 0]],
      sprung: [[0, 0, 0], [0, -3.6, 0], [0, -7.2, 0], [0, -10.6, 0]],
    }},
  ];

  // one lock's outline in screen space: a spine (projected) and a tapering width, closed into a pointed flick
  function lockPath(k, L, mood, fat = 1) {
    const base = T.surf(L.th, L.az, 10.8);
    const sp = T.moodShape(L.keys, mood).map(q => { const v = T.P3(k, T.add3(base, q)); return [v[0], v[1]]; });
    // the spine starts inside the head (so the base is under the scalp) and is extended a touch further in
    const C = T.curve(sp), n = 14, left = [], right = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = C.at(t), g = C.tan(t), nn = [-g[1], g[0]];
      const w = L.wb * fat * Math.pow(1 - t, .6) * (1 + .18 * Math.sin(Math.PI * t)) / 2;
      left.push([p[0] + nn[0] * w, p[1] + nn[1] * w]); right.push([p[0] - nn[0] * w, p[1] - nn[1] * w]);
    }
    const tip = C.at(1);
    const Q = [...left.slice(0, -1), tip, ...right.slice(0, -1).reverse()];
    // a smooth closed outline through the points, pointed at the tip
    let d = 'M' + pt(Q[0]);
    for (let i = 1; i < Q.length - 1; i++) {
      if (i === n) { d += 'L' + pt(Q[i]); continue; }
      d += 'Q' + pt(Q[i]) + ' ' + pt(T.lerp(Q[i], Q[i + 1], .5));
    }
    return d + 'L' + pt(Q[Q.length - 1]) + 'Z';
  }

  return {
    key: 'tuft', name: 'The tuft', line: 'A small cowlick: three short pointed locks growing out of the crown, in his own colour.',
    draw(ctx, k) {
      const fat = k.lod ? 1.2 : 1;
      // outside the head's disc only, so each lock grows out of the head's outline
      const out = ctx.raw(i => `<clipPath id="${i}"><path clip-rule="evenodd" d="M-60 -70H60V60H-60Z M-13.7 0A13.7 13.7 0 1 0 13.7 0A13.7 13.7 0 1 0 -13.7 0Z"/></clipPath>`);
      let s = '';
      for (const L of LOCKS) s += T.blob(ctx, lockPath(k, L, k.mood, fat), k.SK, 7, {L: k.L, ow: k.lw}).svg;
      return {front: `<g clip-path="url(#${out})">${s}</g>`};
    },
    // under a hat: tucked away (no hat() at all); with the hood up it fits inside the hood as drawn
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), fr = k.mood.fright > .5 ? 1 : 0;
      const m = {perk: fr ? 0 : p < -.3 ? -1 : p > .6 ? .6 : 0, fright: fr, tight: 0};
      const kk = {...k, yaw: 0, pitch: 0};
      // the tray's head is drawn after `back`: the locks go behind it (outline and fill), then their fill again in
      // front, so the head's outline does not cut across their roots. Only the bits above the scalp are repainted.
      const ds = LOCKS.map(L => lockPath(kk, L, m, 1.25));
      const back = ds.map(d => T.fill2(d, k.SK.base, k.lw)).join('');
      const front = ds.map(d => `<path d="${d}" fill="${k.SK.base}"/>`).join('');
      return {back, front};
    },
  };
};
