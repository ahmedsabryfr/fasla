// Noodle animation bench, run ONLY inside a throwaway headless GNOME Shell started by ../run-headless.sh
// (its own D-Bus, HOME, runtime dir and in-memory settings; it never sees the desktop session).
// It measures, inside a real shell: texture upload, frame swapping at 60 fps, the old CSS background-image swap,
// drawing live per frame, Clutter transforms, and the hybrid (frames + transforms). Results -> $NOODLE_BENCH_OUT.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GdkPixbuf from 'gi://GdkPixbuf';
import Rsvg from 'gi://Rsvg?version=2.0';
import Cairo from 'cairo';
import System from 'system';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const env = k => GLib.getenv(k);
const now = () => GLib.get_monotonic_time() / 1000;
const wait = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return GLib.SOURCE_REMOVE; }));
const log = m => printerr(`[noodle-bench] ${m}`);

function stats(xs) {
    if (!xs.length) return null;
    const s = xs.slice().sort((a, b) => a - b);
    const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    return {n: s.length, avg: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3), p50: +q(.5).toFixed(3),
        p95: +q(.95).toFixed(3), max: +s[s.length - 1].toFixed(3)};
}
function cpuMs() {
    const f = new TextDecoder().decode(GLib.file_get_contents('/proc/self/stat')[1]).split(') ')[1].split(' ');
    return (+f[11] + +f[12]) * 10;
}
function rssMB() {
    return +(+new TextDecoder().decode(GLib.file_get_contents('/proc/self/status')[1]).match(/VmRSS:\s+(\d+)/)[1] / 1024).toFixed(1);
}

// paint timestamps of the stage while fn runs for ms; returns fps, frame intervals, CPU % of one core
async function measure(ms, start, stop) {
    const stamps = [];
    const id = global.stage.connect('after-paint', () => stamps.push(now()));
    await wait(300); // settle
    stamps.length = 0;
    const c0 = cpuMs(), t0 = now();
    start();
    await wait(ms);
    stop();
    const t1 = now(), c1 = cpuMs();
    global.stage.disconnect(id);
    const iv = stamps.slice(1).map((t, i) => t - stamps[i]);
    return {
        fps: +(Math.max(0, stamps.length - 1) / ((stamps[stamps.length - 1] - stamps[0]) / 1000 || 1)).toFixed(1),
        interval_ms: stats(iv), slow_frames: iv.filter(x => x > 25).length,
        cpu_pct_one_core: +(100 * (c1 - c0) / (t1 - t0)).toFixed(1),
    };
}

function loadFrames(dir) {
    const m = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(`${dir}/manifest.json`)[1]));
    return m;
}

function cogl() {
    return global.stage.context.get_backend().get_cogl_context();
}
// one St.ImageContent per frame from a pixbuf; returns ms to decode and to upload
function makeContent(pb, ctx) {
    const c = St.ImageContent.new_with_preferred_size(pb.width, pb.height);
    const fmt = pb.has_alpha ? Cogl.PixelFormat.RGBA_8888 : Cogl.PixelFormat.RGB_888;
    c.set_data(ctx, pb.get_pixels(), fmt, pb.width, pb.height, pb.rowstride);
    return c;
}

export default class NoodleBench extends Extension {
    enable() {
        if (Main.layoutManager._startingUp)
            Main.layoutManager.connect('startup-complete', () => this._run());
        else
            this._run();
    }

    disable() {}

    async _run() {
        const out = {shell: Config.PACKAGE_VERSION, started: new Date().toISOString(), tests: {}, notes: []};
        const save = () => GLib.file_set_contents(env('NOODLE_BENCH_OUT'), JSON.stringify(out, null, 2));
        try {
            await wait(1500);
            Main.overview.hide();
            await wait(800);
            out.available = {
                'St.DrawingArea': typeof St.DrawingArea, 'St.ImageContent': typeof St.ImageContent,
                'Clutter.Canvas': typeof Clutter.Canvas, 'Clutter.Image': typeof Clutter.Image,
                'Clutter.ShaderEffect': typeof Clutter.ShaderEffect, 'Clutter.OffscreenEffect': typeof Clutter.OffscreenEffect,
                'Clutter.Timeline': typeof Clutter.Timeline, 'St.TextureCache': typeof St.TextureCache,
                'Rsvg': typeof Rsvg.Handle,
                set_data_args: St.ImageContent.prototype.set_data.length,
                stage: [global.stage.width, global.stage.height],
            };
            const ctx = cogl();
            const sizes = env('NOODLE_SIZES').split(',').map(Number);
            const root = env('NOODLE_FRAMES');
            const layer = new St.Widget({x: 100, y: 100});
            Main.layoutManager.uiGroup.add_child(layer);
            save();

            // baseline: nothing animating; then a warm-up (the first seconds after start-up are not representative)
            out.tests.idle = await measure(2000, () => {}, () => {});
            {
                const warm = new St.Widget({width: 50, height: 50, style: 'background-color: red;'});
                layer.add_child(warm);
                await measure(3000, () => warm.ease({translation_x: 200, duration: 1000, autoReverse: true, repeatCount: -1}),
                    () => warm.remove_all_transitions());
                layer.remove_child(warm);
                warm.destroy();
            }

            for (const h of sizes) {
                const dir = `${root}/bake-${h}`;
                const m = loadFrames(dir);
                const T = {w: m.width, h: m.height, frames: m.frames.length};
                // decode + upload
                const rss0 = rssMB();
                const tDec = [], tUp = [], contents = [];
                for (const f of m.frames) {
                    let t = now();
                    const pb = GdkPixbuf.Pixbuf.new_from_file(`${dir}/${f.file}`);
                    tDec.push(now() - t);
                    t = now();
                    contents.push(makeContent(pb, ctx));
                    tUp.push(now() - t);
                }
                T.png_decode_ms = stats(tDec);
                T.upload_ms = stats(tUp);
                // raw (premultiplied) bytes kept in memory, upload only: what a baked raw-frame pack would cost
                const raw = [];
                {
                    const pb = GdkPixbuf.Pixbuf.new_from_file(`${dir}/${m.frames[0].file}`);
                    const bytes = pb.read_pixel_bytes();
                    const tRaw = [];
                    for (let i = 0; i < 30; i++) {
                        const c = St.ImageContent.new_with_preferred_size(pb.width, pb.height);
                        const t = now();
                        c.set_bytes(ctx, bytes, Cogl.PixelFormat.RGBA_8888, pb.width, pb.height, pb.rowstride);
                        tRaw.push(now() - t);
                        raw.push(c);
                    }
                    T.upload_from_bytes_ms = stats(tRaw);
                }
                const actor = new St.Widget({width: m.width, height: m.height});
                layer.add_child(actor);
                actor.set_content(contents[0]);
                System.gc();
                await wait(200);
                // shell memory after uploading every frame, with the decoded pixbufs garbage-collected
                T.rss_mb_after_upload = +(rssMB() - rss0).toFixed(1);

                // 1. swap pre-uploaded textures at 60 fps, driven by the frame clock
                let tl = null;
                const play = (fps = 60) => {
                    tl = new Clutter.Timeline({actor, duration: 100000});
                    tl.connect('new-frame', (_t, msec) => {
                        const i = Math.round(msec * fps / 1000) % contents.length;
                        actor.set_content(contents[i]);
                    });
                    tl.start();
                };
                const stopTl = () => { tl.stop(); tl = null; };
                // first pass: each texture is drawn for the first time; second pass: steady state
                T.swap_textures_60_first_pass = await measure(2100, () => play(60), stopTl);
                T.swap_textures_60 = await measure(3000, () => play(60), stopTl);
                System.gc();
                T.rss_mb_after_play = +(rssMB() - rss0).toFixed(1);

                // 1b. no cache: decode the PNG from disk and upload it every frame (streaming)
                {
                    const one = St.ImageContent.new_with_preferred_size(m.width, m.height);
                    actor.set_content(one);
                    let last = -1;
                    const tS = [];
                    T.stream_png_60 = await measure(3000, () => {
                        tl = new Clutter.Timeline({actor, duration: 100000});
                        tl.connect('new-frame', (_t, msec) => {
                            const i = Math.round(msec * 60 / 1000) % m.frames.length;
                            if (i === last) return;
                            last = i;
                            const t = now();
                            const pb = GdkPixbuf.Pixbuf.new_from_file(`${dir}/${m.frames[i].file}`);
                            one.set_data(ctx, pb.get_pixels(), Cogl.PixelFormat.RGBA_8888, pb.width, pb.height, pb.rowstride);
                            tS.push(now() - t);
                        });
                        tl.start();
                    }, stopTl);
                    T.stream_png_60.work_ms = stats(tS);
                }

                // 1c. streaming with the decode off the main thread: GdkPixbuf's async loader decodes in a worker
                //     thread, a few frames ahead; the main thread only uploads. Memory: a handful of frames.
                {
                    const one = St.ImageContent.new_with_preferred_size(m.width, m.height);
                    actor.set_content(one);
                    const ahead = new Map();
                    const want = i => {
                        if (ahead.has(i)) return;
                        ahead.set(i, null);
                        Gio.File.new_for_path(`${dir}/${m.frames[i].file}`).read_async(GLib.PRIORITY_DEFAULT, null, (f, r) => {
                            const st = f.read_finish(r);
                            GdkPixbuf.Pixbuf.new_from_stream_async(st, null, (_o, r2) => {
                                if (ahead.has(i)) ahead.set(i, GdkPixbuf.Pixbuf.new_from_stream_finish(r2));
                            });
                        });
                    };
                    for (let k = 0; k < 6; k++) want(k);
                    await wait(300);
                    let last = -1, missed = 0;
                    const tS = [];
                    T.stream_async_png_60 = await measure(3000, () => {
                        tl = new Clutter.Timeline({actor, duration: 100000});
                        tl.connect('new-frame', (_t, msec) => {
                            const i = Math.round(msec * 60 / 1000) % m.frames.length;
                            if (i === last) return;
                            last = i;
                            for (let k = 1; k <= 6; k++) want((i + k) % m.frames.length);
                            const pb = ahead.get(i);
                            if (!pb) { missed++; return; }
                            ahead.delete(i);
                            const t = now();
                            one.set_data(ctx, pb.get_pixels(), Cogl.PixelFormat.RGBA_8888, pb.width, pb.height, pb.rowstride);
                            tS.push(now() - t);
                        });
                        tl.start();
                    }, stopTl);
                    T.stream_async_png_60.main_thread_ms = stats(tS);
                    T.stream_async_png_60.frames_not_ready = missed;
                    ahead.clear();
                }

                // 2. hybrid: frames at 30 fps, plus a whole-body transform (breathe and bob) at 60 fps
                actor.set_pivot_point(.5, 1);
                T.hybrid_30_plus_transform = await measure(3000, () => {
                    play(30);
                    actor.ease({scale_y: 1.03, scale_x: .985, translation_y: -3, duration: 700, mode: Clutter.AnimationMode.EASE_IN_OUT_SINE, autoReverse: true, repeatCount: -1});
                }, () => { stopTl(); actor.remove_all_transitions(); actor.set_scale(1, 1); actor.translation_y = 0; });

                // 3. transforms alone (today's breathing): one still frame
                actor.set_content(contents[0]);
                T.transform_only = await measure(3000, () => {
                    actor.ease({scale_y: 1.03, scale_x: .985, translation_y: -3, duration: 700, mode: Clutter.AnimationMode.EASE_IN_OUT_SINE, autoReverse: true, repeatCount: -1});
                }, () => { actor.remove_all_transitions(); actor.set_scale(1, 1); actor.translation_y = 0; });

                // 4. today's way of swapping: CSS background-image with a file per frame
                actor.set_content(null);
                const css = i => `background-image: url("${dir}/${m.frames[i].file}"); background-size: contain; width: ${m.width}px; height: ${m.height}px;`;
                let cssId = 0;
                // first pass: files not yet in St's texture cache
                T.css_swap_first_pass = await measure(2100, () => {
                    const t0 = now();
                    cssId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
                        actor.style = css(Math.floor((now() - t0) * 60 / 1000) % m.frames.length);
                        return GLib.SOURCE_CONTINUE;
                    });
                }, () => GLib.source_remove(cssId));
                T.css_swap_cached = await measure(3000, () => {
                    const t0 = now();
                    cssId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
                        actor.style = css(Math.floor((now() - t0) * 60 / 1000) % m.frames.length);
                        return GLib.SOURCE_CONTINUE;
                    });
                }, () => GLib.source_remove(cssId));
                // the studio's export today: an SVG file per frame, swapped as a CSS background (St rasterises each)
                const cssSvg = i => css(i).replace('.png', '.svg');
                T.css_swap_svg_first_pass = await measure(2100, () => {
                    const t0 = now();
                    cssId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
                        actor.style = cssSvg(Math.floor((now() - t0) * 60 / 1000) % m.frames.length);
                        return GLib.SOURCE_CONTINUE;
                    });
                }, () => GLib.source_remove(cssId));
                T.css_swap_svg_cached = await measure(3000, () => {
                    const t0 = now();
                    cssId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 16, () => {
                        actor.style = cssSvg(Math.floor((now() - t0) * 60 / 1000) % m.frames.length);
                        return GLib.SOURCE_CONTINUE;
                    });
                }, () => GLib.source_remove(cssId));
                actor.style = null;
                layer.remove_child(actor);
                actor.destroy();
                contents.length = 0; raw.length = 0;
                out.tests[`h${h}`] = T;
                save();
                log(`size ${h} done`);
            }

            // 5. draw live every frame: the rig + librsvg into an St.DrawingArea (the shell's main thread does it all)
            const rigDir = env('NOODLE_RIG');
            if (rigDir) {
                const N = await import(`file://${rigDir}/index.js`);
                const anim = {name: 'b', loop: true, keys: [
                    {pose: 'neutral', hold: 0, move: 700, ease: 'smooth'}, {pose: 'wave', hold: 0, move: 700, ease: 'smooth'},
                    {pose: 'reach', hold: 0, move: 700, ease: 'smooth'}]};
                const enc = new TextEncoder();
                for (const h of [104, 400]) {
                    const w = Math.round(h * 200 / 262);
                    const area = new St.DrawingArea({width: w, height: h});
                    layer.add_child(area);
                    let ms = 0;
                    const tDraw = [];
                    area.connect('repaint', a => {
                        const t = now();
                        const cr = a.get_context();
                        const svg = N.render(N.sampleAnim(anim, ms).pose, 'desk', {idp: 'l', lod: h <= 104 ? 'small' : undefined});
                        Rsvg.Handle.new_from_data(enc.encode(svg)).render_document(cr, new Rsvg.Rectangle({x: 0, y: 0, width: w, height: h}));
                        cr.$dispose();
                        tDraw.push(now() - t);
                    });
                    let tl2;
                    const r = await measure(3000, () => {
                        tl2 = new Clutter.Timeline({actor: area, duration: 100000});
                        tl2.connect('new-frame', (_t, msec) => { ms = msec; area.queue_repaint(); });
                        tl2.start();
                    }, () => tl2.stop());
                    r.draw_ms = stats(tDraw);
                    out.tests[`live_draw_${h}`] = r;
                    layer.remove_child(area);
                    area.destroy();
                    save();
                    log(`live ${h} done`);
                }
            }
        } catch (e) {
            out.error = `${e}\n${e.stack}`;
            log(out.error);
        }
        out.finished = new Date().toISOString();
        save();
        log('ALL DONE');
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => {
            try { global.context.terminate(); } catch (e) { log(`terminate: ${e}`); }
            return GLib.SOURCE_REMOVE;
        });
    }
}
