#!/usr/bin/env node
/* Measures the live Noodle demos in headless Chrome.

     node design/g-animation/tools/measure-browser.mjs [baseUrl] [--secs 5] [--only wave]

   baseUrl defaults to http://100.94.51.7:38575/ (a static server for design/). For each demo, smooth mode, one demo on
   the page at a time: desktop (1280 x 900) and phone (390 x 844, DPR 3), each at normal speed and with the CPU
   throttled 4x (CDP Emulation.setCPUThrottlingRate, a stand-in for a weak laptop). Records:
     fps (animation frames per second), frame interval p50 / p95 / max, new drawings per second (frames whose pose
     changed; the rest only move the body transform), draw ms (frameAt + rig render + innerHTML swap, avg / p95), the
     cost of a reused frame, and the browser's own per-frame cost from a devtools.timeline trace (style recalc, layout,
     pre-paint, paint, layerize / commit, on the renderer main thread).
   Then the alternative: pre-render a whole loop to images once (SVG string -> Blob URL -> decoded <img>) and swap them
   (img.src per frame, and drawImage of ImageBitmaps on a canvas), with its up-front cost and memory.

   Writes design/g-animation/results/browser.json and prints a summary. Headless Chrome is not vsynced to a real
   display: its rAF rate is what this machine's headless compositor gives, and is reported as measured. */
import {chromium} from '/home/ahmed-sabry/laqta-scroll-demo/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const BASE = (args.find(a => /^https?:/.test(a)) || 'http://100.94.51.7:38575/').replace(/\/?$/, '/');
const SECS = +flag('secs', 5);
const ONLY = flag('only', null);
const DEMOS = ONLY ? [ONLY] : ['idle', 'idleLite', 'wave', 'reach', 'celebrate'];
const VIEWS = {desktop: {viewport: {width: 1280, height: 900}, deviceScaleFactor: 1}, phone390: {viewport: {width: 390, height: 844}, deviceScaleFactor: 3, isMobile: true, hasTouch: true}};
const THROTTLES = [1, 4];

const q = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + .5))]; };
const avg = arr => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0);
const r2 = x => Math.round(x * 100) / 100;

// sum the renderer main thread's rendering work in a devtools.timeline trace
const RENDER_EVENTS = {UpdateLayoutTree: 'style', Layout: 'layout', PrePaint: 'prePaint', Paint: 'paint', Layerize: 'layerize', Commit: 'commit', 'ParseHTML': 'parseHTML', 'HitTest': 'hitTest'};
function summariseTrace(buf, frames) {
  const ev = JSON.parse(buf.toString()).traceEvents || [];
  const names = {};
  for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') names[e.pid + ':' + e.tid] = e.args.name;
  const main = Object.entries(names).filter(([, n]) => n === 'CrRendererMain').map(([k]) => k);
  const sums = {};
  for (const e of ev) {
    if (e.ph !== 'X' || !RENDER_EVENTS[e.name] || !main.includes(e.pid + ':' + e.tid)) continue;
    sums[RENDER_EVENTS[e.name]] = (sums[RENDER_EVENTS[e.name]] || 0) + (e.dur || 0) / 1000;
  }
  const per = {};
  for (const [k, v] of Object.entries(sums)) per[k] = r2(v / Math.max(1, frames));
  per.total = r2(Object.values(sums).reduce((s, x) => s + x, 0) / Math.max(1, frames));
  return per;
}

async function measureDemo(browser, demo, view, throttle) {
  const ctx = await browser.newContext({...VIEWS[view], reducedMotion: 'no-preference'});
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${BASE}g-animation/demo-test.html?only=${demo}&mode=smooth&trace=1${demo === 'idleLite' ? '&bodyOnly=1' : ''}`);
  await page.waitForFunction(() => window.__noodleDemos && window.__noodleDemos.length && window.__noodleDemos[0].frames > 5);
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: throttle});
  await page.waitForTimeout(1000);                      // warm up (JIT, caches) at this throttle
  await cdp.send('Performance.enable');
  const m0 = await cdp.send('Performance.getMetrics');
  await page.evaluate(() => { window.__noodleTrace.length = 0; });
  await browser.startTracing(page, {categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline']});
  await page.waitForTimeout(SECS * 1000);
  const traceBuf = await browser.stopTracing();
  const m1 = await cdp.send('Performance.getMetrics');
  const samples = await page.evaluate(() => window.__noodleTrace.slice());
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: 1});
  await ctx.close();

  const drawn = samples.filter(s => s.drawn), reused = samples.filter(s => !s.drawn);
  const ts = samples.map(s => s.t), iv = ts.slice(1).map((t, i) => t - ts[i]);
  const span = ts.length > 1 ? ts[ts.length - 1] - ts[0] : 1;
  const metric = (m, n) => (m.metrics.find(x => x.name === n) || {}).value || 0;
  const dm = n => (metric(m1, n) - metric(m0, n)) * 1000 / Math.max(1, samples.length);   // s -> ms per frame
  return {
    demo, view, cpuThrottle: throttle, seconds: SECS, frames: samples.length,
    fps: r2((samples.length - 1) * 1000 / span),
    intervalMs: {p50: r2(q(iv, .5)), p95: r2(q(iv, .95)), max: r2(Math.max(0, ...iv))},
    framesOver20ms: iv.filter(x => x > 20).length,
    newDrawingsPerSec: r2(drawn.length * 1000 / span),
    // frameAt + rig render + innerHTML swap, for frames that drew a new SVG; and the cost of a frame that only moved the
    // body transform (pose unchanged)
    drawMs: {avg: r2(avg(drawn.map(s => s.ms))), p95: r2(q(drawn.map(s => s.ms), .95))},
    reusedFrameMs: {avg: r2(avg(reused.map(s => s.ms))), count: reused.length},
    browserPerFrameMs: summariseTrace(traceBuf, samples.length),
    cdpPerFrameMs: {script: r2(dm('ScriptDuration')), style: r2(dm('RecalcStyleDuration')), layout: r2(dm('LayoutDuration')), task: r2(dm('TaskDuration'))},
    errors,
  };
}

// the alternative: render every frame of a loop once to an image, then only swap images
async function measurePrerender(browser, demo, view, throttle) {
  const ctx = await browser.newContext({...VIEWS[view]});
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.goto(`${BASE}g-animation/demo-test.html?only=${demo}&mode=old`);
  await page.waitForFunction(() => window.__controllers && window.__controllers.length);
  await page.evaluate(() => window.__controllers.forEach(c => c.pause()));
  await cdp.send('Emulation.setCPUThrottlingRate', {rate: throttle});
  const res = await page.evaluate(async ({demo, secs}) => {
    const {render} = await import('/f-character-25d/noodle/index.js');
    const {ANIMS} = await import('/g-animation/anims.js');
    const {compile, frameAt} = await import('/g-animation/motion.js');
    const A = ANIMS[demo], C = compile(A), vb = A.viewBox ? {viewBox: A.viewBox} : {};
    const n = Math.round(C.L * 60 / 1000), dpr = devicePixelRatio, cssH = 250, cssW = Math.round(cssH * 200 / 262);
    let rig = 0, bytes = 0;
    const t0 = performance.now(), urls = [];
    for (let i = 0; i < n; i++) {
      const a = performance.now(), f = frameAt(C, i * 1000 / 60), svg = render(f.pose, 'desk', {...f.opts, idp: 'p_', ...vb});
      rig += performance.now() - a; bytes += svg.length;
      urls.push(URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'})));
    }
    const t1 = performance.now();
    const imgs = urls.map(u => { const im = new Image(cssW, cssH); im.src = u; return im; });
    await Promise.all(imgs.map(im => im.decode()));
    const t2 = performance.now();
    const bitmaps = await Promise.all(imgs.map(im => createImageBitmap(im, {resizeWidth: cssW * dpr, resizeHeight: cssH * dpr})));
    const t3 = performance.now();
    // playback 1: swap <img> src (decoded images are cached by URL)
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;background:#fff;z-index:9';
    const img = new Image(cssW, cssH); host.appendChild(img); document.body.appendChild(host);
    const play = draw => new Promise(res => {
      const ts = [], cost = []; let i = 0; const end = performance.now() + secs * 1000;
      const step = now => { const a = performance.now(); draw(i++ % n); cost.push(performance.now() - a); ts.push(now); if (now < end) requestAnimationFrame(step); else res({ts, cost}); };
      requestAnimationFrame(step);
    });
    const P1 = await play(i => { img.src = urls[i]; });
    host.textContent = '';
    const cv = document.createElement('canvas'); cv.width = cssW * dpr; cv.height = cssH * dpr; cv.style.cssText = `width:${cssW}px;height:${cssH}px`;
    host.appendChild(cv); const g = cv.getContext('2d');
    const P2 = await play(i => { g.clearRect(0, 0, cv.width, cv.height); g.drawImage(bitmaps[i], 0, 0); });
    host.remove();
    const stat = P => { const iv = P.ts.slice(1).map((t, i) => t - P.ts[i]).sort((a, b) => a - b); return {fps: Math.round((P.ts.length - 1) * 100000 / (P.ts[P.ts.length - 1] - P.ts[0])) / 100, p95IntervalMs: Math.round(iv[Math.floor(iv.length * .95)] * 100) / 100, swapMsAvg: Math.round(P.cost.reduce((s, x) => s + x, 0) / P.cost.length * 1000) / 1000}; };
    return {frames: n, loopMs: C.L, svgMB: Math.round(bytes / 1e4) / 100, prerenderMs: {rig: Math.round(rig), blobs: Math.round(t1 - t0 - rig), decode: Math.round(t2 - t1), bitmaps: Math.round(t3 - t2), total: Math.round(t3 - t0)},
      bitmapMB: Math.round(n * cssW * dpr * cssH * dpr * 4 / 1e4) / 100, imgSwap: stat(P1), canvasDraw: stat(P2), dpr};
  }, {demo, secs: Math.min(SECS, 3)});
  await ctx.close();
  return {demo, view, cpuThrottle: throttle, ...res};
}

const browser = await chromium.launch({executablePath: '/usr/bin/google-chrome', headless: true});
const version = browser.version();
const live = [], pre = [];
for (const view of Object.keys(VIEWS)) for (const th of THROTTLES) for (const demo of DEMOS) {
  const r = await measureDemo(browser, demo, view, th); live.push(r);
  console.log(`${view.padEnd(8)} x${th} ${demo.padEnd(9)} ${String(r.fps).padStart(6)} fps  interval p50 ${r.intervalMs.p50} p95 ${r.intervalMs.p95} max ${r.intervalMs.max}  new drawings ${r.newDrawingsPerSec}/s  draw ${r.drawMs.avg} ms (p95 ${r.drawMs.p95})  reused ${r.reusedFrameMs.avg} ms  browser ${r.browserPerFrameMs.total} ms/frame${r.errors.length ? '  ERR ' + r.errors.join('; ') : ''}`);
}
for (const view of Object.keys(VIEWS)) for (const th of THROTTLES) for (const demo of (ONLY ? [ONLY] : ['wave', 'reach'])) {
  const r = await measurePrerender(browser, demo, view, th); pre.push(r);
  console.log(`prerender ${view.padEnd(8)} x${th} ${demo.padEnd(6)} ${r.frames} frames: up front ${r.prerenderMs.total} ms (rig ${r.prerenderMs.rig}, decode ${r.prerenderMs.decode}), ${r.bitmapMB} MB bitmaps; img swap ${r.imgSwap.fps} fps ${r.imgSwap.swapMsAvg} ms; canvas ${r.canvasDraw.fps} fps ${r.canvasDraw.swapMsAvg} ms`);
}
await browser.close();

const out = {
  when: new Date().toISOString(), chrome: version, headless: true, base: BASE, secondsPerRun: SECS,
  note: 'Headless Chrome is not vsynced to a real display; fps is the rate requestAnimationFrame ran at here. "frames" are the smooth demo\'s animation frames; a frame either draws a new SVG (frameAt + render + innerHTML) or, when the pose is unchanged, only moves the body CSS transform. browserPerFrameMs sums devtools.timeline events on the renderer main thread (style, layout, pre-paint, paint, layerize, commit) divided by frames; raster and GPU work on other threads are not included.',
  live, prerender: pre,
};
fs.mkdirSync(path.join(here, '..', 'results'), {recursive: true});
fs.writeFileSync(path.join(here, '..', 'results', 'browser.json'), JSON.stringify(out, null, 2));
console.log('wrote', path.join(here, '..', 'results', 'browser.json'));
