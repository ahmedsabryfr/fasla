/* Cloth for the prayer clothes: its colour ramp and its print, shared by the robe and drape (body.js) and the hood and
   cap (head.js). */
import {mix, ramp} from './kit.js';

/* The ramp of a soft matt cloth. kit.ramp turns a very light colour peach in the shade and pure white in the light, so a
   cream robe looks white in front and orange at the side; this one keeps the cloth's own colour and shades it with a
   quiet mauve. */
export const clothRamp = hex => ramp(hex, {over: {
  light: mix(hex, '#ffffff', .3), mid: mix(hex, '#977880', .11), core: mix(hex, '#977880', .27), rim: mix(hex, '#977880', .19)}});

// One flower: four round petals and a middle, about 5 px across.
/* c: its centre; o: {colour, centre}; rot: deg; r: its size (px, or head units on the hood) */
export function flower(c, o, rot = 0, r = 1) {
  const p = [0, 90, 180, 270].map(a => { const q = (a + rot) * Math.PI / 180; return `<circle cx="${f2(c[0] + Math.cos(q) * 1.65 * r)}" cy="${f2(c[1] + Math.sin(q) * 1.65 * r)}" r="${f2(1.45 * r)}"/>`; }).join('');
  return `<g fill="${o.colour}">${p}</g><circle cx="${f2(c[0])}" cy="${f2(c[1])}" r="${f2(1.05 * r)}" fill="${o.centre}"/>`;
}
const f2 = v => String(Math.round(v * 100) / 100);
