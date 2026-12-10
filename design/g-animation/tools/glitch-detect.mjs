#!/usr/bin/env node
/* Glitch detector for Noodle's animations: samples every animation at 60 fps through motion.js (exactly what the demos
   and the break screen play) and measures what changes from one frame to the next.

     node design/g-animation/tools/glitch-detect.mjs [--only reach,wave] [--looks dots,eyes,...] [--no-raster]
          [--out dir] [--fps 60]
     node design/g-animation/tools/glitch-detect.mjs --strip reach:2900:3200[:look[:step]] [--zoom x,y,w,h] [--png f]

   For each animation x look (two faces, the three head tops, a few outfits, the small LOD):
     pose   every joint the rig places (spine resampled to 5 points, head, solved shoulder / elbow / wrist, hip / knee /
            foot), the hand angle, head tilt / turn / pitch, the blink, and each face kit's resolved expression numbers.
            A joint jump is a frame-to-frame move several times larger than the moves around it (a pop), or a
            back-and-forth wobble while the joint is otherwise nearly still (jitter).
     shape  limb segment lengths (shoulder-elbow, elbow-wrist, hip-knee, knee-ankle): a sudden length change; elbows and
            knees that flip bend direction while clearly bent.
     discrete  everything that cannot blend and so switches in one frame: hand shape names, back / palm view, grip
            kinds, props, chair, mirrored, the face's marks and kinds (eyeKind, shutKind ...), the drawing order of the
            parts (an arm passing in front of / behind the torso), an arm's "joins the body" state.
     raster the frames as librsvg / Chrome draw them (headless Chrome, 1.5x): pixels that changed between consecutive
            frames. A pop is a frame whose change is > RATIO x the median change of the frames around it.
     loop   frame(L) against frame(0) (pose and pixels), and the wrap transition (last frame -> first) like any other.
   Writes <out>/glitches.json (every flag) and <out>/report.txt (a table per animation) and prints the report.
   Default out: design/g-animation/results/glitches/.

   --strip renders a contact strip (frames at fps between two times, labelled with ms) to a PNG via headless Chrome;
   --zoom crops every frame to a pose-space box. */
import {chromium} from '/home/ahmed-sabry/laqta-scroll-demo/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const DESIGN = path.resolve(here, '../..');
const N = await import(path.join(DESIGN, 'f-character-25d/noodle/index.js'));
const {solve} = await import(path.join(DESIGN, 'f-character-25d/noodle/skeleton.js'));
const {drawBody} = await import(path.join(DESIGN, 'f-character-25d/noodle/body.js'));
const {Ctx, curve} = await import(path.join(DESIGN, 'f-character-25d/noodle/kit.js'));
const M = await import(path.join(DESIGN, 'g-animation/motion.js'));
const {ALL_ANIMS} = await import(path.join(DESIGN, 'h-integration/takeover-anims.js'));

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const has = n => args.includes('--' + n);
const FPS = +flag('fps', 60), DT = 1000 / FPS;
// the raster pass samples K times finer than FPS: continuous motion changes K times fewer pixels per step, a pop does
// not shrink, so pops stand out of fast motion
const K = +flag('sub', 4);

export const LOOKS = {
  dots: {look: {face: 'dots', top: 'bare', outfit: 'desk'}},
  eyes: {look: {face: 'eyes', top: 'bare', outfit: 'desk'}},
  dotsHair: {look: {face: 'dots', top: 'strands', outfit: 'hoodie'}},
  eyesBow: {look: {face: 'eyes', top: 'bow', outfit: 'dungas'}},
  knitSmall: {look: {face: 'dots', top: 'bow', outfit: 'knit'}, opts: {lod: 'small'}},
};
// thresholds (stated in the report)
const T = {
  RATIO: 2.5,        // raster pop (sampled at FPS x K): change > RATIO x the local median change ...
  PX_MIN: 90,        // ... and exceeds that median by more than this many pixels (1.5x: the figure is ~300 x 390 px)
  FLOOR: 25,         // the local median never counts as less than this
  JOINT_RATIO: 3,    // joint pop: a move > JOINT_RATIO x the median move around it ...
  JOINT_MIN: 1.6,    // ... and more than this (pose px; the canvas is 200 x 250)
  LEN_MIN: 1.2,      // limb length change per frame (pose px) that counts as a pop when the neighbours change < 1/3 of it
  BEND_MIN: 12,      // deg: a bend flip counts only when both sides of it are bent at least this much
  JITTER: .25,       // px: a back-and-forth of this size on a joint that otherwise moves less than it
  FACE_RATIO: 3, FACE_MIN: .18,   // face parameter pops (in that parameter's units, normalised by its range)
};

// ---------------------------------------------------------------- per frame: the measured quantities
const R5 = pts => { const C = curve(pts); return Array.from({length: 5}, (_, i) => C.at(i / 4)); };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
const bendDeg = (a, b, c) => {
  const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
  return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) * 180 / Math.PI;
};
const isNumArr = v => Array.isArray(v) && v.every(x => typeof x === 'number');

function measure(pose, opts, cfg) {
  const L = N.resolveLook(cfg.look);
  const S = solve(pose, L.garTop, cfg.opts && cfg.opts.lod);
  const pts = {}, sc = {}, disc = {}, info = {};
  R5(pose.spine).forEach((q, i) => { pts['spine' + i] = q; });
  pts.head = pose.head;
  sc.tilt = pose.tilt || 0; sc.turn = (pose.turn || 0) * 20; sc.pitch = (pose.pitch || 0) * 30; sc.blink = (opts.blink || 0) * 10;
  for (const A of S.ARMS) {
    const a = A.a, s = a.side;
    pts['sh' + s] = A.s; pts['el' + s] = a.e; pts['wr' + s] = A.C.at(1);
    const gf = S.gloveFrame(a, A.C);
    sc['rot' + s] = gf.rot; sc['len1' + s] = dist(A.s, a.e); sc['len2' + s] = dist(a.e, A.C.at(1));
    sc['bend' + s] = bendDeg(A.s, a.e, A.C.at(1));
    const H = N.Hands.resolve(a);
    disc['hand' + s] = H.name; disc['view' + s] = H.view; disc['flip' + s] = gf.flip; info['view' + s] = `turn ${Math.round(H.turn)}`;
    disc['kind' + s] = A.kind; disc['join' + s] = A.join; disc['grip' + s] = a.grip ? (a.grip.arm ? 'arm' : a.grip.hand ? 'hand' : 'tap') : '';
  }
  for (const l of pose.legs || []) {
    const s = l.side, hip = l.hip || S.hipAt(s);
    pts['hip' + s] = hip; pts['kn' + s] = l.knee; pts['ft' + s] = l.foot;
    sc['lenT' + s] = dist(hip, l.knee); sc['lenS' + s] = dist(l.knee, l.foot); sc['kbend' + s] = bendDeg(hip, l.knee, l.foot);
    disc['dir' + s] = l.dir; disc['ground' + s] = !!l.ground;
  }
  disc.props = JSON.stringify((pose.props || []).map(q => q.t)); disc.chair = !!pose.chair; disc.mirrored = !!pose.mirrored;
  disc.acc = pose.acc || '';
  // the drawing order of the body's parts (what body.js sorts by depth)
  try {
    const {parts} = drawBody(Ctx('m_', N.DIM.ow), S, {top: L.garTop, bot: L.bot, shoes: L.shoes, SK: L.SK}, cfg.opts || {});
    parts.push({z: 29, key: 'headBack'}, {z: 40, key: 'head'}); if (pose.chair) parts.push({z: 25, key: 'seat'});
    disc.order = parts.filter(q => q.key).sort((a, b) => a.z - b.z).map(q => q.key).join(' ');
  } catch (e) { disc.order = 'ERR ' + e.message; }
  // the face, per kit: resolved numbers and the discrete fields
  const face = {};
  for (const k of Object.keys(N.FACES)) {
    const spec = pose.faceBy && pose.faceBy[k] !== undefined ? pose.faceBy[k] : pose.face;
    const E = N.FACES[k].exprOf(spec || 'neutral');
    const MW = E.markW || {};
    for (const [n, v] of Object.entries(E)) {
      if (n === 'look' || n === 'markW' || n === 'shutRamp') continue;
      if (n === 'marks') { disc[k + '.marks'] = JSON.stringify([...new Set([...v, ...Object.keys(MW)])].filter(m => (MW[m] === undefined ? 1 : MW[m]) > .004).sort()); continue; }
      if (typeof v === 'number') face[k + '.' + n] = v;
      else if (isNumArr(v)) v.forEach((x, i) => { face[k + '.' + n + i] = x; });
      else disc[k + '.' + n] = JSON.stringify(v);
    }
    const lk = spec && typeof spec === 'object' && spec.look; face[k + '.lookx'] = lk ? lk[0] / 6 : 0; face[k + '.looky'] = lk ? lk[1] / 6 : 0;
  }
  return {pts, sc, disc, face, info};
}

// ---------------------------------------------------------------- spike finding on a sequence of per-transition values
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
// d: values per transition (circular when loop). Returns [{i, v, base, ratio}] for transitions that stand out.
function spikes(d, loop, ratio, min, floor = 0) {
  const n = d.length, out = [];
  for (let i = 0; i < n; i++) {
    if (d[i] < min) continue;
    const nb = [];
    for (let j = -6; j <= 6; j++) {
      if (Math.abs(j) <= 1) continue;
      const k = i + j; if (!loop && (k < 0 || k >= n)) continue;
      nb.push(d[((k % n) + n) % n]);
    }
    const base = Math.max(median(nb), floor), r = d[i] / Math.max(base, 1e-9);
    // a pop is also bigger than both direct neighbours (else it is part of a fast move)
    const p1 = d[(i - 1 + n) % n], n1 = d[(i + 1) % n];
    const local = (!loop && i === 0 ? true : d[i] > p1 * 1.6 || d[i] > base * ratio * 1.5) && (!loop && i === n - 1 ? true : d[i] > n1 * 1.6 || d[i] > base * ratio * 1.5);
    if (r > ratio && local) out.push({i, v: d[i], base, ratio: r});
  }
  return out;
}

// ---------------------------------------------------------------- frames
export function framesOf(name, cfg, fps = FPS) {
  const A = ALL_ANIMS[name], C = M.compile(A), L = C.L, n = Math.max(1, Math.round(L * fps / 1000));
  const vb = A.viewBox ? {viewBox: A.viewBox} : {};
  const out = [];
  for (let i = 0; i < n; i++) {
    const ms = i * 1000 / fps, f = M.frameAt(C, ms, {face: cfg.look.face});
    out.push({ms, f, opts: {...f.opts, ...(cfg.opts || {}), noGround: true, ...vb}});
  }
  const end = M.frameAt(C, L, {face: cfg.look.face});
  return {A, C, L, frames: out, end};
}
const svgOf = (fr, cfg) => N.render(fr.f.pose, cfg.look, {...fr.opts, idp: 'g_'});

// ---------------------------------------------------------------- raster (headless Chrome)
let browser, launching = null;
async function newPage() {
  if (!browser || !browser.isConnected()) browser = await (launching = launching || chromium.launch({executablePath: '/usr/bin/google-chrome', headless: true}).finally(() => { launching = null; }));
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.evaluate(() => {
    window.__diff = async (svgs, W, H, reset) => {
      if (!window.__c || window.__c.width !== W || window.__c.height !== H) { window.__c = new OffscreenCanvas(W, H); window.__g = window.__c.getContext('2d', {willReadFrequently: true}); }
      const g = window.__g, out = [];
      if (reset) window.__prev = null;
      for (const s of svgs) {
        // a blob URL, revoked after drawing (data URLs stay in the image cache and the renderer grows by GBs)
        const u = URL.createObjectURL(new Blob([s], {type: 'image/svg+xml'}));
        const img = new Image(); img.src = u;
        await img.decode();
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
        URL.revokeObjectURL(u); img.src = '';
        const d = g.getImageData(0, 0, W, H).data, prev = window.__prev;
        if (prev) {
          // a pixel counts as changed when a channel moves by more than PIX (a sub-pixel slide of an edge does not)
          let n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
          for (let i = 0; i < d.length; i += 4) {
            const m = Math.max(Math.abs(d[i] - prev[i]), Math.abs(d[i + 1] - prev[i + 1]), Math.abs(d[i + 2] - prev[i + 2]));
            if (m > 90) { n++; const p = i >> 2, x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          }
          out.push({n, box: n ? [x0, y0, x1, y1] : null});
        } else out.push(null);
        window.__prev = d;
      }
      return out;
    };
  });
  return page;
}
async function getPage() { return newPage(); }
async function rasterDiffs(svgs, vb) {
  const [, , w, h] = vb.split(/[\s,]+/).map(Number), W = Math.round(w * 1.5), H = Math.round(h * 1.5);
  const out = [];
  // chunks of CHUNK frames, each on a fresh page (Chrome keeps decoded SVG images around and a renderer grows by GBs
  // otherwise); a chunk starts again from the previous chunk's last frame so no transition is lost
  for (let c = 0; c < svgs.length - 1; c += CHUNK) {
    const part = svgs.slice(c, c + CHUNK + 1);
    // a chunk is retried on a fresh page (and a fresh browser if it died) when Chrome drops it under memory pressure
    for (let tryN = 0; ; tryN++) {
      const got = [];
      let p;
      try {
        p = await newPage();
        for (let i = 0; i < part.length; i += 40) {
          const r = await p.evaluate(([s, W, H, reset]) => window.__diff(s, W, H, reset), [part.slice(i, i + 40), W, H, i === 0]);
          got.push(...(i === 0 ? r.slice(1) : r));
        }
        out.push(...got);
        break;
      } catch (e) {
        if (tryN >= 3) throw e;
        process.stderr.write(`  chunk ${c} failed (${String(e.message).split('\n')[0]}), retrying\n`);
        await new Promise(r => setTimeout(r, 2000));
      } finally { if (p) await p.context().close().catch(() => {}); }
    }
  }
  return out;   // transitions 0->1, 1->2, ...
}
const CHUNK = 240;

// ---------------------------------------------------------------- analysis of one animation x look
function analyse(name, lookKey, raster) {
  const cfg = LOOKS[lookKey], {A, C, L, frames, end} = framesOf(name, cfg);
  const loop = !!A.loop, n = frames.length;
  const meas = frames.map(fr => measure(fr.f.pose, fr.f.opts, cfg));
  const flags = [];
  const T2 = i => (i + 1) % n;   // transition i: frame i -> i + 1 (wrapping when looping)
  const nt = loop ? n : n - 1;
  const at = i => Math.round(frames[i].ms);
  const where = i => { const q = frames[i].f; return `${q.phase} k${q.key}`; };
  // joints
  for (const k of Object.keys(meas[0].pts)) {
    if (!meas.every(m => m.pts[k])) continue;
    const d = [];
    for (let i = 0; i < nt; i++) d.push(dist(meas[i].pts[k], meas[T2(i)].pts[k]));
    for (const s of spikes(d, loop, T.JOINT_RATIO, T.JOINT_MIN, .25)) flags.push({kind: 'joint pop', what: k, ms: at(s.i), at: where(s.i), size: +s.v.toFixed(2), ratio: +s.ratio.toFixed(1)});
    // jitter: direction reverses twice in a row with a move bigger than the net move over 3 frames
    for (let i = 1; i < nt - 1; i++) {
      const p0 = meas[i - 1].pts[k], p1 = meas[i].pts[k], p2 = meas[T2(i)].pts[k], p3 = meas[T2(i + 1)].pts[k];
      const a = [p1[0] - p0[0], p1[1] - p0[1]], b = [p2[0] - p1[0], p2[1] - p1[1]], c = [p3[0] - p2[0], p3[1] - p2[1]];
      const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
      const mb = Math.hypot(...b);
      if (mb > T.JITTER && dot(a, b) < 0 && dot(b, c) < 0 && dist(p0, p3) < mb * .6) flags.push({kind: 'jitter', what: k, ms: at(i), at: where(i), size: +mb.toFixed(2)});
    }
  }
  // scalars (angles in deg, lengths in px)
  for (const k of Object.keys(meas[0].sc)) {
    if (!meas.every(m => m.sc[k] !== undefined)) continue;
    const d = [];
    for (let i = 0; i < nt; i++) { let v = meas[T2(i)].sc[k] - meas[i].sc[k]; if (/^(rot|bend|kbend)/.test(k)) v = ((v % 360) + 540) % 360 - 180; d.push(Math.abs(v)); }
    const len = /^len/.test(k);
    for (const s of spikes(d, loop, len ? 3 : T.JOINT_RATIO, len ? T.LEN_MIN : (k === 'blink' ? 99 : 4), len ? .2 : .8)) flags.push({kind: len ? 'limb length pop' : 'angle pop', what: k, ms: at(s.i), at: where(s.i), size: +s.v.toFixed(2), ratio: +s.ratio.toFixed(1)});
  }
  // bends flipping direction while bent
  for (const k of Object.keys(meas[0].sc).filter(k => /^(bend|kbend)/.test(k))) {
    for (let i = 0; i < nt; i++) {
      const a = meas[i].sc[k], b = meas[T2(i)].sc[k];
      if (a === undefined || b === undefined) continue;
      if (Math.sign(a) !== Math.sign(b) && Math.abs(a) > T.BEND_MIN && Math.abs(b) > T.BEND_MIN && Math.abs(a) < 170 && Math.abs(b) < 170) flags.push({kind: 'bend flip', what: k, ms: at(i), at: where(i), size: `${a.toFixed(0)} -> ${b.toFixed(0)} deg`});
    }
  }
  // face numbers (normalised by each parameter's range over the animation)
  for (const k of Object.keys(meas[0].face)) {
    const v = meas.map(m => m.face[k]); if (v.some(x => x === undefined)) continue;
    const range = Math.max(...v) - Math.min(...v); if (range < 1e-6) continue;
    const d = []; for (let i = 0; i < nt; i++) d.push(Math.abs(v[T2(i)] - v[i]) / Math.max(range, 1));
    // a parameter that goes most of its range in one frame is a snap, whatever its neighbours do
    for (let i = 0; i < nt; i++) if (d[i] > .34 && Math.abs(v[T2(i)] - v[i]) > .3) flags.push({kind: 'face snap', what: k, ms: at(i), at: where(i), size: `${v[i].toFixed(2)} -> ${v[T2(i)].toFixed(2)}`});
  }
  // discrete switches (each one listed; whether it shows is for the raster and the eye to say)
  for (let i = 0; i < nt; i++) {
    const a = meas[i].disc, b = meas[T2(i)].disc;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
      if (/^(eyes|dots)\./.test(k) && !k.startsWith(lookKey.startsWith('eyes') ? 'eyes' : 'dots')) continue;   // the other face kit is not drawn
      const ia = meas[i].info[k], ib = meas[T2(i)].info[k];
      flags.push({kind: 'switch', what: k, ms: at(i), at: where(i), size: `${String(a[k]).slice(0, 60)}${ia ? ` (${ia})` : ''} -> ${String(b[k]).slice(0, 60)}${ib ? ` (${ib})` : ''}`});
    }
  }
  // loop seam: frame(L) == frame(0)
  let seam = null;
  if (loop) {
    const a = JSON.stringify(frames[0].f.pose) + JSON.stringify(frames[0].f.opts), b = JSON.stringify(end.pose) + JSON.stringify(end.opts);
    const m0 = meas[0], mE = measure(end.pose, end.opts, cfg);
    let worst = 0; for (const k of Object.keys(m0.pts)) if (mE.pts[k]) worst = Math.max(worst, dist(m0.pts[k], mE.pts[k]));
    seam = {exact: a === b, joint: +worst.toFixed(3), body: JSON.stringify(frames[0].f.body) === JSON.stringify(end.body)};
    if (!seam.exact) flags.push({kind: 'loop seam', what: 'frame(L) != frame(0)', ms: Math.round(L), at: 'end', size: `${seam.joint} px`});
  }
  // body transform (tracks): spikes in its frame-to-frame change
  for (const k of ['tx', 'ty', 'rot', 'sx', 'sy']) {
    const sc = k === 'sx' || k === 'sy' ? 200 : 1, d = [];
    for (let i = 0; i < nt; i++) d.push(Math.abs(frames[T2(i)].f.body[k] - frames[i].f.body[k]) * sc);
    for (const s of spikes(d, loop, 4, 1.5, .3)) flags.push({kind: 'body pop', what: 'body.' + k, ms: at(s.i), at: where(s.i), size: +s.v.toFixed(2), ratio: +s.ratio.toFixed(1)});
  }
  return {name, look: lookKey, L, loop, n, frames, cfg, flags, seam, raster: null, meas};
}

async function addRaster(R) {
  const sub = framesOf(R.name, R.cfg, FPS * K).frames;
  const svgs = sub.map(fr => svgOf(fr, R.cfg));
  if (R.loop) svgs.push(svgs[0]);
  const vb = sub[0].opts.viewBox || '0 -12 200 262';
  const d = await rasterDiffs(svgs, vb), n = d.map(x => x.n);
  R.raster = {n, max: Math.max(...n), median: median(n), sub: K};
  const blinkI = new Set(); sub.forEach((fr, i) => { const j = (i + 1) % sub.length; if ((fr.f.opts.blink || 0) !== (sub[j].f.opts.blink || 0)) blinkI.add(i); });
  R.raster.pops = spikes(n, R.loop, T.RATIO, 0, T.FLOOR).filter(s => s.v - s.base > T.PX_MIN).map(s => {
    const fr = sub[s.i], j = (s.i + 1) % sub.length;
    return {ms: +fr.ms.toFixed(1), at: `${fr.f.phase} k${fr.f.key}`, px: s.v, base: s.base, ratio: +s.ratio.toFixed(1), box: d[s.i].box && d[s.i].box.map(v => Math.round(v / 1.5)), blink: blinkI.has(s.i), fromHold: false, to: +sub[j].ms.toFixed(1)};
  });
  if (R.loop) R.raster.seamPx = n[n.length - 1];
  return R;
}

// ---------------------------------------------------------------- contact strips
export async function strip(spec, file, zoom) {
  const [name, a, b, lookKey = 'dots', step = 1] = spec.split(':');
  const cfg = LOOKS[lookKey] || LOOKS.dots, {A, frames} = framesOf(name, cfg);
  const i0 = Math.max(0, Math.floor(+a / DT)), i1 = Math.min(frames.length - 1, Math.ceil(+b / DT));
  const vb = zoom ? zoom.split(',').join(' ') : (A.viewBox || '0 -12 200 262');
  const [, , vw, vh] = vb.split(/[\s,]+/).map(Number), H = zoom ? 260 : 300, Wd = Math.round(H * vw / vh);
  const cells = [];
  for (let i = i0; i <= i1; i += +step) {
    const fr = frames[i], svg = N.render(fr.f.pose, cfg.look, {...fr.opts, viewBox: vb, idp: 'c' + i + '_'});
    cells.push(`<figure><div style="width:${Wd}px;height:${H}px">${svg.replace('<svg ', `<svg width="${Wd}" height="${H}" `)}</div><figcaption>${Math.round(fr.ms)} ms · ${fr.f.phase} k${fr.f.key}</figcaption></figure>`);
  }
  const p = await getPage();
  const cols = Math.min(cells.length, Math.max(4, Math.floor(1800 / (Wd + 8))));
  await p.setViewportSize({width: cols * (Wd + 8) + 16, height: 400});
  await p.setContent(`<html><body style="margin:8px;background:#fff;font:12px system-ui"><h3 style="margin:0 0 6px">${name} · ${lookKey} · ${a}-${b} ms</h3><div style="display:grid;grid-template-columns:repeat(${cols},${Wd}px);gap:8px">${cells.join('')}</div></body></html>`);
  await p.addStyleTag({content: 'figure{margin:0}figcaption{text-align:center;color:#555}'});
  await p.screenshot({path: file, fullPage: true});
  await p.close();
  return file;
}

// ---------------------------------------------------------------- the report
const explainedSwitch = f => /^(eyes|dots)\.(marks|eyeKind|shutKind)$/.test(f.what) ? false : null;
function report(results) {
  const by = {};
  for (const R of results) (by[R.name] = by[R.name] || []).push(R);
  const lines = [];
  lines.push(`Noodle animation glitch report (${FPS} fps; raster sampled at ${FPS * K} fps). Raster pop: a step that changes > ${T.RATIO}x the local median of changed pixels and > ${T.PX_MIN} px more than it (1.5x scale; blinks listed apart). Joint pop: > ${T.JOINT_RATIO}x local median and > ${T.JOINT_MIN} px.`);
  lines.push('');
  lines.push('animation   | looks | worst raster jump (x median, px, ms, look) | raster pops | joint/len/bend pops | face snaps | switches | loop seam (frame L vs 0; wrap px)');
  lines.push('-'.repeat(150));
  for (const [name, Rs] of Object.entries(by)) {
    let worst = null, pops = 0, jp = 0, fs = 0, sw = 0, seam = [];
    for (const R of Rs) {
      if (R.raster) for (const p of R.raster.pops) { if (p.blink || p.fromHold) continue; pops++; if (!worst || p.ratio > worst.ratio) worst = {...p, look: R.look}; }
      jp += R.flags.filter(f => /pop|flip|jitter/.test(f.kind)).length; fs += R.flags.filter(f => f.kind === 'face snap').length;
      sw += R.flags.filter(f => f.kind === 'switch').length;
      if (R.loop) seam.push(R.seam.exact ? 'exact' : `${R.seam.joint}px`);
    }
    // the worst ordinary frame jump (ratio of the largest change to the median change) when there is no pop
    let wr = 0, wrInfo = '';
    for (const R of Rs) if (R.raster) { const med = Math.max(R.raster.median, T.FLOOR); const r = R.raster.max / med; if (r > wr) { wr = r; wrInfo = `${R.raster.max}px`; } }
    const seamPx = Rs.filter(R => R.raster && R.raster.seamPx !== undefined).map(R => R.raster.seamPx);
    lines.push(`${name.padEnd(11)} | ${String(Rs.length).padEnd(5)} | ${(worst ? `${worst.ratio}x ${worst.px}px @${worst.ms} ${worst.look}` : `none (max/median ${wr.toFixed(1)}x, ${wrInfo})`).padEnd(42)} | ${String(pops).padEnd(11)} | ${String(jp).padEnd(19)} | ${String(fs).padEnd(10)} | ${String(sw).padEnd(8)} | ${Rs[0].loop ? `${[...new Set(seam)].join(',')}; wrap ${seamPx.length ? Math.max(...seamPx) : '-'}px` : 'not a loop'}`);
  }
  lines.push('');
  for (const [name, Rs] of Object.entries(by)) {
    lines.push(`== ${name}`);
    const seen = new Set();
    for (const R of Rs) {
      for (const p of (R.raster ? R.raster.pops : [])) lines.push(`  [${R.look}] raster ${p.blink ? '(blink) ' : ''}${p.fromHold ? '(from hold) ' : ''}@${p.ms}->${p.to} ${p.at}: ${p.px}px (${p.ratio}x median ${p.base}) box ${JSON.stringify(p.box)}`);
      for (const f of R.flags) {
        const key = `${f.kind}|${f.what}|${f.ms}|${f.size}`;
        if (seen.has(key)) continue; seen.add(key);
        lines.push(`  [${R.look}] ${f.kind} ${f.what} @${f.ms} ${f.at}: ${f.size}${f.ratio ? ` (${f.ratio}x)` : ''}`);
      }
    }
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- main
const isMain = process.argv[1] && path.resolve(process.argv[1]) === url.fileURLToPath(import.meta.url);
if (isMain) {
  try {
    if (flag('strip')) {
      const f = await strip(flag('strip'), flag('png', '/tmp/strip.png'), flag('zoom'));
      console.log(f);
    } else {
      const only = flag('only') ? flag('only').split(',') : Object.keys(ALL_ANIMS);
      const looks = flag('looks') ? flag('looks').split(',') : Object.keys(LOOKS);
      const out = flag('out', path.join(DESIGN, 'g-animation/results/glitches'));
      fs.mkdirSync(out, {recursive: true});
      const tasks = [];
      for (const name of only) for (const lk of looks) tasks.push([name, lk]);
      const results = new Array(tasks.length);
      let next = 0;
      // a few Chrome pages decode in parallel while this thread renders the next animation's frames
      const worker = async () => {
        while (next < tasks.length) {
          const ti = next++, [name, lk] = tasks[ti];
          const R = analyse(name, lk);
          if (!has('no-raster')) await addRaster(R);
          results[ti] = R;
          process.stderr.write(`${name} ${lk}: ${R.flags.length} flags, ${R.raster ? R.raster.pops.length : '-'} raster pops\n`);
        }
      };
      await Promise.all(Array.from({length: +flag('jobs', 6)}, worker));
      const txt = report(results);
      fs.writeFileSync(path.join(out, 'report.txt'), txt + '\n');
      fs.writeFileSync(path.join(out, 'glitches.json'), JSON.stringify(results.map(R => ({name: R.name, look: R.look, L: R.L, loop: R.loop, frames: R.n, seam: R.seam, flags: R.flags,
        raster: R.raster && {max: R.raster.max, median: R.raster.median, seamPx: R.raster.seamPx, pops: R.raster.pops, n: R.raster.n}})), null, 1));
      console.log(txt);
    }
  } finally { if (browser) await Promise.race([browser.close(), new Promise(r => setTimeout(r, 3000))]); }
  process.exit(0);
}
