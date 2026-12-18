// Today's answer, kept for comparison: one strand of pasta curled into a circle on the crown (the a-dots keyframes:
// wilted, normal, perky, sprung straight in a fright). Replaced by hats; shows over the hood.
module.exports = T => {
  const {f, pt, lerp, clamp} = T;
  const CURL = {
    droop: [[0, -13], [.6, -17.4], [4.8, -19.2], [8.4, -17.6], [11, -16.4], [11.8, -13.2], [11.4, -10.8], [11.2, -9.6], [10.2, -9], [9.6, -9.6]],
    norm:  [[0, -13], [-2.6, -19], [2.4, -23.6], [6.6, -21.4], [10.2, -19.4], [8.4, -14.8], [5, -15.8], [3, -16.4], [3.4, -18.6], [5.2, -18.6]],
    perky: [[0, -13], [-2.2, -20.6], [1.4, -26.4], [5.8, -25], [9.6, -23.6], [9, -18.8], [5.6, -19.6], [3.4, -20.2], [3.8, -22.4], [5.8, -22.4]],
    sprung:[[0, -13], [-.2, -17.6], [.4, -21.8], [.4, -25.6], [.4, -28.4], [1.2, -30.6], [2.8, -31.2], [3.8, -30.8], [4, -29.8], [3.4, -29.2]],
  };
  const d = (x, mood) => {
    const P = T.moodShape(CURL, mood).map(q => [q[0] + x, q[1]]);
    return `M${pt(P[0])} C${pt(P[1])} ${pt(P[2])} ${pt(P[3])} C${pt(P[4])} ${pt(P[5])} ${pt(P[6])} C${pt(P[7])} ${pt(P[8])} ${pt(P[9])}`;
  };
  return {
    key: 'curl', name: 'The curl (today)', line: 'One strand of pasta curled into a circle on the crown.',
    draw(ctx, k) {
      const x = -1.5 + Math.sin(k.yaw) * 4;
      return {front: T.tube(ctx, d(x, k.mood), k.lod ? 4.4 : 3.6, k.R, {L: k.L, ow: k.lw})};
    },
    tray(k) {
      const cm = clamp(k.mood.perk, -1, 1), cx = -1.5, up = k.mood.fright > .5 || cm > .6;
      const cd = cm < -.3 ? `M${cx} -13 Q${cx + 5} -17 ${cx + 9} -13.6` : up ? `M${cx} -13 L${cx} -19.6 Q${cx} -21.6 ${cx + 2} -21` : `M${cx} -13 Q${cx - 1} -19 ${cx + 3} -19.4 Q${cx + 6.4} -19.4 ${cx + 5} -16`;
      return {back: T.stroke2(cd, 4.4, k.SK.base, k.lw)};
    },
  };
};
