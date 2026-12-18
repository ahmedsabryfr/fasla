// Nothing on top: a clean round head with a better highlight (a rim of light along the crown and a second glint).
// No mood signal: the face and the head's squash carry it alone. Nothing to hide under a hat or the hood.
module.exports = T => {
  const {f} = T;
  return {
    key: 'bare', name: 'Bare', line: 'Nothing on top: a clean round head with a crisp rim of light along the crown.',
    draw(ctx, k) {
      // a thin crescent of rim light along the top of the crown (from 11 to 1 o'clock), fattest at the top, plus a
      // second small glint beside the main highlight: together they make the bare dome read as glossy pasta.
      // In screen space (it is light, not a mark on the scalp), so it stays put when he turns.
      const n = 14, A0 = 236, A1 = 304, ro = 12.4, w = k.lod ? 1.9 : 1.5, out = [], inn = [];
      for (let i = 0; i <= n; i++) {
        const a = (A0 + (A1 - A0) * i / n) * Math.PI / 180, t = Math.sin(Math.PI * i / n);
        out.push([ro * Math.cos(a), ro * Math.sin(a)]); inn.push([(ro - w * t) * Math.cos(a), (ro - w * t) * Math.sin(a)]);
      }
      const d = 'M' + [...out, ...inn.reverse()].map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
      let s = `<path d="${d}" fill="${k.SK.spec}" opacity=".8"/>`;
      if (!k.lod) s += `<circle cx="-1.6" cy="-10.4" r=".75" fill="${k.SK.spec}" opacity=".9"/>`;
      return {front: s};
    },
    tray(k) {
      return {front: `<path d="M-9.6 -6.4 Q-7 -10.6 -1.4 -11.6" fill="none" stroke="${k.SK.spec}" stroke-width="1.8" stroke-linecap="round" opacity=".9"/>`};
    },
  };
};
