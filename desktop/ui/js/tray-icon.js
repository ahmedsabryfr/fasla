// The tray wants pixels, the poses are SVG. Draw the pose into a small canvas and hand over RGBA.
import {POSES, asset} from './dom.js';

const SIZE = 32;
const cache = new Map();

export async function trayIcon(name) {
    if (cache.has(name))
        return cache.get(name);
    const img = new Image();
    img.src = asset(name);
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    // fit by height, centred
    const w = SIZE * POSES.ratio[name];
    ctx.drawImage(img, (SIZE - w) / 2, 0, w, SIZE);
    const icon = {w: SIZE, h: SIZE, rgba: Array.from(ctx.getImageData(0, 0, SIZE, SIZE).data)};
    cache.set(name, icon);
    return icon;
}
