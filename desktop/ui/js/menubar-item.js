// The macOS menu bar item: Noodle's head (the bare head, core/cast.js drawTray) and the words next to him, drawn as one picture.
// macOS shows a status item's image 18 pt high and keeps its width in proportion, so this draws the
// whole chip at 2x and hands over RGBA, the same shape tray-icon.js gives the Windows tray.
// The chip has its own background, so it reads on a light or a dark menu bar alike.
// Colours follow .pill in noodle.css (plus 'eye', as the GNOME bar has).
import {drawTray, trayKey} from '../core/cast.js';
import {svgImage} from './tray-icon.js';

const SCALE = 2;
const H = 18;          // pt
const NOODLE_H = 15;   // pt, the head
const LOOK = {
    fresh: {bg: '#1a0d17', ink: '#f2ecee', ring: 'rgba(255, 214, 170, .28)'},
    warn: {bg: '#3b2410', ink: '#ffd88f'},
    due: {bg: '#3a1a0c', ink: '#ffc95c', ring: '#ffc95c'},
    late: {bg: '#ff6f61', ink: '#2e0703'},
    held: {bg: '#1f3a30', ink: '#c9f8e6'},
    brk: {bg: '#7ef0c4', ink: '#08321f'},
    eye: {bg: '#16303f', ink: '#bfe6ff'},
};

const heads = new Map();

function headImage(key, look) {
    const k = trayKey(key, look);
    if (!heads.has(k)) {
        if (heads.size > 32)
            heads.clear();
        heads.set(k, svgImage(drawTray(key, look)));
    }
    return heads.get(k);
}

// {cast, look, text, cls, angle} -> {w, h, rgba}. cast: a core/cast.js moment, look: the stored look. angle (degrees)
// tips his head for the posture wiggle.
export async function menubarItem({cast, look: noodleLook, text, cls, angle = 0}) {
    const look = LOOK[cls] ?? LOOK.fresh;
    const font = `600 ${12.5 * SCALE}px Fredoka, sans-serif`;
    await document.fonts.load(font);
    const img = await headImage(cast, noodleLook);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    const textW = Math.ceil(ctx.measureText(text).width / SCALE);
    const nw = NOODLE_H;
    const w = Math.ceil(5 + nw + 4 + textW + 8);
    canvas.width = w * SCALE;
    canvas.height = H * SCALE;
    ctx.scale(SCALE, SCALE);

    ctx.fillStyle = look.bg;
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, w - 1, H - 1, (H - 1) / 2);
    ctx.fill();
    if (look.ring) {
        ctx.strokeStyle = look.ring;
        ctx.lineWidth = 1.2;
        ctx.stroke();
    }

    // the head sits on the chip's floor and tips from its chin
    const top = (H - NOODLE_H) / 2;
    ctx.save();
    ctx.translate(5 + nw / 2, top + NOODLE_H);
    ctx.rotate(angle * Math.PI / 180);
    ctx.drawImage(img, -nw / 2, -NOODLE_H, nw, NOODLE_H);
    ctx.restore();

    ctx.font = font.replace(`${12.5 * SCALE}px`, '12.5px');
    ctx.fillStyle = look.ink;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 5 + nw + 4, H / 2 + 0.5);

    return {w: canvas.width, h: canvas.height, rgba: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data)};
}
