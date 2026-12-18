// The frame baker: an animation -> PNG frames at the exact pixel size they will be shown at, plus a manifest.
// This is the piece the proposal runs in a separate process (never in the shell's main thread), once per
// animation, look and size, and caches on disk.
//
//   gjs -m bake.js <out-dir> <height-px> [fps=60] [anim=bench] [frames-limit]
//
// anim: 'bench' (the test animation in common.js) or a name from ../anims.js (the browser demos' animations, played
// through ../motion.js so GNOME gets exactly the motion the browser shows).
// Frames that draw the same picture in a row are merged (a hold costs one frame).
import GLib from 'gi://GLib';
import Rsvg from 'gi://Rsvg?version=2.0';
import Cairo from 'cairo';
import {N, now, stats, TEST_ANIM, LOOK, widthFor, cpuMs, writeJSON} from './common.js';

const [outDir, hArg, fpsArg = '60', animName = 'bench', limitArg] = ARGV;
if (!outDir || !hArg) {
    printerr('usage: gjs -m bake.js <out-dir> <height-px> [fps] [anim] [limit]');
    imports.system.exit(2);
}
const H = +hArg, W = widthFor(H), FPS = +fpsArg;

// frame source: (ms) -> {pose, opts}
let frameAt, total, loop;
if (animName === 'bench') {
    total = N.animDuration(TEST_ANIM); loop = true;
    frameAt = ms => ({pose: N.sampleAnim(TEST_ANIM, ms).pose, opts: {}});
} else {
    const M = await import('../motion.js');
    const A = await import('../anims.js');
    const anim = A.ANIMS[animName];
    if (!anim) throw new Error(`no animation ${animName}`);
    // bodyOnly: whole-body motion (breathing, hops, squash, sway) is left out of the pictures; the shell plays it as
    // a Clutter transform on the actor, so holds collapse to one picture. noGround: the shadow is its own actor.
    const C = M.compile(anim, {bodyOnly: true});
    total = M.durationOf(C);
    loop = !!anim.loop;
    frameAt = ms => { const f = M.frameAt(C, ms, {bodyOnly: true}); return {pose: f.pose, opts: {...f.opts, noGround: true}}; };
}

GLib.mkdir_with_parents(outDir, 0o755);
const n = Math.min(limitArg ? +limitArg : Infinity, Math.max(1, Math.ceil(total * FPS / 1000)));
const enc = new TextEncoder();
const cpu0 = cpuMs(), t0 = now();
const frames = [], tFrame = [];
let prevSvg = null, bytes = 0;
for (let i = 0; i < n; i++) {
    const ms = i * 1000 / FPS;
    const t = now();
    const {pose, opts} = frameAt(ms);
    const svg = N.render(pose, LOOK, {...opts, idp: 'b', lod: H <= 104 ? 'small' : undefined});
    if (svg === prevSvg) { frames[frames.length - 1].ms += 1000 / FPS; tFrame.push(now() - t); continue; }
    prevSvg = svg;
    // librsvg straight onto cairo: GdkPixbuf 2.44 hands SVGs to a sandboxed loader process (glycin), which
    // doubles the wall time
    const handle = Rsvg.Handle.new_from_data(enc.encode(svg));
    const surf = new Cairo.ImageSurface(Cairo.Format.ARGB32, W, H);
    const cr = new Cairo.Context(surf);
    handle.render_document(cr, new Rsvg.Rectangle({x: 0, y: 0, width: W, height: H}));
    cr.$dispose();
    const file = `frame-${String(frames.length).padStart(4, '0')}.png`;
    surf.writeToPNG(`${outDir}/${file}`);
    if (GLib.getenv('BAKE_SVG')) // also keep the SVG (what the studio exports today), for the shell bench
        GLib.file_set_contents(`${outDir}/${file.replace('.png', '.svg')}`, svg);
    bytes += GLib.file_get_contents(`${outDir}/${file}`)[1].length;
    frames.push({file, ms: 1000 / FPS});
    tFrame.push(now() - t);
}
const wall = now() - t0, cpu = cpuMs() - cpu0;
const manifest = {name: animName, fps: FPS, loop, total, width: W, height: H, frames: frames.map(f => ({file: f.file, ms: +f.ms.toFixed(2)}))};
writeJSON(`${outDir}/manifest.json`, manifest);
const report = {anim: animName, height: H, width: W, fps: FPS, steps: n, unique_frames: frames.length,
    bake_ms_per_step: stats(tFrame), bake_wall_ms: Math.round(wall), bake_cpu_ms: Math.round(cpu),
    disk_kb: Math.round(bytes / 1024), raw_texture_mb: +(frames.length * W * H * 4 / 1048576).toFixed(2)};
print(JSON.stringify(report));
