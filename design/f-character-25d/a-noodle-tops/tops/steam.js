// Steam: two or three soft wisps rising off the crown, as if he were freshly cooked. Not hair: the wisps float a
// little above the scalp (a gap, never rooted), taper at both ends, are cream with a soft brown-lilac line (not the
// body's dark outline) and fade as they rise. Mood: lively curly wisps when happy, a lazy loop when sleepy, one
// faint thin wisp when slumped, a comic hot puff burst in a panic. Pops out of the beanie's top; hidden by the chef hat.
module.exports = T => {
  const {f, pt, clamp, lerp} = T;
  const CREAM = '#fff2e0', RC = T.ramp(CREAM), LINE = T.mix(T.OUT, '#c9a9b8', .45);
  const N = 6;   // points per wisp centreline, offsets from its root (screen units, y up is negative)

  // key shapes: per wisp {p: N offsets, w: max width, a: opacity}; wisps are left, middle, right
  const W = (p, w, a) => ({p, w, a});
  const KEYS = {
    lively: [   // perk 1: taller, livelier S, the tips curl over
      W([[0, 0], [-1.6, -2.6], [.8, -5.4], [-1.2, -8.2], [-2.8, -9.6], [-3.6, -8.2]], 2.5, 1),
      W([[0, 0], [1.6, -3.2], [-1.4, -6.6], [1.2, -10], [3, -12.2], [4.2, -10.8]], 2.9, 1),
      W([[0, 0], [1.4, -2.4], [-.6, -5], [1.4, -7.6], [3, -8.6], [3.6, -7.2]], 2.3, 1),
    ],
    norm: [
      W([[0, 0], [-1, -2], [.5, -4.2], [-.7, -6.4], [.1, -8.2], [-.3, -9.4]], 2.2, .95),
      W([[0, 0], [1, -2.4], [-.8, -5], [.9, -7.6], [-.2, -10], [.3, -11.4]], 2.6, .95),
      W([[0, 0], [.9, -1.8], [-.5, -3.8], [.7, -5.8], [-.1, -7.4], [.3, -8.4]], 2, .95),
    ],
    loop: [     // sleepy (perk -.7): side wisps nearly gone, the middle one curls into a lazy loop
      W([[0, 0], [-.2, -.6], [-.1, -1.2], [-.3, -1.8], [-.2, -2.2], [-.2, -2.6]], 0, .9),
      W([[0, 0], [.2, -3.4], [3.4, -7.6], [6, -4.4], [2.2, -3.4], [7.8, -8.4]], 1.8, 1),
      W([[0, 0], [.2, -.6], [.1, -1.2], [.3, -1.8], [.2, -2.2], [.2, -2.6]], 0, .9),
    ],
    faint: [    // slump (perk -1): one faint thin wisp, leaning
      W([[0, 0], [0, -.2], [0, -.4], [0, -.6], [0, -.8], [0, -1]], 0, .9),
      W([[0, 0], [.8, -1.4], [-.2, -3], [.6, -4.6], [-.2, -6], [.2, -6.8]], 1.35, .82),
      W([[0, 0], [0, -.2], [0, -.4], [0, -.6], [0, -.8], [0, -1]], 0, .9),
    ],
    burst: [    // panic: short fat jets shooting up and out, feeding a puff
      W([[0, 0], [-.6, -1], [-1.3, -2], [-2, -2.9], [-2.7, -3.7], [-3.3, -4.3]], 2.6, 1),
      W([[0, 0], [0, -1], [.1, -2], [0, -3], [.1, -3.9], [0, -4.6]], 2.8, 1),
      W([[0, 0], [.6, -1], [1.3, -2], [2, -2.9], [2.7, -3.7], [3.3, -4.3]], 2.6, 1),
    ],
  };
  const mixW = (A, B, t) => A.map((a, i) => ({p: a.p.map((q, j) => lerp(q, B[i].p[j], t)), w: a.w + (B[i].w - a.w) * t, a: a.a + (B[i].a - a.a) * t}));
  // perk: -1 faint .. -.7 loop .. 0 norm .. 1 lively (piecewise, continuous); fright pulls to the burst
  function shape(mood) {
    const p = clamp(mood.perk || 0, -1, 1), fr = clamp(mood.fright || 0);
    let S = p >= 0 ? mixW(KEYS.norm, KEYS.lively, p) : p >= -.7 ? mixW(KEYS.norm, KEYS.loop, -p / .7) : mixW(KEYS.loop, KEYS.faint, (-p - .7) / .3);
    return {S: mixW(S, KEYS.burst, fr * fr * (3 - 2 * fr)), fr};
  }

  // a ribbon round a centreline, tapered at both ends (fattest a third of the way up), as a closed smooth path
  function ribbon(P, w, n = 18) {
    const C = T.curve(P), L = [], R = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, hw = w / 2 * Math.pow(Math.sin(Math.PI * Math.pow(t, .75)), .8) + .12 * (1 - t);
      const q = C.at(t), g = C.tan(t), nn = [-g[1], g[0]];
      L.push([q[0] + nn[0] * hw, q[1] + nn[1] * hw]); R.push([q[0] - nn[0] * hw, q[1] - nn[1] * hw]);
    }
    const ring = [...L, ...R.reverse()];
    let d = 'M' + pt(T.lerp(ring[0], ring[1], .5));
    for (let i = 1; i < ring.length; i++) d += 'Q' + pt(ring[i]) + ' ' + pt(T.lerp(ring[i], ring[(i + 1) % ring.length], .5));
    return d + 'Z';
  }
  // a scalloped puff cloud round c (rx, ry), nb bumps
  function cloud(c, rx, ry, nb = 7, rot = 0) {
    const P = [];
    for (let i = 0; i < nb; i++) { const a = rot + i / nb * Math.PI * 2; P.push([c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)]); }
    let d = 'M' + pt(P[0]);
    for (let i = 1; i <= nb; i++) { const q = P[i % nb], r = Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) * .62; d += `A${f(r)} ${f(r)} 0 0 1 ${pt(q)}`; }
    return d + 'Z';
  }

  // the wisps (and the puff), roots on a small ring hovering just above the crown, projected with the head's turn
  // and nod; the wisps themselves rise straight up the screen (steam rises, whatever the head does).
  function wisps(ctx, k, o = {}) {
    const small = k.lod === 'small', {S, fr} = shape(k.mood), lift = o.lift || 0, sc = o.scale || 1;
    const roots = [-62, 6, 70].map((az, i) => {
      const a = az * Math.PI / 180, r = i === 1 ? 2 : 5.4;
      const q = T.P3(k, [r * Math.sin(a), -15.6, r * Math.cos(a)]);
      return [q[0], q[1] - lift];
    });
    const halo = [], body = [];
    S.forEach((w, i) => {
      if (w.a < .02 || w.w < .05) return;
      if (small && i !== 1 && w.a < .5) return;
      const P = w.p.map(q => [roots[i][0] + q[0] * sc, roots[i][1] + q[1] * sc]);
      const ww = w.w * (small ? 1.45 : 1) * (o.wscale || 1);
      if (!small) halo.push(`<path d="${ribbon(P, ww * 2.1)}" fill="${CREAM}" opacity="${f(w.a * .14 * 100) / 100}"/>`);
      const b = T.blob(ctx, ribbon(P, ww), RC, ww * .55, {L: k.L, ow: k.lw * (small ? .8 : .62), line: LINE}).svg;
      body.push(w.a > .97 ? b : `<g opacity="${f(w.a * 100) / 100}">${b}</g>`);
    });
    // fade towards the tips: a vertical gradient mask over the wisps
    const top = roots[1][1] - 13 * sc, bot = roots[1][1] + 1;
    const g = ctx.raw(i => `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(bot)}" x2="0" y2="${f(top)}"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".45"/></linearGradient>`);
    const m = ctx.raw(i => `<mask id="${i}" maskUnits="userSpaceOnUse" x="-40" y="-60" width="80" height="80"><rect x="-40" y="-60" width="80" height="80" fill="url(#${g})"/></mask>`);
    let s = `<g mask="url(#${m})">${halo.join('')}${body.join('')}</g>`;
    // the panic puff: a little scalloped cloud bursting off the jets, with three pop lines; grows with the fright
    if (fr > .02) {
      const e = fr * fr * (3 - 2 * fr), c = [roots[1][0], roots[1][1] - 6.4 * sc];
      const rx = 6.4 * e * sc, ry = 3.5 * e * sc;
      s += blobOr(ctx, k, cloud(c, rx, ry, 7, -.3), small);
      s += blobOr(ctx, k, cloud([c[0] - rx * .2, c[1] + ry * .05], rx * .45, ry * .45, 5, .4), small, .6);
      if (!small && e > .05) {
        const pops = [[-1, -.2], [0, -1], [1, -.2]].map(([dx, dy]) => {
          const a = [c[0] + dx * (rx + 1.4), c[1] + dy * (ry + 1.2) - .4], b = [a[0] + dx * 2.4 * e, a[1] + (dy - .5) * 2.4 * e];
          return `M${pt(a)}L${pt(b)}`;
        }).join('');
        s += `<path d="${pops}" fill="none" stroke="${LINE}" stroke-width="${f(1.1 * e)}" stroke-linecap="round" opacity="${f(e)}"/>`;
      }
    }
    return s;
  }
  // the puff: shaded cream with the soft line; the inner bump is a flat lighter swirl
  function blobOr(ctx, k, d, small, inner) {
    if (inner) return `<path d="${d}" fill="none" stroke="${RC.mid}" stroke-width="${f(small ? .9 : .7)}" opacity="${inner}"/>`;
    return T.blob(ctx, d, RC, 4, {L: k.L, ow: k.lw * (small ? .8 : .62), line: LINE}).svg;
  }

  return {
    key: 'steam', name: 'Steam', line: 'Soft wisps of steam rising off his crown, as if freshly cooked.',
    draw(ctx, k) { return {front: wisps(ctx, k)}; },
    // the beanie: smaller wisps escape out of the top, round the pompom; the chef hat: hidden
    hat(ctx, k, kind) {
      if (kind !== 'beanie') return;
      return {front: wisps(ctx, {...k, pitch: 0}, {lift: 8.6, scale: .62, wscale: .85})};
    },
    // the hood: the wisps rise from the hood's top, a little shorter
    hood(ctx, k) { return {front: wisps(ctx, {...k, pitch: 0}, {lift: 5.6, scale: .56, wscale: .9})}; },
    // tray: three flat cream wavy wisps over the crown, none when slumped, a puff in a panic
    tray(k) {
      const p = clamp(k.mood.perk, -1, 1), fr = k.mood.fright;
      const lw = k.lw * .7, col = CREAM;
      // a wavy wisp: two full S bends
      const S = (x, y0, h, a) => `M${f(x)} ${f(y0)}Q${f(x + a)} ${f(y0 - h * .17)} ${f(x)} ${f(y0 - h * .33)}T${f(x)} ${f(y0 - h * .67)}T${f(x)} ${f(y0 - h)}`;
      if (fr > .5) return {front: `<path d="${cloud([0, -17.6], 7, 3.6, 6, -.2)}" fill="${col}" stroke="${T.OUT}" stroke-width="${f(2 * lw)}" stroke-linejoin="round"/>`};
      // slumped: no steam at all (gone cold). A single wisp on a round head reads as a lit bomb fuse at 24 px.
      if (p < -.5) return;
      const h = p > .4 ? 8.6 : 7.8;
      return {front: [-5.4, 0, 5.4].map((x, i) => T.stroke2(S(x, i === 1 ? -13.4 : -12.6, i === 1 ? h : h - 1.2, 2.2), 2.4, col, lw)).join('')};
    },
  };
};
