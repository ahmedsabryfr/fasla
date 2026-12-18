// The tray wants pixels, Noodle is SVG. Draw his head (core/cast.js drawTray: always the bare head) into a small
// canvas and hand over RGBA.
import {drawTray, trayKey} from '../core/cast.js';

const SIZE = 32;
const cache = new Map();

// An SVG string as a decoded image.
export async function svgImage(svg) {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    return img;
}

// key: a core/cast.js moment (bar.cast). look: the stored look.
export async function trayIcon(key, look) {
    const k = trayKey(key, look);
    if (cache.has(k))
        return cache.get(k);
    const img = await svgImage(drawTray(key, look));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    const icon = {w: SIZE, h: SIZE, rgba: Array.from(ctx.getImageData(0, 0, SIZE, SIZE).data)};
    if (cache.size > 32)
        cache.clear();
    cache.set(k, icon);
    return icon;
}
