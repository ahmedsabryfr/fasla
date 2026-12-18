// Shared helpers for the GJS measurements. Run the scripts with `gjs -m <script>.js` from this folder.
// Nothing here touches GNOME Shell: plain gjs, librsvg, GdkPixbuf, cairo.
import GLib from 'gi://GLib';
import * as N from '../../f-character-25d/noodle/index.js';

export {N};
export const now = () => GLib.get_monotonic_time() / 1000; // ms, microsecond resolution

export function stats(xs) {
    const s = xs.slice().sort((a, b) => a - b);
    const q = p => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    return {n: s.length, avg: +avg.toFixed(3), p50: +q(.5).toFixed(3), p95: +q(.95).toFixed(3), max: +s[s.length - 1].toFixed(3)};
}

// CPU time of this process in ms (user + system), from /proc/self/stat
export function cpuMs() {
    const [, b] = GLib.file_get_contents('/proc/self/stat');
    const f = new TextDecoder().decode(b).split(') ')[1].split(' ');
    const tck = 100; // USER_HZ
    return (+f[11] + +f[12]) * 1000 / tck;
}
export function rssKB() {
    const [, b] = GLib.file_get_contents('/proc/self/status');
    return +new TextDecoder().decode(b).match(/VmRSS:\s+(\d+)/)[1];
}

// A test animation that moves every part: neutral -> wave -> reach (jazz hands, palms) -> back, 60 fps worth of poses.
export const TEST_ANIM = {
    name: 'bench', loop: true, keys: [
        {pose: 'neutral', hold: 0, move: 700, ease: 'smooth'},
        {pose: 'wave', hold: 0, move: 700, ease: 'smooth'},
        {pose: 'reach', hold: 0, move: 700, ease: 'smooth'},
    ],
};
export const LOOK = {face: 'dots', top: 'bare', outfit: 'desk'};

// The character's drawing is 200 x 262 view units; at a height h the width is h * 200 / 262.
export const widthFor = h => Math.round(h * 200 / 262);

// The sizes the app shows him at, in device pixels (x2 = a HiDPI screen at 200 % scale).
export const SIZES = [
    {label: 'menu/card small 48', h: 48},
    {label: 'card 104', h: 104},
    {label: 'card 104 @2x', h: 208},
    {label: 'takeover 400', h: 400},
    {label: 'takeover 400 @2x', h: 800},
];

export function writeJSON(path, obj) {
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    GLib.file_set_contents(path, JSON.stringify(obj, null, 2) + '\n');
}
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
export const RESULTS = GLib.canonicalize_filename('../results', HERE);
