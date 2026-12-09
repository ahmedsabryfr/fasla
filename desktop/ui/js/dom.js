// Small helpers so the window code reads as layout.
import {invoke, listen} from './bridge.js';
import {drawFigure, drawTray, figure, figureKey, lookKey, normalizeLook, ratioOf, trayKey} from '../core/cast.js';
import {MOTION} from '../core/motion.js';

// h('div', {class: 'x', text: 'hi', onclick: fn}, child, child...)
export function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false)
            continue;
        if (k === 'class')
            el.className = v;
        else if (k === 'text')
            el.textContent = v;
        else if (k === 'style')
            el.style.cssText = v;
        else if (k.startsWith('on'))
            el.addEventListener(k.slice(2), v);
        else
            el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
        if (kid !== null && kid !== undefined && kid !== false)
            el.append(kid);
    }
    return el;
}

export function button(text, cls, onClick) {
    return h('button', {class: `btn ${cls}`, text, onclick: onClick});
}

// Replace the children of el.
export function fill(el, ...kids) {
    el.replaceChildren(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
}

export const asset = name => `core/assets/${name}.svg`;

// ---- Noodle, drawn by the rig in core/noodle/ through core/cast.js, as inline SVG.

// The look every Noodle in this window wears. Comes with every state and every settings change.
let look = normalizeLook(null);
let lookId = lookKey(look);
const figures = new Set();   // the live ones, redrawn when the look changes
const svgs = new Map();      // figureKey -> SVG string, so a blink or a pose seen before costs nothing
const SVG_CACHE = 48;

function cached(k, draw) {
    let svg = svgs.get(k);
    if (svg === undefined) {
        svg = draw();
        if (svgs.size >= SVG_CACHE)
            svgs.delete(svgs.keys().next().value);
        svgs.set(k, svg);
    }
    return svg;
}

export function setLook(raw) {
    const id = lookKey(raw);
    if (id === lookId)
        return;
    look = normalizeLook(raw);
    lookId = id;
    for (const n of [...figures]) {
        if (n.el.isConnected)
            n.redraw();
        else
            figures.delete(n);
    }
}
export const currentLook = () => look;
listen('state', s => s?.settings && setLook(s.settings.look));
listen('settings', s => s && setLook(s.look));

// Noodle for a moment (a core/cast.js key; an old pose name works too), `height` px tall. Whole body from
// FULL_MIN_PX up, head and chest below; frame forces one. Blinks every few seconds, breathes through CSS.
export function noodle(key, height, {blink = true, breathe = true, cls = '', frame} = {}) {
    const el = h('span', {class: `noodle ${breathe ? 'breathe' : ''} ${cls}`, role: 'img', 'aria-hidden': 'true', style: `height:${height}px`});
    let shut = false;
    const n = {
        el,
        pose: null,
        figure: null,
        draw() {
            const opts = {frame, blink: shut ? 1 : 0};
            el.innerHTML = cached(figureKey(n.pose, look, height, opts), () => drawFigure(n.pose, look, height, opts).svg);
            el.style.width = `${Math.round(height * ratioOf(n.pose, look, height, {frame}))}px`;
            el.dataset.cast = n.figure.key;
            el.dataset.frame = n.figure.frame;
        },
        redraw() {
            n.draw();
        },
        setPose(p) {
            if (p === n.pose)
                return;
            n.pose = p;
            n.figure = figure(p, height, {frame});
            n.draw();
            el.classList.toggle('fast', n.figure.key === 'late');
        },
    };
    figures.add(n);
    n.setPose(key);
    if (blink) {
        const tick = () => {
            if (!el.isConnected) {
                figures.delete(n);
                return;
            }
            if (n.figure.blink && !document.hidden) {
                const open = n.pose;
                shut = true;
                n.draw();
                setTimeout(() => {
                    shut = false;
                    if (n.pose === open)
                        n.draw();
                }, MOTION.blink.shutMs);
            }
            setTimeout(tick, MOTION.blink.everyMs + Math.random() * MOTION.blink.jitterMs);
        };
        setTimeout(tick, MOTION.blink.everyMs + Math.random() * MOTION.blink.jitterMs);
    }
    return n;
}

// The bare head, as in the top bar and the tray: `size` px square. setPose(key) follows the moment.
export function head(key, size) {
    const el = h('span', {class: 'noodle noodle-head', role: 'img', 'aria-hidden': 'true', style: `width:${size}px;height:${size}px`});
    const n = {
        el,
        pose: null,
        draw() {
            el.innerHTML = cached(trayKey(n.pose, look), () => drawTray(n.pose, look));
            el.dataset.cast = n.pose;
        },
        redraw() {
            n.draw();
        },
        setPose(p) {
            if (p === n.pose)
                return;
            n.pose = p;
            n.draw();
        },
    };
    figures.add(n);
    n.setPose(key);
    return n;
}

// Tell the native side how big this window's content is, whenever it changes.
// The native side sizes the window to it and puts it in its place.
export function autoFit(el) {
    let last = '';
    const send = () => {
        const r = el.getBoundingClientRect();
        const w = Math.ceil(r.width), hgt = Math.ceil(r.height);
        const key = `${w}x${hgt}`;
        if (key === last || w === 0 || hgt === 0)
            return;
        last = key;
        invoke('fit', {w, h: hgt});
    };
    new ResizeObserver(send).observe(el);
    return send;
}
