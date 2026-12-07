/* Props and comic marks drawn round the figure: sweat drops, sparkles, motion lines, arcs, the "?" noodle, the chair
   and the window. Pose data names them (pose.props [{t, ...}], pose.chair, pose.window). */
import {OUT, LIGHT, GROUND, f, pt, add, sub, mul, nrm, lerp, smooth, ramp, tube, blob, sphere} from './kit.js';
import {SKINS} from './palette.js';
const FLAV = SKINS;
export function sweat(p, s, r) {
  return `<g transform="translate(${pt(p)}) rotate(${f(r || 0)}) scale(${f(s || 1)})"><path d="M0 -5 C2.5 -1.5 3.4 .6 3.4 2 A3.4 3.4 0 0 1 -3.4 2 C-3.4 .6 -2.5 -1.5 0 -5Z" fill="#8fd6ff" stroke="#2a5a7a" stroke-width=".9"/><path d="M1.6 .4 A2 2 0 0 1 .8 3.6" fill="none" stroke="#4f9fd0" stroke-width="1" stroke-linecap="round"/><ellipse cx="-1.1" cy="1.4" rx=".8" ry="1.2" fill="#fff"/></g>`;
}
export const sparkle = (p, s = 1, c = '#fff4cf') => `<path transform="translate(${pt(p)}) scale(${f(s)})" d="M0 -6 Q.8 -.8 6 0 Q.8 .8 0 6 Q-.8 .8 -6 0 Q-.8 -.8 0 -6Z" fill="${c}"/>`;
export function prop(ctx, q) {
  switch (q.t) {
    case 'sweat': return sweat(q.p, q.s, q.r);
    case 'spark': return sparkle(q.p, q.s, q.c);
    case 'lines': return `<path d="${smooth(q.pts.length === 2 ? [q.pts[0], lerp(q.pts[0], q.pts[1], .5), q.pts[1]] : q.pts)}" fill="none" stroke="${q.c || '#d4b3bf'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`;
    case 'arc': {
      const d = smooth(q.pts), e = q.pts[q.pts.length - 1], dir = nrm(sub(e, q.pts[q.pts.length - 2])), nn = [-dir[1], dir[0]];
      const a1 = add(sub(e, mul(dir, 6)), mul(nn, 4.4)), a2 = sub(sub(e, mul(dir, 6)), mul(nn, 4.4));
      return `<g fill="none" stroke="${q.c || '#7ef0c4'}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${q.arrow ? `<path d="M${pt(a1)} L${pt(e)} L${pt(a2)}"/>` : ''}</g>`;
    }
    case 'q': {
      const x = q.p[0], y = q.p[1], d = `M${x - 9} ${y} C${x - 9} ${y - 14} ${x + 11} ${y - 14} ${x + 10} ${y} C${x + 9} ${y + 8} ${x} ${y + 7} ${x} ${y + 16}`;
      return tube(ctx, d, 6, ramp('#ffc95c', {over: FLAV.egg.over}), {ow: 2.2}) + sphere([x, y + 26], 3.6, ramp('#ffc95c', {over: FLAV.egg.over}), 2.2);
    }
  }
  return '';
}
export function chair(ctx, c, mirrored) {
  // a wooden chair seen three-quarters: seat, back, legs. c = middle of the seat's top
  const R = ramp('#c98a5a'), RD = ramp('#9a5f3a'), s = mirrored ? -1 : 1, x = c[0], y = c[1];
  const L = mirrored ? [-LIGHT[0], LIGHT[1]] : LIGHT;
  const X = v => x + s * v;
  let back = '', front = '';
  const leg = (a, b) => tube(ctx, `M${f(X(a))} ${y + 6} L${f(X(b))} ${GROUND - 2}`, 6, RD, {ow: 2.6});
  back += leg(-30, -32) + leg(16, 18);
  back += tube(ctx, `M${f(X(-30))} ${y + 2} L${f(X(-33))} ${y - 78}`, 6.5, RD, {ow: 2.6});
  back += blob(ctx, `M${f(X(-38))} ${y - 82} Q${f(X(-30))} ${y - 86} ${f(X(-24))} ${y - 82} L${f(X(-26))} ${y - 44} Q${f(X(-32))} ${y - 41} ${f(X(-38))} ${y - 44}Z`, R, 14, {ow: 2.6}).svg;
  front += leg(-22, -24) + leg(26, 28);
  front += blob(ctx, `M${f(X(-36))} ${y} L${f(X(32))} ${y} Q${f(X(36))} ${y} ${f(X(36))} ${y + 4} L${f(X(36))} ${y + 8} L${f(X(-36))} ${y + 8} Q${f(X(-40))} ${y + 8} ${f(X(-40))} ${y + 4} Q${f(X(-40))} ${y} ${f(X(-36))} ${y}Z`, R, 10, {ow: 2.6, dir: [0, -1]}).svg;
  return {back, front};
}
export function windowProp(ctx, p) {
  const x = p[0], y = p[1], w = 54, h = 62, frame = ramp('#fff2e0');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#8fd6ff" stroke="${OUT}" stroke-width="2.8"/>` +
    `<path d="M${x} ${y + h * .62} Q${x + 20} ${y + h * .5} ${x + w} ${y + h * .58} L${x + w} ${y + h} L${x} ${y + h}Z" fill="#b8e6c8"/>` +
    `<circle cx="${x + w - 15}" cy="${y + 16}" r="7" fill="#ffc95c"/>` +
    `<path d="M${x + 8} ${y + 34} q3 -3 6 0 q3 -3 6 0" fill="none" stroke="#2a3a52" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M${x + w / 2} ${y} L${x + w / 2} ${y + h} M${x} ${y + h / 2} L${x + w} ${y + h / 2}" stroke="${frame.base}" stroke-width="3.4"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="none" stroke="${OUT}" stroke-width="2.8"/>` +
    `<rect x="${x - 5}" y="${y + h}" width="${w + 10}" height="6" rx="3" fill="${frame.base}" stroke="${OUT}" stroke-width="2.6"/>`;
}
