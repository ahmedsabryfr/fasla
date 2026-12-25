// The macOS menu bar item: Noodle's head (the bare head, core/cast.js drawTray) and the words next to him, drawn as one picture.
// macOS shows a status item's image 18 pt high and keeps its width in proportion, so this draws the
// whole chip at 2x and hands over RGBA, the same shape tray-icon.js gives the Windows tray.
// The chip has its own background, so it reads on a light or a dark menu bar alike.
// Its colours are core/palette.js CHIP, as on the pill and in the GNOME bar.
import {drawTray, trayKey} from '../core/cast.js';
import {lookKey} from '../core/cast.js';
import {CHIP, PALETTE} from '../core/palette.js';
import {PICTURES, WAVE_W, waveSvg} from '../core/wave.js';
import {svgImage} from './tray-icon.js';

const SCALE = 2;
const H = 18;          // pt
const NOODLE_H = 15;   // pt, the head
const LINE_W = 24;     // pt, the line that fills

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

// a picture of the wave (core/wave.js PICTURES)
function waveImage(name, look) {
    const k = `wave|${name}|${lookKey(look)}`;
    if (!heads.has(k))
        heads.set(k, svgImage(waveSvg(PICTURES[name], look)));
    return heads.get(k);
}

// {cast, look, bar: {tone, text, line, dot}, angle, wave, quiet} -> {w, h, rgba}. wave: his head waves, one of PICTURES.
// quiet: the words keep their place but are not there yet. cast: a core/cast.js moment, look: the stored
// look, bar: what core/look.js barState says. angle (degrees) tips his head for the posture wiggle.
export async function menubarItem({cast, look, bar, angle = 0, wave = null, quiet = false}) {
    const [bg, ink, lineColour] = CHIP[bar.tone] ?? CHIP.rest;
    const font = `600 ${12.5 * SCALE}px Fredoka, "Baloo Bhaijaan 2", sans-serif`;
    await document.fonts.load(font, bar.text || undefined);
    const img = await (wave ? waveImage(wave, look) : headImage(cast, look));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    const nw = NOODLE_H, iw = wave ? nw * WAVE_W / 24 : nw, line = !bar.text && bar.line !== null;
    const words = bar.text ? Math.ceil(ctx.measureText(bar.text).width / SCALE) + 4 : line ? LINE_W + 5 : 0;
    const w = Math.ceil(4 + nw + words + (bar.dot ? 9 : 0) + (words || bar.dot ? 7 : 4));
    canvas.width = w * SCALE;
    canvas.height = H * SCALE;
    ctx.scale(SCALE, SCALE);

    const bar_ = (x, y, width, height, colour) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.roundRect(x, y, width, height, height / 2);
        ctx.fill();
    };
    bar_(0, 0, w, H, bg);
    if (line) {
        bar_(4 + nw + 5, H / 2 - 2, LINE_W, 4, 'rgba(255, 242, 224, .22)');
        if (bar.line > .02)
            bar_(4 + nw + 5, H / 2 - 2, Math.max(4, LINE_W * bar.line), 4, lineColour ?? PALETTE.pasta);
    }
    if (bar.dot)
        bar_(w - 7 - 6, H / 2 - 3, 6, 6, PALETTE[bar.dot]);

    // the head sits on the chip's floor and tips from its chin
    const top = (H - NOODLE_H) / 2;
    ctx.save();
    ctx.translate(4 + nw / 2, top + NOODLE_H);
    ctx.rotate(angle * Math.PI / 180);
    ctx.drawImage(img, -nw / 2, -NOODLE_H, iw, NOODLE_H);
    ctx.restore();

    if (bar.text && !quiet) {
        ctx.font = font.replace(`${12.5 * SCALE}px`, '12.5px');
        ctx.fillStyle = ink;
        ctx.textBaseline = 'middle';
        ctx.fillText(bar.text, 4 + nw + 4, H / 2 + 0.5);
    }
    return {w: canvas.width, h: canvas.height, rgba: Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data)};
}
