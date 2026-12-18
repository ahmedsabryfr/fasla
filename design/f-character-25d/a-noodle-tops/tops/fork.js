// The fork: a tiny fork stuck upright in his crown like a flag, a twirl of noodle wound round its tines.
// Mood: perky stands it bolt upright, neutral leans jaunty, wilted tips it right over to one side, panic stands it
// straight and wobbling (two little shake marks). hair.twirlOnly draws the alternative: no fork, just the twirl lifted
// as if on an invisible fork, its strand rising out of his crown.
module.exports = T => {
  const {f, clamp} = T;
  const STEEL = '#cfcadb';
  // [lean (deg, + = to screen right), lift, wobble]
  const POSE = {norm: [9, 0, 0], perky: [-3, .6, 0], droop: [64, -.6, 0], sprung: [0, 1.2, 1], tight: [2, 0, 0]};

  function fork(ctx, k, o = {}) {
    const small = k.lod === 'small', twirlOnly = !!k.hair.twirlOnly;
    const [lean, lift, wob] = T.moodShape(POSE, k.mood);
    // rooted on the crown, a little forward: moves with the nod; the lean also follows the turn a touch
    const root = T.P3(k, T.surf(5, 0, 13.4));
    const ang = lean + Math.sin(k.yaw) * 6;
    const L = T.rotv(k.L, -ang);                          // light in the fork's own (rotated) space
    const R = T.ramp(STEEL), N = k.R, sc = .92;
    const spread = Math.max(.35, Math.abs(Math.cos(k.yaw * 1.4)));
    const lw = k.lw, ow = lw * (small ? .9 : .8);
    const wN = small ? 2.6 : 1.9;
    // twirl: three loops round the tines (back halves, then the fork, then front halves)
    const yT = -10.6 - lift, loops = [[yT + 1.5, 3.3, 1.5, -14], [yT + .2, 3.8, 1.7, 12], [yT - 1.3, 3.1, 1.4, -8]];
    const arc = ([yc, rx, ry, rot], front) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI * i / 10, x = -rx * Math.cos(a), y = (front ? 1 : -1) * ry * Math.sin(a);
        const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
        pts.push([x * c - y * s, yc + x * s + y * c]);
      }
      return T.curve(pts).d;
    };
    const groove = {L, ow: lw * (small ? .7 : .55), line: T.mix(T.OUT, N.core, .3)};
    let back = '', mid = '', front = '';
    for (const lp of loops) back += T.tube(ctx, arc(lp, false), wN, N, groove);
    if (!twirlOnly) {
      // handle into the head, the neck, the tines
      mid += T.tube(ctx, `M0 1.5 L0 -6.4`, small ? 2 : 1.5, R, {L, ow});
      const head = `M-.9 -6.2 C-.9 -7.4 ${f(-2.3 * spread)} -7.6 ${f(-2.3 * spread)} -9.2 L${f(2.3 * spread)} -9.2 C${f(2.3 * spread)} -7.6 .9 -7.4 .9 -6.2Z`;
      mid += T.blob(ctx, head, R, 3, {L, ow}).svg;
      const nt = small ? 2 : 3, tw = small ? 1.3 : .9;
      for (let i = 0; i < nt; i++) {
        const x = (nt === 2 ? (i ? 1.2 : -1.2) : (i - 1) * 1.6) * spread;
        mid += T.tube(ctx, `M${f(x)} -9 L${f(x)} ${f(-15.8 - lift * .3)}`, tw, R, {L, ow: ow * .8});
      }
    } else {
      // the strand rising out of his crown into the twirl
      mid += T.tube(ctx, T.curve([[0, 1], [.8, -2.6], [-.6, -5.6], [.4, -8.2]]).d, wN, N, {L, ow: lw});
    }
    for (const lp of loops) front += T.tube(ctx, arc(lp, true), wN, N, groove);
    // the loose end, hanging off the twirl
    const hang = twirlOnly ? [[3.4, yT - 1.4], [4.6, yT - 2.6], [5, yT - 4]] : [[3.9, yT + 2.2], [4.2, yT + 4], [4, yT + 5.6]];
    front += T.tube(ctx, T.curve([[twirlOnly ? 2.4 : 3.2, yT + (twirlOnly ? -1 : .8)], ...hang]).d, wN, N, {L, ow: lw});
    // panic: shake marks either side
    let marks = '';
    if (wob > .05) {
      // two light shake arcs each side of the twirl (cream, so they read on the dark stage and on the head)
      const op = clamp(wob);
      for (const sx of [-1, 1]) for (const [dx, h] of [[6, 2.4], [8, 1.8]]) {
        const x = sx * dx;
        marks += `<path d="M${f(x)} ${f(yT - 1 - h)} Q${f(x + sx * 1.2)} ${f(yT - 1)} ${f(x)} ${f(yT - 1 + h)}" fill="none" stroke="#fff2e0" stroke-width="${f(lw * .8)}" stroke-linecap="round" opacity="${f(op)}"/>`;
      }
    }
    const g = s => `<g transform="translate(${f(root[0])} ${f(root[1])}) rotate(${f(ang)}) scale(${sc})">${s}</g>`;
    return g(back + mid + front + marks);
  }

  return {
    key: 'fork', name: 'Fork in the twirl', line: 'A tiny fork stuck in his crown like a flag, a twirl of noodle round its tines.',
    draw(ctx, k) { return {front: fork(ctx, k)}; },
    // no tray(): the icon has only ~3.5 px above his crown, and a fork there (tried: three tines on a stem, leaning
    // with mood) is cropped to a grey stub that reads as a plug, not a fork. The icon falls back to the bare head.
  };
};
