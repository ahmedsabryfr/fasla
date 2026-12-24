// Noona's own hair: spaghetti in two bunches. Three strands a side are combed from a centre parting, over the crown
// to a round tie above and behind the ear, and three loose ends hang from each tie, behind the shoulders. Not one of
// the head tops offered for Noodle (tops/index.js, CHARACTER_TOPS).
// Mood: the ends swing up and out when she is happy, hang close when she slumps, and stick out in a fright.
export default T => {
  const {pt, clamp} = T;
  const TIE = '#ff6f61';
  // the ends, from the tie: [out, down] for the middle and the tip of each strand, outermost last (head units)
  const KEYS = {
    norm:   [[[1.6, 4.6], [.4, 11.4]], [[3.6, 3.6], [3.4, 11.2]], [[5.4, 2], [6.6, 8.6]]],
    perky:  [[[2.4, 4], [2.4, 10.4]], [[4.8, 2.4], [6, 8.8]], [[6.2, .2], [9.2, 4.8]]],
    droop:  [[[.8, 5], [-.6, 12.4]], [[2.2, 4.6], [1.4, 13]], [[3.6, 3.6], [3.6, 11.4]]],
    sprung: [[[4, 2.6], [8.4, 5.4]], [[4.8, 0], [10, .4]], [[4, -2.6], [8.6, -5]]],
  };
  return {
    key: 'bunches', name: 'Bunches', line: 'Spaghetti combed from a centre parting into two bunches with coral ties.',
    draw(ctx, k) {
      const small = !!k.lod, back = [], front = [], tie = T.ramp(k.hair.tie || TIE), dark = {...k.R, base: k.R.mid, light: k.R.base, mid: k.R.core};
      const shape = T.moodShape(KEYS, k.mood), n = 8, TOP = 16.4;
      for (const sx of [-1, 1]) {
        // the tie: on the rim of the head, behind it once it has turned past the ear
        const q = T.P3(k, T.surf(80, sx * 97, 16)), far = q[2] < -4.5;
        const r = Math.hypot(q[0], q[1]), out = Math.max(1, (far ? 16.4 : 15) / r), c = [q[0] * out, q[1] * out];
        const wide = clamp(Math.abs(c[0]) / 15.5, .55, 1.1);
        // the loose ends
        const w = small ? 4 : 3, ends = small ? [shape[0], shape[2]] : [shape[0], shape[2], shape[1]];
        back.push(ends.map(([m, e], i) => {
          const C = T.curve([c, [c[0] + sx * m[0] * wide, c[1] + m[1]], [c[0] + sx * e[0] * wide, c[1] + e[1]]]);
          return T.tube(ctx, C.d, w, i === 0 ? dark : k.R, {L: k.L, ow: k.lw, spec: small ? undefined : C.part(.25, .75, 8)});
        }).join(''));
        // combed over the crown: from the parting down the hairline (high on the forehead, back over the temple) to the
        // tie, and home along the head's rim, a little outside it so the hair has some body
        const line = Array.from({length: n}, (_, i) => { const u = i / (n - 1); return T.P3(k, T.surf(37 + (far ? 25 : 41) * Math.pow(u, 1.4), sx * 84 * Math.pow(u, .85), 14.6)); });
        const a0 = Math.atan2(-TOP, 14 * Math.sin(k.yaw) * .35), e = line[n - 1], a1 = far ? Math.atan2(e[1], e[0]) : Math.atan2(c[1], c[0]);   // on the far side the hair ends at the temple
        let d = a1 - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        const rim = Array.from({length: n}, (_, i) => { const u = i / (n - 1), a = a0 + d * u, R = TOP - 1.4 * u * u; return [R * Math.cos(a), R * Math.sin(a)]; });
        const loop = [...line, ...rim.slice().reverse()], path = 'M' + pt(loop[0]) + T.smoothTail(loop) + 'Z';
        let inner = '';
        for (const u of small ? [.5] : [.34, .68]) inner += `<path d="${T.smooth(line.map((p, i) => [p[0] + (rim[i][0] - p[0]) * u, p[1] + (rim[i][1] - p[1]) * u]))}" fill="none" stroke="${k.R.core}" stroke-width="${small ? 1.2 : .9}" stroke-linecap="round"/>`;
        const knot = T.sphere(c, small ? 2.7 : 2.3, tie, k.lw * .85, {L: k.L});
        if (far) back.push(knot);
        front.push([sx * -k.yaw, T.blob(ctx, path, k.R, 7, {L: k.L, ow: k.lw * .8, inner}).svg + (far ? '' : knot)]);
      }
      return {back: back.join(''), front: front.sort((a, b) => a[0] - b[0]).map(x => x[1]).join('')};
    },
  };
};
