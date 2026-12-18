// The runtime tint, in the browser: the same maths as post.py, so the page can recolour a rendered
// frame live. base.png is the frame with skin/top/bottom/shoes in neutral grey; mask.png holds
// R = skin, G = top, B = bottom, A = 1 - shoes (fractions of the pixel). Fixed parts (gloves, face,
// outline, contact shadow) are wherever the four weights don't reach, and pass through untouched.
(function () {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const shade = (h, f) => hex(h).map(v => f < 0 ? v * (1 + f) : v + (1 - v) * f);
  const rampCloth = h => [shade(h, -0.32), hex(h), shade(h, 0.38)];
  const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

  function grad(L, s, ramp, out) {
    const [lo, mid, hi] = s, [d, m, h] = ramp;
    if (L < lo) { const k = 0.45 + 0.55 * Math.max(0, L / lo); out[0] = d[0] * k; out[1] = d[1] * k; out[2] = d[2] * k; return; }
    if (L < mid) { const t = (L - lo) / (mid - lo); for (let i = 0; i < 3; i++) out[i] = d[i] + (m[i] - d[i]) * t; return; }
    const t = Math.min(1, (L - mid) / (hi - mid)); for (let i = 0; i < 3; i++) out[i] = m[i] + (h[i] - m[i]) * t;
  }
  function multiply(L, s, ramp, out) {   // the naive alternative: colour x (light / typical light), in linear light
    const lin = v => Math.pow(v, 2.2), k = lin(L) / lin(s[1]);
    for (let i = 0; i < 3; i++) out[i] = Math.min(1, Math.pow(lin(ramp[1][i]) * k, 1 / 2.2));
  }

  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  function pixels(img) {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height);
  }

  // outfit: {flav:[shade, body, hi] hexes, top, bottom, shoes, hat (hex or null)}
  async function tintFrame(canvas, dir, stem, outfit, stops, mode = 'gradient') {
    const [b, m, h] = await Promise.all([loadImg(`${dir}/base${stem}.png`), loadImg(`${dir}/mask${stem}.png`),
      outfit.hat ? loadImg(`${dir}/hat${stem}.png`) : null]);
    const B = pixels(b), M = pixels(m), H = h ? pixels(h) : null;
    const ramps = [outfit.flav.map(hex), rampCloth(outfit.top), rampCloth(outfit.bottom), rampCloth(outfit.shoes)];
    const hatRamp = outfit.hat ? rampCloth(outfit.hat) : null;
    const f = mode === 'multiply' ? multiply : grad;
    const o = new ImageData(B.width, B.height), c = [0, 0, 0], bd = B.data, md = M.data, od = o.data;
    for (let p = 0; p < bd.length; p += 4) {
      const a = bd[p + 3];
      if (!a) continue;
      const r = bd[p] / 255, g = bd[p + 1] / 255, bl = bd[p + 2] / 255, L = lum(r, g, bl);
      const w = [md[p] / 255, md[p + 1] / 255, md[p + 2] / 255, 1 - md[p + 3] / 255];
      let tot = 0, R = 0, G = 0, Bv = 0;
      for (let k = 0; k < 4; k++) { if (w[k] < 0.004) continue; f(L, stops, ramps[k], c); R += w[k] * c[0]; G += w[k] * c[1]; Bv += w[k] * c[2]; tot += w[k]; }
      tot = Math.min(1, tot);
      R += (1 - tot) * r; G += (1 - tot) * g; Bv += (1 - tot) * bl;
      od[p] = R * 255; od[p + 1] = G * 255; od[p + 2] = Bv * 255; od[p + 3] = a;
    }
    if (H) {   // the accessory layer, tinted, laid over
      const hd = H.data;
      for (let p = 0; p < hd.length; p += 4) {
        const ha = hd[p + 3] / 255; if (!ha) continue;
        f(lum(hd[p] / 255, hd[p + 1] / 255, hd[p + 2] / 255), stops, hatRamp, c);
        const ba = od[p + 3] / 255, oa = ha + ba * (1 - ha);
        for (let i = 0; i < 3; i++) od[p + i] = (c[i] * 255 * ha + od[p + i] * ba * (1 - ha)) / oa;
        od[p + 3] = oa * 255;
      }
    }
    canvas.width = B.width; canvas.height = B.height;
    canvas.getContext('2d').putImageData(o, 0, 0);
  }
  window.NoodleTint = {tintFrame};
})();
