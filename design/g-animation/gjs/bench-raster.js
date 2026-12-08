// What it costs to turn the rig into pixels in GJS, outside the shell.
//   gjs -m bench-raster.js            (writes ../results/raster.json)
//
// Per size, over 60 different frames of a moving test animation:
//   pose   sampleAnim() (the in-between pose, including the rig's tween and skeleton solve)
//   svg    render() (pose -> SVG string)
//   pixbuf GdkPixbuf's SVG loader (librsvg underneath; what St's TextureCache and the CSS background-image use)
//   rsvg   librsvg straight onto a cairo image surface (what an St.DrawingArea would do)
//   png    encoding the pixbuf as PNG, its size, and decoding it again
// plus: memory of one cached frame (raw RGBA), the disk size of a 60 fps second of SVG and PNG, the rig's SVG size.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import GdkPixbuf from 'gi://GdkPixbuf';
import Rsvg from 'gi://Rsvg?version=2.0';
import Cairo from 'cairo';
import {N, now, stats, TEST_ANIM, LOOK, SIZES, widthFor, writeJSON, RESULTS, rssKB} from './common.js';

const FRAMES = 60;
const enc = new TextEncoder();

// warm up the JIT and the caches
for (let i = 0; i < 20; i++) N.render(N.sampleAnim(TEST_ANIM, i * 50).pose, LOOK, {idp: 'w'});

// poses and SVGs for 60 frames (one second at 60 fps)
const tPose = [], tSvg = [], svgs = [], svgsSmall = [];
for (let i = 0; i < FRAMES; i++) {
    const ms = i * 2100 / FRAMES;
    let t = now();
    const pose = N.sampleAnim(TEST_ANIM, ms).pose;
    tPose.push(now() - t);
    t = now();
    svgs.push(N.render(pose, LOOK, {idp: 'f'}));
    tSvg.push(now() - t);
    svgsSmall.push(N.render(pose, LOOK, {idp: 'f', lod: 'small'}));
}
const svgBytes = svgs.map(s => enc.encode(s));
const svgSmallBytes = svgsSmall.map(s => enc.encode(s));

function viaPixbuf(bytes, w, h) {
    const stream = Gio.MemoryInputStream.new_from_bytes(new GLib.Bytes(bytes));
    return GdkPixbuf.Pixbuf.new_from_stream_at_scale(stream, w, h, true, null);
}
function viaRsvg(bytes, w, h) {
    const handle = Rsvg.Handle.new_from_data(bytes);
    const surf = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h);
    const cr = new Cairo.Context(surf);
    const vp = new Rsvg.Rectangle({x: 0, y: 0, width: w, height: h});
    handle.render_document(cr, vp);
    cr.$dispose();
    surf.flush();
    return surf;
}

const out = {
    machine: {}, frames: FRAMES,
    rig: {
        pose_ms: stats(tPose), svg_ms: stats(tSvg),
        svg_bytes_avg: Math.round(svgBytes.reduce((a, b) => a + b.length, 0) / FRAMES),
        svg_small_bytes_avg: Math.round(svgSmallBytes.reduce((a, b) => a + b.length, 0) / FRAMES),
    },
    sizes: [],
};

// the tray icon: a 24 px head, its own drawing
{
    const tray = N.renderTray('fresh', LOOK, {idp: 't'});
    const tb = enc.encode(tray);
    const tR = [], tP = [];
    for (let i = 0; i < 60; i++) {
        let t = now(); N.renderTray(i % 2 ? 'fresh' : 'due', LOOK, {idp: 't'}); tR.push(now() - t);
        t = now(); viaPixbuf(tb, 24, 24); tP.push(now() - t);
    }
    out.tray = {svg_bytes: tb.length, svg_ms: stats(tR), pixbuf_24_ms: stats(tP), raw_kb_per_frame: +(24 * 24 * 4 / 1024).toFixed(2)};
}

for (const S of SIZES) {
    const h = S.h, w = widthFor(h);
    const small = h <= 104;
    const src = small ? svgSmallBytes : svgBytes;
    const tPix = [], tRsvg = [], tEnc = [], tDec = [], pngLen = [];
    for (let i = 0; i < FRAMES; i++) {
        let t = now();
        const pb = viaPixbuf(src[i], w, h);
        tPix.push(now() - t);
        t = now();
        viaRsvg(src[i], w, h);
        tRsvg.push(now() - t);
        t = now();
        const [ok, png] = pb.save_to_bufferv('png', ['compression'], ['6']);
        tEnc.push(now() - t);
        pngLen.push(png.length);
        t = now();
        const loader = GdkPixbuf.PixbufLoader.new_with_type('png');
        loader.write(png); loader.close(); loader.get_pixbuf();
        tDec.push(now() - t);
    }
    const raw = w * h * 4;
    const pngAvg = pngLen.reduce((a, b) => a + b, 0) / FRAMES;
    const svgAvg = src.reduce((a, b) => a + b.length, 0) / FRAMES;
    const pix = stats(tPix), rsv = stats(tRsvg);
    out.sizes.push({
        label: S.label, w, h, lod: small ? 'small' : 'full',
        pixbuf_ms: pix, rsvg_cairo_ms: rsv,
        png_encode_ms: stats(tEnc), png_decode_ms: stats(tDec),
        // a frame drawn live = in-between pose + SVG + rasterise
        live_frame_ms_avg: +(out.rig.pose_ms.avg + out.rig.svg_ms.avg + Math.min(pix.avg, rsv.avg)).toFixed(2),
        raw_kb_per_frame: +(raw / 1024).toFixed(1),
        raw_mb_per_60fps_second: +(raw * 60 / 1048576).toFixed(2),
        png_kb_avg: +(pngAvg / 1024).toFixed(1),
        png_mb_per_60fps_second: +(pngAvg * 60 / 1048576).toFixed(2),
        svg_kb_avg: +(svgAvg / 1024).toFixed(1),
        svg_mb_per_60fps_second: +(svgAvg * 60 / 1048576).toFixed(2),
    });
}

// a sample PNG of each size, to look at
const dir = GLib.build_filenamev([RESULTS, 'raster-samples']);
GLib.mkdir_with_parents(dir, 0o755);
for (const S of SIZES) viaPixbuf(svgBytes[20], widthFor(S.h), S.h).savev(`${dir}/frame20-${S.h}.png`, 'png', [], []);

const [, cpu] = GLib.file_get_contents('/proc/cpuinfo');
out.machine = {
    cpu: new TextDecoder().decode(cpu).match(/model name\s*:\s*(.*)/)[1],
    gjs: imports.system.version, librsvg: `${Rsvg.MAJOR_VERSION}.${Rsvg.MINOR_VERSION}.${Rsvg.MICRO_VERSION}`,
    gdkpixbuf: GdkPixbuf.PIXBUF_VERSION, rss_kb_end: rssKB(), date: new Date().toISOString(),
    loadavg_at_end: new TextDecoder().decode(GLib.file_get_contents('/proc/loadavg')[1]).split(' ').slice(0, 3).join(' '),
};
writeJSON(`${RESULTS}/raster.json`, out);
print(JSON.stringify(out, null, 1));
